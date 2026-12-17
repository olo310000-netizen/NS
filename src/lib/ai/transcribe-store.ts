/**
 * Transcripción de ejercicios con la API de Gemini, en D1 (ver transcribe.ts y GEMINI en config.ts).
 * - Cola: una fila por ejercicio en exercise_transcriptions. Cada pasada prepara como mucho una
 *   asignatura (la lee de web/pau-data). Si cambia el número de ejercicios de una asignatura
 *   (index.json), se vuelve a preparar y entran solo los nuevos.
 * - Etapas (columna stage): primera (Gemma 4 26B y 31B, desde la imagen, uno por petición) →
 *   segunda (los Flash-Lite, otra transcripción para comparar, varios por petición) → revision → fin.
 *   Las asignaturas de PDF van por examen: pdf (Flash-Lite, todos los ejercicios del examen en una
 *   petición) → revision si es dudoso → fin.
 * - Revisión, en dos pasos: Gemma 4 31B y los Flash-Lite hacen otra transcripción de cada dudoso
 *   (nunca un modelo que ya lo ha transcrito ni uno que ya ha fallado con él: columna tried) y vale
 *   si coincide con alguna de las anteriores; va al primer hueco libre (text2 y, si no, text3).
 *   3.8 Flash (el trabajo final) hace Dibujo y lo que sigue sin resolver.
 * - La transcripción buena (BEST_TEXT): la revisión, si no la tercera, si no la segunda y si no la primera.
 * - Tipos de ejercicio (trabajo tipos, Gemma, solo texto): los ya transcritos que están bien se
 *   clasifican con la lista cerrada de su asignatura y tema (src/lib/pau-types.ts).
 * - Pasada del cron (runTranscription), cada minuto y a cualquier hora: mira qué modelos tiene la
 *   clave, reparte el trabajo sin pasar de sus cupos por minuto y por día (con margen) y manda las
 *   peticiones a la vez. Un 429 no cuenta como intento: el modelo espera lo que diga la API (o
 *   hasta el día siguiente de Google) y los ejercicios vuelven a la cola.
 * - /api/transcripciones (handleTranscriptions): progreso y descarga, con TRANSCRIBE_TOKEN.
 */
import type { PauIndex, PauSubjectData } from '../pau-model.ts';
import { pauSubjectFile } from '../pau-model.ts';
import { parseTypeAnswer, typeListSignature, typeOptions, typeTopics } from '../pau-types.ts';
import { BEST_TEXT } from '../transcripts.ts';
import { subjects } from '../subjects.ts';
import { GEMINI, type GeminiModelKey, type TranscribeStage, type WorkStage } from './config.ts';
import type { AssetFetcher } from './exercise.ts';
import { GeminiError, geminiGenerate, listGeminiModels, nextPacificMidnight, pacificDay, resolveModel, type GeminiFetch, type GeminiPart } from './gemini.ts';
import {
  ALL_TRANSCRIBE_SUBJECTS,
  IMAGE_TYPES,
  PDF_SUBJECTS,
  classifyTranscription,
  cleanTranscription,
  compareTranscriptions,
  imageParts,
  judgeReview,
  parseBatch,
  parseTypeBatch,
  pdfCandidates,
  pdfParts,
  transcribeCandidates,
  typeParts,
  type InlineFile,
} from './transcribe.ts';

export type TranscribeConfig = typeof GEMINI;

export type TranscribeDeps = {
  db: D1Database;
  assets: AssetFetcher;
  now: Date;
  /** Secreto GEMINI_API_KEY. */
  apiKey?: string;
  fetch: GeminiFetch;
  /** Otro origen para la API (solo para probar en local: GEMINI_DEV_ORIGIN). */
  origin?: string;
  config?: TranscribeConfig;
};

/** Orden en que se reparte el trabajo en cada pasada: primero los modelos con menos cupo. */
const PLAN_ORDER: GeminiModelKey[] = ['flash38', 'lite31', 'lite35', 'gemma26', 'gemma31'];
const STAGES: TranscribeStage[] = ['primera', 'segunda', 'pdf', 'revision'];
const MINUTE = 60_000;

/** La transcripción que vale de cada ejercicio (en SQL): la más reciente que se ha comprobado. */
export { BEST_TEXT };

const iso = (ms: number) => new Date(ms).toISOString();
const minuteKey = (ms: number) => 'm:' + iso(ms).slice(0, 16);
const dayKey = (ms: number) => 'd:' + pacificDay(ms);

/** Bytes a base64 con lo nativo (gasta mucha menos CPU que hacerlo a mano en JavaScript). */
export function toBase64(bytes: Uint8Array): string {
  const native = (bytes as Uint8Array & { toBase64?: () => string }).toBase64;
  if (typeof native === 'function') return native.call(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

// ---------- Modelos ----------

export type ModelRow = {
  key: string;
  model: string | null;
  checked_at: string | null;
  blocked_until: string | null;
  last_error: string | null;
  last_ok: string | null;
  tokens_per_item: number | null;
  items: number;
  requests: number;
};

async function readModels(db: D1Database): Promise<Map<string, ModelRow>> {
  const { results } = await db.prepare('SELECT * FROM gemini_models').all<ModelRow>();
  return new Map(results.map(row => [row.key, row]));
}

/**
 * Comprueba con la API qué ids de los modelos tiene la clave (cada checkModelsHours). Devuelve
 * los modelos, o 'clave' si la clave no vale (y no se puede hacer nada).
 */
async function ensureModels(deps: TranscribeDeps, cfg: TranscribeConfig): Promise<Map<string, ModelRow> | 'clave'> {
  const { db, now } = deps;
  const rows = await readModels(db);
  const keys = Object.keys(cfg.models) as GeminiModelKey[];
  const old = now.getTime() - cfg.checkModelsHours * 3_600_000;
  if (keys.every(key => rows.get(key)?.checked_at && Date.parse(rows.get(key)!.checked_at!) >= old)) return rows;
  const upsert = (key: string, model: string | null, error: string | null, checked: boolean) =>
    db
      .prepare(
        `INSERT INTO gemini_models (key, model, checked_at, last_error) VALUES (?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET model = CASE WHEN ? THEN excluded.model ELSE gemini_models.model END,
           checked_at = COALESCE(excluded.checked_at, gemini_models.checked_at), last_error = COALESCE(excluded.last_error, gemini_models.last_error)`,
      )
      .bind(key, model, checked ? now.toISOString() : null, error, checked ? 1 : 0);
  try {
    const available = await listGeminiModels(deps.fetch, deps.apiKey!, { origin: deps.origin, timeoutMs: 30_000 });
    await db.batch(
      keys.map(key => {
        const model = resolveModel(cfg.models[key].ids, available);
        return upsert(key, model, model ? null : `No está en la API con esta clave (se ha buscado ${cfg.models[key].ids.join(', ')}).`, true);
      }),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (error instanceof GeminiError && error.kind === 'clave') {
      await db.batch(keys.map(key => upsert(key, null, `La clave GEMINI_API_KEY no vale: ${message}`, false)));
      return 'clave';
    }
    // La API no responde: se sigue con lo que se comprobó la última vez.
    await db.batch(keys.map(key => upsert(key, null, `No se pudo mirar la lista de modelos: ${message}`, false)));
  }
  return readModels(db);
}

// ---------- Cola ----------

/** Prepara la primera asignatura (en orden) que no está en la cola o que ha cambiado. Una como mucho por pasada. */
export async function prepareNextSubject(db: D1Database, assets: AssetFetcher, now: Date): Promise<string | null> {
  const response = await assets('/pau-data/index.json');
  if (!response.ok) throw new Error(`No se pudo leer /pau-data/index.json (${response.status})`);
  const index = (await response.json()) as PauIndex;
  const counts = new Map(index.subjects.map(summary => [summary.subject, summary.exercises]));
  const { results } = await db.prepare('SELECT subject, exercises FROM transcription_subjects').all<{ subject: string; exercises: number }>();
  const prepared = new Map(results.map(row => [row.subject, row.exercises]));
  const subject = ALL_TRANSCRIBE_SUBJECTS.find(id => counts.has(id) && prepared.get(id) !== counts.get(id));
  if (!subject) return null;

  const file = await assets(pauSubjectFile(subject));
  if (!file.ok) throw new Error(`No se pudo leer ${pauSubjectFile(subject)} (${file.status})`);
  const data = (await file.json()) as PauSubjectData;
  const byPdf = (PDF_SUBJECTS as readonly string[]).includes(subject);
  const items = byPdf ? pdfCandidates(data) : transcribeCandidates(data);
  // Orden de la cola: asignatura (en el orden de ALL_TRANSCRIBE_SUBJECTS) y, dentro, el de la Biblioteca.
  const base = ALL_TRANSCRIBE_SUBJECTS.indexOf(subject) * 100_000;
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO exercise_transcriptions (exercise_id, subject, queue, images, status, attempts, neurons, stage, exam, pdf, label)
         SELECT json_extract(value, '$.id'), ?, ? + key, json_extract(value, '$.images'), 'pendiente', 0, 0, ?,
           json_extract(value, '$.exam'), json_extract(value, '$.pdf'), json_extract(value, '$.label') FROM json_each(?)`,
      )
      .bind(subject, base, byPdf ? 'pdf' : 'primera', JSON.stringify(items)),
    db
      .prepare(
        `INSERT INTO transcription_subjects (subject, exercises, candidates, prepared_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(subject) DO UPDATE SET exercises = excluded.exercises, candidates = excluded.candidates, prepared_at = excluded.prepared_at, types_ready = 0`,
      )
      .bind(subject, counts.get(subject)!, items.length, now.toISOString()),
  ]);
  return subject;
}

/**
 * Mira los temas de los ejercicios de una asignatura para clasificarlos por tipo: la primera (en
 * orden) que no se ha mirado, a la que se le han añadido ejercicios o cuyas listas de tipos han
 * cambiado (entonces se vuelven a clasificar todos). Una como mucho por pasada.
 */
export async function prepareTypes(db: D1Database, assets: AssetFetcher, now: Date): Promise<string | null> {
  const { results } = await db
    .prepare('SELECT subject, types_lists, types_ready FROM transcription_subjects')
    .all<{ subject: string; types_lists: string | null; types_ready: number }>();
  const rows = new Map(results.map(row => [row.subject, row]));
  const subject = ALL_TRANSCRIBE_SUBJECTS.find(id => {
    const row = rows.get(id);
    const signature = typeListSignature(id);
    return row && signature && (row.types_lists !== signature || !row.types_ready);
  });
  if (!subject) return null;
  const file = await assets(pauSubjectFile(subject));
  if (!file.ok) throw new Error(`No se pudo leer ${pauSubjectFile(subject)} (${file.status})`);
  const data = (await file.json()) as PauSubjectData;
  const changed = rows.get(subject)!.types_lists !== typeListSignature(subject) ? 1 : 0;
  const items = data.exercises.map(exercise => ({ id: exercise.id, topics: typeTopics(subject, exercise) })).filter(item => item.topics.length);
  const list = JSON.stringify(items);
  const at = now.toISOString();
  await db.batch([
    // Los que tienen temas con lista: si sus temas o las listas han cambiado, se vuelven a clasificar.
    db
      .prepare(
        `UPDATE exercise_transcriptions SET topics = item.topics,
           types = CASE WHEN ? = 1 OR exercise_transcriptions.topics IS NOT item.topics THEN NULL ELSE types END,
           types_attempts = CASE WHEN ? = 1 OR exercise_transcriptions.topics IS NOT item.topics THEN 0 ELSE types_attempts END
         FROM (SELECT json_extract(value, '$.id') AS id, json_extract(value, '$.topics') AS topics FROM json_each(?)) AS item
         WHERE exercise_transcriptions.exercise_id = item.id`,
      )
      .bind(changed, changed, list),
    db
      .prepare(
        `UPDATE exercise_transcriptions SET topics = '[]', types = NULL, types_attempts = 0
         WHERE subject = ? AND exercise_id NOT IN (SELECT json_extract(value, '$.id') FROM json_each(?))`,
      )
      .bind(subject, list),
    db.prepare('UPDATE transcription_subjects SET types_lists = ?, types_ready = 1, prepared_at = ? WHERE subject = ?').bind(typeListSignature(subject), at, subject),
  ]);
  return subject;
}

type Row = {
  id: string;
  subject: string;
  images: string;
  exam: string | null;
  pdf: string | null;
  label: string | null;
  text: string | null;
  model: string | null;
  text2: string | null;
  model2: string | null;
  text3: string | null;
  status: string;
  note: string | null;
  queue: number;
  /** Solo al clasificar por tipo: los temas con lista (JSON). */
  topics?: string | null;
};

const RETURNING = 'RETURNING exercise_id AS id, subject, images, exam, pdf, label, text, model, text2, model2, text3, status, note, queue';
const FREE = '(lease IS NULL OR lease < ?)';

/** Quién coge trabajo: el modelo (clave e id de la API) y los que revisan dudosos (JSON [{key, id}]). */
type Worker = { key: GeminiModelKey; id: string; helpers: string };

/**
 * Qué ejercicios puede coger un modelo en cada trabajo. En revision (otra transcripción de un
 * dudoso): ni Dibujo, ni los que ya tienen la tercera, ni los que ese modelo ya ha transcrito o
 * con los que ha fallado. En final (3.8 Flash): Dibujo, los que siguen dudosos con la tercera, los
 * que han fallado `attempts` veces y los que ya no puede hacer ninguno de los que revisan.
 */
function eligible(stage: WorkStage, worker: Worker, cfg: TranscribeConfig): { where: string; binds: unknown[] } {
  if (stage === 'revision') {
    return {
      where: `stage = 'revision' AND subject <> 'dibujo' AND model3 IS NULL AND attempts < ? AND instr(tried, ?) = 0
        AND COALESCE(model, '') <> ? AND COALESCE(model2, '') <> ?`,
      binds: [cfg.attempts, `,${worker.key},`, worker.id, worker.id],
    };
  }
  if (stage === 'final') return { where: FINAL, binds: [cfg.attempts * 2, cfg.attempts, worker.helpers] };
  return { where: 'stage = ? AND attempts < ?', binds: [stage, cfg.attempts] };
}

const FINAL = `stage = 'revision' AND attempts < ? AND (subject = 'dibujo' OR model3 IS NOT NULL OR attempts >= ? OR NOT EXISTS (
  SELECT 1 FROM json_each(?) AS helper WHERE instr(tried, ',' || json_extract(helper.value, '$.key') || ',') = 0
    AND COALESCE(model, '') <> json_extract(helper.value, '$.id') AND COALESCE(model2, '') <> json_extract(helper.value, '$.id')))`;

/**
 * Coge trabajo: hasta `limit` ejercicios de la misma asignatura (en pdf, los de un examen), por
 * orden. Quedan apartados leaseMinutes y gastan un intento.
 */
async function claim(db: D1Database, stage: WorkStage, limit: number, now: Date, cfg: TranscribeConfig, worker: Worker): Promise<Row[]> {
  const at = now.toISOString();
  const lease = iso(now.getTime() + cfg.leaseMinutes * MINUTE);
  const day = pacificDay(now.getTime());
  const group = stage === 'pdf' ? 'exam' : 'subject';
  const { where, binds } = eligible(stage, worker, cfg);
  const { results } = await db
    .prepare(
      `UPDATE exercise_transcriptions SET lease = ?, attempts = attempts + 1, night = ?, updated_at = ?
       WHERE exercise_id IN (
         SELECT exercise_id FROM exercise_transcriptions
         WHERE ${where} AND ${FREE} AND ${group} = (
           SELECT ${group} FROM exercise_transcriptions WHERE ${where} AND ${FREE} ORDER BY queue LIMIT 1)
         ORDER BY queue LIMIT ?)
       ${RETURNING}`,
    )
    .bind(lease, day, at, ...binds, at, ...binds, at, limit)
    .all<Row>();
  return results.sort((a, b) => a.queue - b.queue);
}

const idList = (rows: Row[]) => JSON.stringify(rows.map(row => row.id));

/** Devuelve ejercicios a la cola sin gastar intento (429, clave, pasada llena). */
function release(db: D1Database, rows: Row[], now: Date) {
  return db
    .prepare(
      'UPDATE exercise_transcriptions SET lease = NULL, attempts = MAX(0, attempts - 1), updated_at = ? WHERE exercise_id IN (SELECT value FROM json_each(?))',
    )
    .bind(now.toISOString(), idList(rows));
}

// La cola de los tipos: las mismas condiciones que el índice exercise_transcriptions_types.
const TYPES_QUEUE = "types IS NULL AND topics IS NOT NULL AND topics <> '[]' AND status = 'hecho' AND stage = 'fin'";
const TYPES_FREE = '(types_lease IS NULL OR types_lease < ?) AND types_attempts < ?';

/** Coge ejercicios para clasificar por tipo (de una asignatura, por orden), con su mejor transcripción. */
async function claimTypes(db: D1Database, limit: number, now: Date, cfg: TranscribeConfig): Promise<Row[]> {
  const at = now.toISOString();
  const lease = iso(now.getTime() + cfg.leaseMinutes * MINUTE);
  const { results } = await db
    .prepare(
      `UPDATE exercise_transcriptions SET types_lease = ?, types_attempts = types_attempts + 1
       WHERE exercise_id IN (
         SELECT exercise_id FROM exercise_transcriptions WHERE ${TYPES_QUEUE} AND ${TYPES_FREE} AND subject = (
           SELECT subject FROM exercise_transcriptions WHERE ${TYPES_QUEUE} AND ${TYPES_FREE} ORDER BY queue LIMIT 1)
         ORDER BY queue LIMIT ?)
       RETURNING exercise_id AS id, subject, images, exam, pdf, label, ${BEST_TEXT} AS text, NULL AS model, NULL AS text2, NULL AS model2, NULL AS text3, status, note, queue, topics`,
    )
    .bind(lease, at, cfg.attempts, at, cfg.attempts, limit)
    .all<Row>();
  return results.sort((a, b) => a.queue - b.queue);
}

/** Devuelve ejercicios a la cola de los tipos sin gastar intento. */
function releaseTypes(db: D1Database, rows: Row[]) {
  return db
    .prepare('UPDATE exercise_transcriptions SET types_lease = NULL, types_attempts = MAX(0, types_attempts - 1) WHERE exercise_id IN (SELECT value FROM json_each(?))')
    .bind(idList(rows));
}

/** Clasificación fallida: vuelven a la cola; con los intentos gastados, se quedan sin tipo ('[]'). */
function failTypes(db: D1Database, rows: Row[], cfg: TranscribeConfig) {
  return db
    .prepare(
      `UPDATE exercise_transcriptions SET types_lease = NULL, types = CASE WHEN types_attempts >= ? THEN '[]' ELSE NULL END
       WHERE exercise_id IN (SELECT value FROM json_each(?))`,
    )
    .bind(cfg.attempts, idList(rows));
}

/**
 * Intento fallido: vuelven a la cola con el motivo (cuando se acaban los intentos, sweep los pasa de
 * etapa). Con `tried`, ese modelo no vuelve a intentarlo con estos ejercicios en la revisión.
 */
function fail(db: D1Database, rows: Row[], note: string, tokens: number, now: Date, tried: GeminiModelKey | null = null) {
  return db
    .prepare(
      `UPDATE exercise_transcriptions SET lease = NULL, note = ?, tokens = tokens + ?, updated_at = ?,
         tried = CASE WHEN ? IS NULL OR instr(tried, ',' || ? || ',') > 0 THEN tried WHEN tried = '' THEN ',' || ? || ',' ELSE tried || ? || ',' END
       WHERE exercise_id IN (SELECT value FROM json_each(?))`,
    )
    .bind(note.slice(0, 300), Math.round(tokens / Math.max(1, rows.length)), now.toISOString(), tried, tried, tried, tried, idList(rows));
}

/**
 * Los que se han quedado sin intentos en una etapa pasan a la siguiente: sin primera, a la segunda
 * (como error si no hay texto); sin segunda, a la revisión si no está bien o es Dibujo; sin PDF, a la
 * primera desde sus imágenes (si las tiene); sin revisión (también el último modelo ha fallado sus
 * intentos), se quedan como estaban. De paso, borra
 * los cupos viejos (minutos de hace más de 10 y días de hace más de 40).
 */
async function sweep(db: D1Database, now: Date, cfg: TranscribeConfig): Promise<void> {
  const at = now.toISOString();
  const done = `attempts >= ? AND ${FREE}`;
  const reset = 'attempts = 0, lease = NULL, updated_at = ?';
  await db.batch([
    db
      .prepare(
        `UPDATE exercise_transcriptions SET stage = 'segunda', status = CASE WHEN text IS NULL THEN 'error' ELSE status END, ${reset} WHERE stage = 'primera' AND ${done}`,
      )
      .bind(at, cfg.attempts, at),
    db
      .prepare(
        `UPDATE exercise_transcriptions SET stage = CASE WHEN status = 'hecho' AND subject <> 'dibujo' THEN 'fin' ELSE 'revision' END, ${reset} WHERE stage = 'segunda' AND ${done}`,
      )
      .bind(at, cfg.attempts, at),
    db
      .prepare(
        `UPDATE exercise_transcriptions SET stage = CASE WHEN images <> '[]' THEN 'primera' ELSE 'fin' END,
           status = CASE WHEN images <> '[]' OR text IS NOT NULL THEN status ELSE 'error' END, ${reset} WHERE stage = 'pdf' AND ${done}`,
      )
      .bind(at, cfg.attempts, at),
    db.prepare(`UPDATE exercise_transcriptions SET stage = 'fin', ${reset} WHERE stage = 'revision' AND ${done}`).bind(at, cfg.attempts * 2, at),
    // Tipos: con los intentos gastados y sin nadie con él, se queda sin tipo (y deja de estar pendiente).
    db
      .prepare(`UPDATE exercise_transcriptions SET types = '[]', types_lease = NULL WHERE ${TYPES_QUEUE} AND types_attempts >= ? AND (types_lease IS NULL OR types_lease < ?)`)
      .bind(cfg.attempts, at),
    db
      .prepare("DELETE FROM gemini_quota WHERE (period >= 'm:' AND period < ?) OR (period >= 'd:' AND period < ?)")
      .bind(minuteKey(now.getTime() - 10 * MINUTE), dayKey(now.getTime() - 40 * 24 * 60 * MINUTE)),
  ]);
}

// ---------- Cupos ----------

type Usage = { requests: number; tokens: number };

async function readQuota(db: D1Database, now: Date): Promise<{ minute: Map<string, Usage>; day: Map<string, Usage> }> {
  const minute = minuteKey(now.getTime());
  const day = dayKey(now.getTime());
  const { results } = await db
    .prepare('SELECT model, period, requests, tokens FROM gemini_quota WHERE period IN (?, ?)')
    .bind(minute, day)
    .all<Usage & { model: string; period: string }>();
  const pick = (period: string) =>
    new Map(results.filter(row => row.period === period).map(row => [row.model, { requests: row.requests, tokens: row.tokens }]));
  return { minute: pick(minute), day: pick(day) };
}

const SPEND = `INSERT INTO gemini_quota (period, model, requests, tokens) VALUES (?, ?, MAX(0, ?), MAX(0, ?))
ON CONFLICT(period, model) DO UPDATE SET requests = MAX(0, requests + ?), tokens = MAX(0, tokens + ?)`;

/** Apunta (o quita, en negativo) peticiones y tokens de un modelo en su minuto y en su día de Google. */
function spend(db: D1Database, key: string, periods: { minute: string; day: string }, requests: number, tokens: number) {
  return [periods.minute, periods.day].map(period => db.prepare(SPEND).bind(period, key, requests, tokens, requests, tokens));
}

// ---------- Pasada ----------

type Job = {
  key: GeminiModelKey;
  model: string;
  stage: WorkStage;
  rows: Row[];
  parts: GeminiPart[];
  estimate: number;
  periods: { minute: string; day: string };
};

async function readFile(assets: AssetFetcher, path: string): Promise<Uint8Array | null> {
  try {
    const response = await assets(path);
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    return bytes.length ? bytes : null;
  } catch {
    return null;
  }
}

const mimeOf = (path: string) => {
  const ext = path.split('#')[0].split('.').pop()!.toLowerCase();
  return ext === 'pdf' ? 'application/pdf' : IMAGE_TYPES[ext];
};

/** parts: la petición (null si no hay nada que mandar); rows: los que van en ella; left: los que no caben en la pasada. */
type Loaded = { parts: GeminiPart[] | null; bytes: number; rows: Row[]; left: Row[] };

/**
 * Lee las imágenes (o el PDF) de un trabajo y arma la petición. Los ejercicios cuyas imágenes no
 * se pueden leer se apartan (error, fin); si el PDF no se puede leer, van a la primera desde sus
 * imágenes (esas escrituras van a `after`). Lo que no cabe en `room` bytes queda en left.
 */
async function load(
  deps: TranscribeDeps,
  cfg: TranscribeConfig,
  stage: WorkStage,
  rows: Row[],
  room: number,
  after: D1PreparedStatement[],
): Promise<Loaded> {
  const { db, assets, now } = deps;
  const at = now.toISOString();
  const nothing = (left: Row[]): Loaded => ({ parts: null, bytes: 0, rows: [], left });
  if (stage === 'pdf') {
    const pdf = rows[0].pdf ? await readFile(assets, rows[0].pdf) : null;
    if (!pdf) {
      after.push(
        db
          .prepare(
            `UPDATE exercise_transcriptions SET stage = CASE WHEN images <> '[]' THEN 'primera' ELSE 'fin' END, status = CASE WHEN images <> '[]' THEN status ELSE 'error' END,
               note = 'No se pudo leer el PDF del examen.', attempts = 0, lease = NULL, updated_at = ? WHERE exercise_id IN (SELECT value FROM json_each(?))`,
          )
          .bind(at, idList(rows)),
      );
      return nothing([]);
    }
    if (pdf.length > room) return nothing(rows);
    const parts = pdfParts(
      rows[0].subject,
      rows.map(row => row.label ?? row.id),
      { mimeType: 'application/pdf', data: toBase64(pdf) },
    );
    return { parts, bytes: pdf.length, rows, left: [] };
  }
  const files: { path: string; bytes: Uint8Array }[][] = [];
  const good: Row[] = [];
  const broken: Row[] = [];
  const left: Row[] = [];
  let bytes = 0;
  for (const row of rows) {
    if (left.length) {
      left.push(row);
      continue;
    }
    const paths = (JSON.parse(row.images) as string[]).slice(0, cfg.maxImages);
    const read = paths.length && paths.every(mimeOf) ? await Promise.all(paths.map(path => readFile(assets, path))) : [null];
    if (read.some(file => !file)) {
      broken.push(row);
      continue;
    }
    const size = read.reduce((sum, file) => sum + file!.length, 0);
    if (bytes + size > room) {
      left.push(row);
      continue;
    }
    bytes += size;
    files.push(read.map((file, i) => ({ path: paths[i], bytes: file! })));
    good.push(row);
  }
  if (broken.length) {
    after.push(
      db
        .prepare(
          `UPDATE exercise_transcriptions SET stage = 'fin', status = CASE WHEN text IS NULL THEN 'error' ELSE status END, note = 'No se pudo leer la imagen del ejercicio.',
             attempts = 0, lease = NULL, updated_at = ? WHERE exercise_id IN (SELECT value FROM json_each(?))`,
        )
        .bind(at, idList(broken)),
    );
  }
  if (!good.length) return nothing(left);
  const inline = files.map(images => images.map((file): InlineFile => ({ mimeType: mimeOf(file.path)!, data: toBase64(file.bytes) })));
  return { parts: imageParts(good[0].subject, inline), bytes, rows: good, left };
}

export type RunSummary = {
  /** Por qué no ha hecho nada, si no ha hecho nada. */
  skipped?: 'sin clave' | 'clave no válida' | 'nada pendiente' | 'sin cupo';
  /** Asignatura que ha preparado en esta pasada. */
  prepared?: string;
  peticiones: number;
  hecho: number;
  dudoso: number;
  /** Ejercicios de peticiones que han fallado (vuelven a la cola). */
  error: number;
  /** Ejercicios devueltos a la cola por un 429 (no gastan intento). */
  esperan: number;
  /** Ejercicios clasificados por tipo. */
  clasificados: number;
  porModelo: Partial<Record<GeminiModelKey, number>>;
};

/** Escribe el resultado de un trabajo que ha ido bien. */
function saved(db: D1Database, job: Job, row: Row, text: string, cut: boolean, tokens: number, now: Date, cfg: TranscribeConfig) {
  const at = now.toISOString();
  const common = `attempts = 0, lease = NULL, tokens = tokens + ?, updated_at = ? WHERE exercise_id = ?`;
  if (job.stage === 'segunda') {
    const verdict = compareTranscriptions(row, text, cfg.agreement);
    const next = verdict.status === 'dudoso' || row.subject === 'dibujo' ? 'revision' : 'fin';
    return {
      status: verdict.status,
      statement: db
        .prepare(`UPDATE exercise_transcriptions SET text2 = ?, model2 = ?, agreement = ?, status = ?, note = ?, stage = ?, ${common}`)
        .bind(text, job.model, verdict.agreement, verdict.status, verdict.note, next, tokens, at, row.id),
    };
  }
  const options = { agreement: cfg.agreement, minChars: cfg.minChars };
  if (job.stage === 'revision') {
    // Otra transcripción de un dudoso: al primer hueco (la segunda si falta, si no la tercera). Si
    // coincide con alguna de las anteriores, hecho; si no, sigue en la revisión.
    const second = row.text2 === null;
    const others = (second ? [row.text] : [row.text, row.text2]).filter((value): value is string => !!value);
    const verdict = judgeReview(text, cut, others, options);
    const [textColumn, modelColumn, agreementColumn] = second ? ['text2', 'model2', 'agreement'] : ['text3', 'model3', 'agreement3'];
    return {
      status: verdict.status,
      statement: db
        .prepare(
          `UPDATE exercise_transcriptions SET ${textColumn} = ?, ${modelColumn} = ?, ${agreementColumn} = ?, status = ?, note = ?, stage = ?, ${common}`,
        )
        .bind(text, job.model, verdict.agreement, verdict.status, verdict.note, verdict.status === 'hecho' ? 'fin' : 'revision', tokens, at, row.id),
    };
  }
  if (job.stage === 'final') {
    const others = [row.text, row.text2, row.text3].filter((value): value is string => !!value);
    const verdict = judgeReview(text, cut, others, { ...options, trusted: true });
    return {
      status: verdict.status,
      statement: db
        .prepare(`UPDATE exercise_transcriptions SET review = ?, review_model = ?, status = ?, note = ?, stage = 'fin', ${common}`)
        .bind(text, job.model, verdict.status, verdict.note, tokens, at, row.id),
    };
  }
  const verdict = classifyTranscription(text, cut, cfg.minChars);
  const note = verdict.note ?? null;
  // primera, o pdf: lo dudoso del PDF va a la revisión si tiene imágenes.
  const next = job.stage === 'primera' ? 'segunda' : verdict.status === 'dudoso' && row.images !== '[]' ? 'revision' : 'fin';
  return {
    status: verdict.status,
    statement: db
      .prepare(`UPDATE exercise_transcriptions SET text = ?, model = ?, status = ?, note = ?, stage = ?, ${common}`)
      .bind(text, job.model, verdict.status, note, next, tokens, at, row.id),
  };
}

const reviewing = (job: Job) => job.stage === 'revision' || job.stage === 'final';

/** Escribe la clasificación por tipo de una petición que ha ido bien. */
function classified(db: D1Database, job: Job, text: string, tokens: number, summary: RunSummary, cfg: TranscribeConfig, at: string): D1PreparedStatement[] {
  const answers = parseTypeBatch(text, job.rows.length);
  const statements: D1PreparedStatement[] = [...spend(db, job.key, job.periods, 0, tokens - job.estimate)];
  const missing: Row[] = [];
  job.rows.forEach((row, i) => {
    const options = typeOptions(row.subject, JSON.parse(row.topics ?? '[]') as string[]);
    const picked = answers[i] === null ? null : parseTypeAnswer(answers[i]!, options);
    if (!picked) return missing.push(row);
    statements.push(
      db
        .prepare('UPDATE exercise_transcriptions SET types = ?, types_model = ?, types_lease = NULL WHERE exercise_id = ?')
        .bind(JSON.stringify(picked), job.model, row.id),
    );
    summary.clasificados++;
  });
  if (missing.length) statements.push(failTypes(db, missing, cfg));
  summary.error += missing.length;
  statements.push(
    db.prepare('UPDATE gemini_models SET last_ok = ?, last_error = NULL, requests = requests + 1 WHERE key = ?').bind(at, job.key),
  );
  return statements;
}

/** Errores tras los que el modelo no sigue en esta pasada (los ejercicios vuelven a la cola sin gastar intento). */
const STOPPING = new Set(['minuto', 'dia', 'clave']);

/**
 * Manda un trabajo y devuelve lo que hay que escribir. Si su modelo ya ha dado un 429 en esta
 * pasada (`stopped`), no lo manda: devuelve los ejercicios a la cola y quita la petición del cupo.
 */
async function runJob(
  deps: TranscribeDeps,
  cfg: TranscribeConfig,
  job: Job,
  summary: RunSummary,
  stopped: Set<GeminiModelKey>,
): Promise<D1PreparedStatement[]> {
  const { db, now } = deps;
  const config = cfg.models[job.key];
  const at = now.toISOString();
  const types = job.stage === 'tipos';
  if (stopped.has(job.key)) {
    summary.esperan += job.rows.length;
    summary.peticiones--;
    return [types ? releaseTypes(db, job.rows) : release(db, job.rows, now), ...spend(db, job.key, job.periods, -1, -job.estimate)];
  }
  try {
    const result = await geminiGenerate(
      deps.fetch,
      deps.apiKey!,
      { model: job.model, parts: job.parts, maxOutput: config.maxOutput, thinking: config.thinking },
      { origin: deps.origin, timeoutMs: cfg.timeoutSeconds * 1000 },
    );
    if (types) return classified(db, job, result.text, result.tokens, summary, cfg, at);
    const single = job.rows.length === 1 && job.stage !== 'pdf';
    const texts = single ? [cleanTranscription(result.text) || null] : parseBatch(result.text, job.rows.length);
    // Si se cortó, la última que llegó es la que está a medias.
    const last = result.cut ? texts.map(text => !!text).lastIndexOf(true) : -1;
    const found = texts.filter(Boolean).length;
    const share = Math.round(result.tokens / Math.max(1, found));
    const statements: D1PreparedStatement[] = [...spend(db, job.key, job.periods, 0, result.tokens - job.estimate)];
    const missing: Row[] = [];
    job.rows.forEach((row, i) => {
      const text = texts[i];
      if (!text) return missing.push(row);
      const { status, statement } = saved(db, job, row, text, i === last, share, now, cfg);
      statements.push(statement);
      summary[status]++;
    });
    if (missing.length) {
      const note = found ? 'No venía en la respuesta.' : 'La respuesta no traía las marcas de los ejercicios.';
      statements.push(fail(db, missing, note, 0, now, reviewing(job) ? job.key : null));
    }
    summary.error += missing.length;
    statements.push(
      db
        .prepare(
          `UPDATE gemini_models SET last_ok = ?, last_error = NULL, requests = requests + 1, items = items + ?,
             tokens_per_item = CASE WHEN ? = 0 THEN tokens_per_item WHEN tokens_per_item IS NULL THEN ? ELSE tokens_per_item * 0.7 + ? * 0.3 END WHERE key = ?`,
        )
        .bind(at, found, found, share, share, job.key),
    );
    return statements;
  } catch (error) {
    const gemini = error instanceof GeminiError ? error : null;
    const message = (error instanceof Error ? error.message : String(error)).slice(0, 300);
    const kind = gemini?.kind ?? 'peticion';
    const wait =
      kind === 'dia'
        ? nextPacificMidnight(now.getTime())
        : // Una petición que la API no acepta también para el modelo un poco: si el fallo es de todas, no se gastan los intentos de golpe.
          kind === 'minuto' || kind === 'servicio' || kind === 'peticion'
          ? now.getTime() + (gemini?.retryMs ?? cfg.waitSeconds * 1000)
          : kind === 'clave'
            ? now.getTime() + 60 * MINUTE
            : null;
    const back = STOPPING.has(kind);
    if (back) stopped.add(job.key);
    const tokens = gemini?.tokens ?? 0;
    if (back) summary.esperan += job.rows.length;
    else summary.error += job.rows.length;
    // En la revisión, si la petición no vale para este modelo (bloqueada, no la acepta), lo intenta otro.
    const other = reviewing(job) && (kind === 'respuesta' || kind === 'peticion') ? job.key : null;
    const returned = types ? releaseTypes(db, job.rows) : release(db, job.rows, now);
    const failed = types ? failTypes(db, job.rows, cfg) : fail(db, job.rows, message, tokens, now, other);
    return [
      back ? returned : failed,
      ...spend(db, job.key, job.periods, 0, tokens - job.estimate),
      db
        .prepare('UPDATE gemini_models SET last_error = ?, blocked_until = COALESCE(?, blocked_until) WHERE key = ?')
        .bind(message, wait ? iso(wait) : null, job.key),
    ];
  }
}

/** Hace las tareas con `limit` a la vez como mucho, en orden. */
async function pool<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await task(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Escribe todo de una vez (una consulta); si falla, trabajo a trabajo, para no perder lo que sí se puede guardar. */
async function writeAll(db: D1Database, groups: D1PreparedStatement[][]): Promise<void> {
  const all = groups.flat();
  if (!all.length) return;
  try {
    await db.batch(all);
  } catch (error) {
    console.error('cron transcripción: no se pudo guardar todo junto', error instanceof Error ? error.message : error);
    for (const group of groups) {
      try {
        if (group.length) await db.batch(group);
      } catch (inner) {
        console.error('cron transcripción: no se pudo guardar un trabajo', inner instanceof Error ? inner.message : inner);
      }
    }
  }
}

/** Los modelos que revisan dudosos y tienen id en la API, para el filtro del trabajo final (JSON). */
function helperList(cfg: TranscribeConfig, models: Map<string, ModelRow>): string {
  const keys = (Object.keys(cfg.models) as GeminiModelKey[]).filter(key => cfg.models[key].stages.includes('revision') && models.get(key)?.model);
  return JSON.stringify(keys.map(key => ({ key, id: models.get(key)!.model })));
}

const PENDING = `SELECT EXISTS(SELECT 1 FROM exercise_transcriptions WHERE stage IN ('primera', 'segunda', 'pdf', 'revision'))
  OR EXISTS(SELECT 1 FROM exercise_transcriptions WHERE ${TYPES_QUEUE}) AS n`;

/**
 * Una pasada del cron. Consultas a D1 (50 como mucho por pasada en el plan gratuito): unas 8 fijas,
 * una por cada vez que coge trabajo (claimsPerRun como mucho) y dos para escribir.
 */
export async function runTranscription(deps: TranscribeDeps): Promise<RunSummary> {
  const { db, now } = deps;
  const cfg = deps.config ?? GEMINI;
  const summary: RunSummary = { peticiones: 0, hecho: 0, dudoso: 0, error: 0, esperan: 0, clasificados: 0, porModelo: {} };
  if (!deps.apiKey?.trim()) return { ...summary, skipped: 'sin clave' };
  const models = await ensureModels(deps, cfg);
  if (models === 'clave') return { ...summary, skipped: 'clave no válida' };
  // Una asignatura como mucho por pasada: la de la transcripción o, si no hay, la de los tipos.
  // Preparar los tipos nunca para la transcripción: si falla, se intenta en la siguiente pasada.
  const prepared =
    (await prepareNextSubject(db, deps.assets, now)) ??
    (await prepareTypes(db, deps.assets, now).catch(error => {
      console.error('tipos: no se pudo preparar', error instanceof Error ? error.message : error);
      return null;
    }));
  if (prepared) summary.prepared = prepared;
  await sweep(db, now, cfg);
  if (!(await db.prepare(PENDING).first<number>('n'))) return { ...summary, skipped: 'nada pendiente' };

  const quota = await readQuota(db, now);
  const periods = { minute: minuteKey(now.getTime()), day: dayKey(now.getTime()) };
  const jobs: Job[] = [];
  const after: D1PreparedStatement[] = [];
  const unused: Row[] = [];
  let room = cfg.maxBytesPerRun;
  let claims = 0;
  const helpers = helperList(cfg, models);
  plan: for (const key of PLAN_ORDER) {
    const config = cfg.models[key];
    const row = models.get(key);
    if (!config || !row?.model) continue;
    if (row.blocked_until && Date.parse(row.blocked_until) > now.getTime()) continue;
    const minute = quota.minute.get(key) ?? { requests: 0, tokens: 0 };
    const day = quota.day.get(key) ?? { requests: 0, tokens: 0 };
    let requests = Math.min(config.perRun, Math.floor(config.rpm * cfg.minuteMargin) - minute.requests, Math.floor(config.rpd * cfg.dayMargin) - day.requests);
    let tokens = Math.floor(config.tpm * cfg.minuteMargin) - minute.tokens;
    const perItem = row.tokens_per_item ?? cfg.tokensPerExercise;
    for (const stage of config.stages) {
      while (requests > 0) {
        if (claims >= cfg.claimsPerRun) break plan;
        if (stage === 'tipos') {
          // Clasificar por tipo: solo texto, varios por petición.
          const want = Math.min(requests * cfg.types.batch, Math.floor(tokens / cfg.types.tokensPerItem));
          if (want <= 0) continue plan;
          claims++;
          const rows = await claimTypes(db, want, now, cfg);
          if (!rows.length) break;
          for (let i = 0; i < rows.length; i += cfg.types.batch) {
            const chunk = rows.slice(i, i + cfg.types.batch);
            const parts = typeParts(
              chunk[0].subject,
              chunk.map(item => ({ options: typeOptions(item.subject, JSON.parse(item.topics ?? '[]') as string[]), text: item.text ?? '' })),
            );
            const estimate = chunk.length * cfg.types.tokensPerItem;
            jobs.push({ key, model: row.model, stage, rows: chunk, parts, estimate, periods });
            tokens -= estimate;
            requests--;
          }
          continue;
        }
        // En pdf, un examen por petición; si no, de una vez lo de todas las peticiones que quedan, sin pasar de los tokens del minuto.
        const want = stage === 'pdf' ? (tokens >= cfg.tokensPerPdf ? 30 : 0) : Math.min(requests * config.batch, Math.floor(tokens / perItem));
        if (want <= 0) continue plan;
        claims++;
        const rows = await claim(db, stage, want, now, cfg, { key, id: row.model, helpers });
        if (!rows.length) break;
        const chunks =
          stage === 'pdf'
            ? [rows]
            : Array.from({ length: Math.ceil(rows.length / config.batch) }, (_, i) => rows.slice(i * config.batch, (i + 1) * config.batch));
        for (let i = 0; i < chunks.length; i++) {
          // La primera petición de la pasada siempre cabe, aunque sea un PDF grande.
          const loaded = await load(deps, cfg, stage, chunks[i], jobs.length ? room : Infinity, after);
          if (loaded.left.length) {
            unused.push(...loaded.left, ...chunks.slice(i + 1).flat());
            if (loaded.parts) jobs.push(job(key, row.model, stage, loaded, perItem));
            break plan;
          }
          if (!loaded.parts) continue;
          const added = job(key, row.model, stage, loaded, perItem);
          jobs.push(added);
          room -= loaded.bytes;
          tokens -= added.estimate;
          requests--;
        }
      }
    }
  }
  function job(key: GeminiModelKey, model: string, stage: WorkStage, loaded: Loaded, perItem: number): Job {
    const estimate = stage === 'pdf' ? Math.max(cfg.tokensPerPdf, loaded.rows.length * perItem) : loaded.rows.length * perItem;
    return { key, model, stage, rows: loaded.rows, parts: loaded.parts!, estimate, periods };
  }

  // Se apuntan antes de mandarlas: si otra pasada empieza mientras tanto, ya las cuenta.
  const before = [...after, ...(unused.length ? [release(db, unused, now)] : []), ...jobs.flatMap(job => spend(db, job.key, job.periods, 1, job.estimate))];
  if (before.length) await db.batch(before);
  if (!jobs.length) return { ...summary, skipped: 'sin cupo' };
  summary.peticiones = jobs.length;
  for (const job of jobs) summary.porModelo[job.key] = (summary.porModelo[job.key] ?? 0) + 1;
  const stopped = new Set<GeminiModelKey>();
  const results = await pool(jobs, cfg.parallel, job => runJob(deps, cfg, job, summary, stopped));
  await writeAll(db, results);
  return summary;
}

// ---------- Progreso ----------

type Counts = {
  ejercicios: number;
  hechos: number;
  dudosos: number;
  errores: number;
  pendientes: number;
  en_curso: number;
  comparados: number;
  revisados: number;
};
const COUNT_KEYS: (keyof Counts)[] = ['ejercicios', 'hechos', 'dudosos', 'errores', 'pendientes', 'en_curso', 'comparados', 'revisados'];

/** Peticiones por minuto que puede hacer un modelo (perRun, rpm y tpm con margen, con los tokens medidos) y su tope del día. */
function speed(cfg: TranscribeConfig, key: GeminiModelKey, row: ModelRow | undefined): { perMinute: number; perDay: number } {
  const config = cfg.models[key];
  if (!row?.model) return { perMinute: 0, perDay: 0 };
  const perRequest = (row.tokens_per_item ?? cfg.tokensPerExercise) * config.batch;
  const byTokens = Math.max(1, Math.floor((config.tpm * cfg.minuteMargin) / perRequest));
  return { perMinute: Math.min(config.perRun, Math.floor(config.rpm * cfg.minuteMargin), byTokens), perDay: Math.floor(config.rpd * cfg.dayMargin) };
}

/**
 * Horas para hacer `requests` peticiones a `perMinute`, sin pasar de `perDay` en cada día de
 * Google (hoy ya se han hecho `usedToday`). null si no hay ningún modelo que pueda.
 */
export function hoursFor(requests: number, perMinute: number, perDay: number, usedToday: number, now: Date): number | null {
  if (requests <= 0) return 0;
  if (perMinute <= 0 || perDay <= 0) return null;
  let left = requests;
  let minutes = 0;
  let window = (nextPacificMidnight(now.getTime()) - now.getTime()) / MINUTE;
  let cap = Math.max(0, perDay - usedToday);
  for (let day = 0; day < 1000; day++) {
    const can = Math.min(cap, perMinute * window);
    // En décimas de hora, hacia arriba: si falta algo, nunca sale 0.
    if (left <= can) return Math.ceil(Math.round(((minutes + left / perMinute) / 60) * 1000) / 100) / 10;
    left -= can;
    minutes += window;
    window = 1440;
    cap = perDay;
  }
  return null;
}

/** Progreso por asignatura, por etapa y por modelo, cupos de hoy y cuánto falta. */
export async function transcriptionProgress(db: D1Database, now: Date = new Date(), cfg: TranscribeConfig = GEMINI) {
  const at = now.toISOString();
  const [bySubject, prepared, byStage, models, quota, history, firsts, seconds, thirds, reviews, seen, checked] = await Promise.all([
    db
      .prepare(
        `SELECT subject, COUNT(*) AS ejercicios, SUM(status = 'hecho') AS hechos, SUM(status = 'dudoso') AS dudosos,
          SUM(status = 'error') AS errores, SUM(stage <> 'fin') AS pendientes, SUM(lease IS NOT NULL AND lease >= ?) AS en_curso,
          SUM(text2 IS NOT NULL) AS comparados, SUM(review IS NOT NULL) AS revisados
         FROM exercise_transcriptions GROUP BY subject`,
      )
      .bind(at)
      .all<Counts & { subject: string }>(),
    db.prepare('SELECT subject FROM transcription_subjects').all<{ subject: string }>(),
    db
      .prepare("SELECT stage, COUNT(*) AS n, SUM(subject = 'dibujo') AS dibujo, COUNT(DISTINCT exam) AS examenes FROM exercise_transcriptions GROUP BY stage")
      .all<{ stage: string; n: number; dibujo: number; examenes: number }>(),
    readModels(db),
    db.prepare('SELECT model, requests, tokens FROM gemini_quota WHERE period = ?').bind(dayKey(now.getTime())).all<Usage & { model: string }>(),
    db
      .prepare(
        "SELECT substr(period, 3) AS dia, SUM(requests) AS peticiones, SUM(tokens) AS tokens FROM gemini_quota WHERE period >= 'd:' AND period < 'd;' GROUP BY period ORDER BY period DESC LIMIT 30",
      )
      .all<{ dia: string; peticiones: number; tokens: number }>(),
    db.prepare('SELECT model, COUNT(*) AS n FROM exercise_transcriptions WHERE text IS NOT NULL GROUP BY model').all<{ model: string; n: number }>(),
    db
      .prepare('SELECT model2 AS model, COUNT(*) AS n FROM exercise_transcriptions WHERE text2 IS NOT NULL GROUP BY model2')
      .all<{ model: string; n: number }>(),
    db
      .prepare('SELECT model3 AS model, COUNT(*) AS n FROM exercise_transcriptions WHERE text3 IS NOT NULL GROUP BY model3')
      .all<{ model: string; n: number }>(),
    db
      .prepare('SELECT review_model AS model, COUNT(*) AS n FROM exercise_transcriptions WHERE review IS NOT NULL GROUP BY review_model')
      .all<{ model: string; n: number }>(),
    // Cuántos de los ya comparados (o sacados del PDF) han quedado dudosos, sin contar Dibujo (que se revisa siempre).
    db
      .prepare(
        `SELECT COUNT(*) AS vistos, SUM(review IS NOT NULL OR stage = 'revision' OR status IN ('dudoso', 'error')) AS dudosos FROM exercise_transcriptions
         WHERE subject <> 'dibujo' AND (text2 IS NOT NULL OR (pdf IS NOT NULL AND text IS NOT NULL))`,
      )
      .first<{ vistos: number; dudosos: number | null }>(),
    // De los que ya tienen la tercera, cuántos han seguido sin resolver (al último modelo).
    db
      .prepare("SELECT COUNT(*) AS n, SUM(stage = 'revision' OR review IS NOT NULL) AS sin FROM exercise_transcriptions WHERE text3 IS NOT NULL")
      .first<{ n: number; sin: number | null }>(),
  ]);
  const waitingFinal = Number(
    (await db
      .prepare(`SELECT COUNT(*) AS n FROM exercise_transcriptions WHERE ${FINAL}`)
      .bind(cfg.attempts * 2, cfg.attempts, helperList(cfg, models))
      .first<number>('n')) ?? 0,
  );
  const types = await db
    .prepare(
      `SELECT SUM(types IS NOT NULL AND types <> '[]') AS clasificados, SUM(types = '[]') AS sin_tipo, SUM(${TYPES_QUEUE}) AS pendientes
       FROM exercise_transcriptions WHERE topics IS NOT NULL AND topics <> '[]'`,
    )
    .first<{ clasificados: number | null; sin_tipo: number | null; pendientes: number | null }>();
  const empty = (): Counts => Object.fromEntries(COUNT_KEYS.map(key => [key, 0])) as Counts;
  const rows = new Map(bySubject.results.map(row => [row.subject, row]));
  const ready = new Set(prepared.results.map(row => row.subject));
  const asignaturas = ALL_TRANSCRIBE_SUBJECTS.map(subject => {
    const row = rows.get(subject);
    const counts = empty();
    for (const key of COUNT_KEYS) counts[key] = Number(row?.[key] ?? 0);
    return {
      asignatura: subject,
      nombre: subjects[subject],
      desde: (PDF_SUBJECTS as readonly string[]).includes(subject) ? ('pdf' as const) : ('imagen' as const),
      preparada: ready.has(subject),
      ...counts,
    };
  });
  const total = empty();
  for (const subject of asignaturas) for (const key of COUNT_KEYS) total[key] += subject[key];
  const stage = (name: string) => byStage.results.find(row => row.stage === name) ?? { stage: name, n: 0, dibujo: 0, examenes: 0 };
  const etapas = Object.fromEntries([...STAGES, 'fin'].map(name => [name, Number(stage(name).n)])) as Record<TranscribeStage | 'fin', number>;
  const used = new Map(quota.results.map(row => [row.model, row]));
  const done = new Map<string, number>();
  for (const list of [firsts, seconds, thirds, reviews]) for (const row of list.results) done.set(row.model, (done.get(row.model) ?? 0) + row.n);
  const keys = Object.keys(cfg.models) as GeminiModelKey[];
  const modelos = keys.map(key => {
    const config = cfg.models[key];
    const row = models.get(key);
    const blocked = row?.blocked_until && Date.parse(row.blocked_until) > now.getTime() ? row.blocked_until : null;
    return {
      clave: key,
      nombre: config.name,
      id: row?.model ?? null,
      estado: !row?.checked_at ? 'sin comprobar' : !row.model ? 'no está' : blocked ? 'esperando' : 'listo',
      etapas: config.stages,
      espera_hasta: blocked,
      hoy: { peticiones: used.get(key)?.requests ?? 0, tope: Math.floor(config.rpd * cfg.dayMargin), limite: config.rpd },
      ejercicios: row?.model ? (done.get(row.model) ?? 0) : 0,
      tokens_por_ejercicio: row?.tokens_per_item ? Math.round(row.tokens_per_item) : null,
      ultimo_error: row?.last_error ?? null,
    };
  });

  // Cuánto falta. Las etapas van a la vez (cada una con sus modelos), así que manda la más lenta.
  // units: peticiones, o ejercicios si perRequest da los de cada petición (el lote de cada modelo).
  const hoursOf = (units: number, group: GeminiModelKey[], perRequest: (key: GeminiModelKey) => number = () => 1) => {
    const speeds = group.map(key => {
      const value = speed(cfg, key, models.get(key));
      return { perMinute: value.perMinute * perRequest(key), perDay: value.perDay * perRequest(key) };
    });
    const sum = (pick: (value: { perMinute: number; perDay: number }) => number) => speeds.reduce((total, value) => total + pick(value), 0);
    const today = group.reduce((total, key) => total + (models.get(key)?.model ? (used.get(key)?.requests ?? 0) * perRequest(key) : 0), 0);
    return hoursFor(
      units,
      sum(value => value.perMinute),
      sum(value => value.perDay),
      today,
      now,
    );
  };
  const doing = (stage: WorkStage) => keys.filter(key => cfg.models[key].stages.includes(stage));
  const batchOf = (key: GeminiModelKey) => cfg.models[key].batch;
  const first = stage('primera');
  const second = stage('segunda');
  const pdf = stage('pdf');
  const review = stage('revision');
  const dudosoRate = seen?.vistos ? Number(seen.dudosos ?? 0) / seen.vistos : 0.15;
  const coming = first.n + second.n + pdf.n - first.dibujo - second.dibujo;
  // Los que revisan dudosos: los que hay más los que llegarán. Una parte sigue sin resolver y va al último modelo.
  const helping = Math.max(0, review.n - waitingFinal) + Math.round(dudosoRate * coming);
  const unresolvedRate = checked && checked.n >= 20 ? Number(checked.sin ?? 0) / checked.n : 0.3;
  const expectedFinal = Math.round(waitingFinal + first.dibujo + second.dibujo + unresolvedRate * helping);
  const porEtapa = {
    primera: hoursOf(first.n, doing('primera')),
    segunda_y_pdf: hoursOf(Math.ceil((first.n + second.n) / batchOf('lite35')) + pdf.examenes, ['lite31', 'lite35']),
    revision: hoursOf(helping, doing('revision'), batchOf),
    revision_final: hoursOf(expectedFinal, doing('final'), batchOf),
  };
  const values = Object.values(porEtapa);
  return {
    cada: 'minuto (a cualquier hora, hasta acabar)',
    asignaturas_preparadas: ready.size,
    total,
    etapas,
    /** De los que están en la revisión, los que esperan al último modelo (Dibujo y lo que sigue sin resolver). */
    revision_final: waitingFinal,
    /** Clasificar por tipo (solo los transcritos bien con algún tema que tiene lista de tipos). */
    tipos: { clasificados: Number(types?.clasificados ?? 0), sin_tipo: Number(types?.sin_tipo ?? 0), pendientes: Number(types?.pendientes ?? 0) },
    asignaturas,
    modelos,
    dias: history.results,
    estimacion: {
      horas_que_faltan: values.some(value => value === null) ? null : Math.max(0, ...(values as number[])),
      por_etapa_en_horas: porEtapa,
      /** Ejercicios que se calcula que acabarán en el último modelo. */
      revisiones_previstas: expectedFinal,
      dudosos_por_ciento: Math.round(dudosoRate * 100),
    },
  };
}

/**
 * Todo en un JSON, por asignatura y en orden. SQLite arma el JSON de cada asignatura (un solo
 * texto por consulta): así el Worker apenas gasta CPU aunque haya miles de filas. texto es la
 * que vale (BEST_TEXT: la revisión, la tercera, la segunda o la primera, en ese orden).
 */
export async function transcriptionExport(db: D1Database, now: Date, only?: string): Promise<string> {
  const list = only ? ALL_TRANSCRIBE_SUBJECTS.filter(subject => subject === only) : ALL_TRANSCRIBE_SUBJECTS;
  const parts = await Promise.all(
    list.map(subject =>
      db
        .prepare(
          `SELECT json_group_array(json_object('id', exercise_id, 'estado', status, 'etapa', stage, 'texto', ${BEST_TEXT},
             'primera', json_object('texto', text, 'modelo', model), 'segunda', json_object('texto', text2, 'modelo', model2, 'parecido', agreement),
             'tercera', json_object('texto', text3, 'modelo', model3, 'parecido', agreement3),
             'revision', json_object('texto', review, 'modelo', review_model), 'examen', exam, 'nombre', label,
             'tipos', json(types), 'modelo_tipos', types_model,
             'tokens', tokens, 'neuronas', ROUND(neurons, 2), 'intentos', attempts, 'nota', note, 'fecha', updated_at)) AS data
           FROM (SELECT * FROM exercise_transcriptions WHERE subject = ? ORDER BY queue)`,
        )
        .bind(subject)
        .first<string>('data'),
    ),
  );
  const body = list.map((subject, i) => `${JSON.stringify(subject)}:${parts[i] ?? '[]'}`).join(',\n');
  return `{"exportado":${JSON.stringify(now.toISOString())},"asignaturas":{\n${body}\n}}\n`;
}

const HEADERS = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' };

async function digest(value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
}

/** Compara la clave con el secreto sin dar pistas por el tiempo que tarda. */
export async function sameSecret(given: string, secret: string): Promise<boolean> {
  const [a, b] = await Promise.all([digest(given), digest(secret)]);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0 && secret.length > 0;
}

/**
 * GET /api/transcripciones con el secreto TRANSCRIBE_TOKEN (cabecera Authorization: Bearer …
 * o ?key=…): progreso en JSON. Con ?descargar, todo en un archivo (o solo una asignatura con
 * &asignatura=lengua).
 */
export async function handleTranscriptions(req: Request, db: D1Database, secret: string | undefined, now: Date): Promise<Response> {
  const token = (secret ?? '').trim();
  if (!token) return Response.json({ error: 'Falta el secreto TRANSCRIBE_TOKEN.' }, { status: 503, headers: HEADERS });
  if (req.method !== 'GET') return new Response(null, { status: 405, headers: HEADERS });
  const url = new URL(req.url);
  const header = /^Bearer\s+(.+)$/i.exec(req.headers.get('Authorization') ?? '')?.[1] ?? '';
  const given = (header || url.searchParams.get('key') || '').trim();
  if (!given || !(await sameSecret(given, token))) return Response.json({ error: 'Falta la clave o no es correcta.' }, { status: 401, headers: HEADERS });
  if (url.searchParams.has('descargar')) {
    const only = url.searchParams.get('asignatura') || undefined;
    if (only && !ALL_TRANSCRIBE_SUBJECTS.includes(only)) {
      return Response.json({ error: `Asignatura desconocida. Son: ${ALL_TRANSCRIBE_SUBJECTS.join(', ')}.` }, { status: 400, headers: HEADERS });
    }
    const name = `transcripciones-${only ? only + '-' : ''}${now.toISOString().slice(0, 10)}.json`;
    return new Response(await transcriptionExport(db, now, only), {
      headers: { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"` },
    });
  }
  return new Response(JSON.stringify(await transcriptionProgress(db, now), null, 2), {
    headers: { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
}
