/**
 * Transcripción nocturna en D1 (ver transcribe.ts):
 * - Cola: una fila por ejercicio en exercise_transcriptions. Cada pasada prepara como mucho
 *   una asignatura (la lee de web/pau-data y añade sus ejercicios como pendientes), así no
 *   gasta mucha CPU. Si cambia el número de ejercicios de una asignatura (index.json), se
 *   vuelve a preparar y entran solo los nuevos.
 * - Pasada del cron (runTranscription): solo de 03:00 a 05:00 en Madrid. Aparta neuronas,
 *   coge unos pocos ejercicios (primero los errores de otra noche, luego por orden) y los
 *   manda a la IA a la vez. Lo gastado cuenta en ai_usage: en la fila 'transcripcion' (la
 *   noche) y en la fila '*' (el tope de la app), así los alumnos siempre tienen su parte.
 * - /api/transcripciones (handleTranscriptions): progreso y descarga, con TRANSCRIBE_TOKEN.
 */
import type { PauIndex, PauSubjectData } from '../pau-model.ts';
import { pauSubjectFile } from '../pau-model.ts';
import { subjects } from '../subjects.ts';
import { AI_LIMITS, AI_MODELS } from './config.ts';
import { imageDataUrl, type AssetFetcher } from './exercise.ts';
import { estimateNeurons, readLimits, utcDay } from './limits.ts';
import type { AiProvider, AiUsage } from './provider.ts';
import {
  TRANSCRIBE_SUBJECTS,
  classifyTranscription,
  cleanTranscription,
  inTranscribeWindow,
  runsPerNight,
  transcribeCandidates,
  transcribeMessages,
  type TranscribeStatus,
} from './transcribe.ts';

/** Fila de ai_usage con lo que gasta la transcripción cada noche (messages = ejercicios). */
export const TRANSCRIBE_USAGE_ID = 'transcripcion';
const GLOBAL = '*';

export type TranscribeLimits = typeof AI_LIMITS.transcribe & { globalDailyNeurons: number };
const LIMITS: TranscribeLimits = { ...AI_LIMITS.transcribe, globalDailyNeurons: AI_LIMITS.globalDailyNeurons };

export type TranscribeDeps = {
  db: D1Database;
  provider: AiProvider | null;
  assets: AssetFetcher;
  now: Date;
  limits?: TranscribeLimits;
};

export type RunSummary = {
  /** Por qué no ha hecho nada, si no ha hecho nada. */
  skipped?: 'fuera de la franja' | 'sin IA' | 'sin neuronas' | 'nada pendiente';
  /** Asignatura que ha preparado en esta pasada. */
  prepared?: string;
  hecho: number;
  dudoso: number;
  error: number;
  neurons: number;
};

/** Ejercicios que llevan demasiado «en curso» (la pasada se cortó): pasan a error y se reintentan otra noche. */
async function releaseStale(db: D1Database, now: Date, limits: TranscribeLimits): Promise<void> {
  const before = new Date(now.getTime() - limits.staleMinutes * 60_000).toISOString();
  await db
    .prepare(
      "UPDATE exercise_transcriptions SET status = 'error', note = 'La pasada se cortó sin terminar.', updated_at = ? WHERE status = 'en_curso' AND updated_at < ?",
    )
    .bind(now.toISOString(), before)
    .run();
}

/** Prepara la primera asignatura (en orden) que no está en la cola o que ha cambiado. Una como mucho por pasada. */
export async function prepareNextSubject(db: D1Database, assets: AssetFetcher, now: Date): Promise<string | null> {
  const response = await assets('/pau-data/index.json');
  if (!response.ok) throw new Error(`No se pudo leer /pau-data/index.json (${response.status})`);
  const index = (await response.json()) as PauIndex;
  const counts = new Map(index.subjects.map(summary => [summary.subject, summary.exercises]));
  const { results } = await db.prepare('SELECT subject, exercises FROM transcription_subjects').all<{ subject: string; exercises: number }>();
  const prepared = new Map(results.map(row => [row.subject, row.exercises]));
  const subject = TRANSCRIBE_SUBJECTS.find(id => counts.has(id) && prepared.get(id) !== counts.get(id));
  if (!subject) return null;

  const file = await assets(pauSubjectFile(subject));
  if (!file.ok) throw new Error(`No se pudo leer ${pauSubjectFile(subject)} (${file.status})`);
  const items = transcribeCandidates((await file.json()) as PauSubjectData);
  // Orden de la cola: asignatura (en el orden de TRANSCRIBE_SUBJECTS) y, dentro, el de la Biblioteca.
  const base = TRANSCRIBE_SUBJECTS.indexOf(subject) * 100_000;
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO exercise_transcriptions (exercise_id, subject, queue, images, status, attempts, neurons)
         SELECT json_extract(value, '$.id'), ?, ? + key, json_extract(value, '$.images'), 'pendiente', 0, 0 FROM json_each(?)`,
      )
      .bind(subject, base, JSON.stringify(items)),
    db
      .prepare(
        `INSERT INTO transcription_subjects (subject, exercises, candidates, prepared_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(subject) DO UPDATE SET exercises = excluded.exercises, candidates = excluded.candidates, prepared_at = excluded.prepared_at`,
      )
      .bind(subject, counts.get(subject)!, items.length, now.toISOString()),
  ]);
  return subject;
}

const ADD = `INSERT INTO ai_usage (user_id, day, messages, neurons) VALUES (?, ?, 0, ?)
ON CONFLICT(user_id, day) DO UPDATE SET neurons = neurons + excluded.neurons WHERE neurons + excluded.neurons <= ? RETURNING neurons`;

/**
 * Aparta neuronas para hasta perRun ejercicios sin pasar del tope de la noche ni comerse lo
 * de los alumnos (globalDailyNeurons − keepForStudents en la fila '*'). Devuelve cuántos.
 */
async function reserveRun(db: D1Database, day: string, limits: TranscribeLimits): Promise<number> {
  const used = async (user: string) =>
    (await db.prepare('SELECT neurons FROM ai_usage WHERE user_id = ? AND day = ?').bind(user, day).first<number>('neurons')) ?? 0;
  const appCap = limits.globalDailyNeurons - limits.keepForStudents;
  const [night, app] = await Promise.all([used(TRANSCRIBE_USAGE_ID), used(GLOBAL)]);
  const count = Math.min(
    limits.perRun,
    Math.floor((limits.nightlyNeurons - night) / limits.reserveNeurons),
    Math.floor((appCap - app) / limits.reserveNeurons),
  );
  if (count <= 0) return 0;
  const amount = count * limits.reserveNeurons;
  // Comprobar y sumar en la misma sentencia: si otra cosa ha gastado entre medias, no se pasa.
  if (!(await db.prepare(ADD).bind(TRANSCRIBE_USAGE_ID, day, amount, limits.nightlyNeurons).first())) return 0;
  if (!(await db.prepare(ADD).bind(GLOBAL, day, amount, appCap).first())) {
    await giveBack(db, day, amount);
    return 0;
  }
  return count;
}

/** Devuelve neuronas apartadas que no se han usado. */
async function giveBack(db: D1Database, day: string, neurons: number): Promise<void> {
  await db
    .prepare('UPDATE ai_usage SET neurons = MAX(0, neurons - ?) WHERE day = ? AND user_id IN (?, ?)')
    .bind(neurons, day, TRANSCRIBE_USAGE_ID, GLOBAL)
    .run();
}

type Claimed = { id: string; subject: string; images: string; queue: number };

/** Coge hasta `count` ejercicios: primero los errores de una noche anterior que aún tienen intento, luego los pendientes, por orden. */
async function claim(db: D1Database, count: number, day: string, now: Date, limits: TranscribeLimits): Promise<Claimed[]> {
  const { results } = await db
    .prepare(
      `UPDATE exercise_transcriptions SET status = 'en_curso', attempts = attempts + 1, night = ?, updated_at = ?
       WHERE exercise_id IN (
         SELECT exercise_id FROM exercise_transcriptions
         WHERE status = 'pendiente' OR (status = 'error' AND attempts < ? AND night < ?)
         ORDER BY status = 'pendiente', queue LIMIT ?)
       RETURNING exercise_id AS id, subject, images, queue`,
    )
    .bind(day, now.toISOString(), limits.attempts, day, count)
    .all<Claimed>();
  return results.sort((a, b) => a.queue - b.queue);
}

const SETTLE = 'UPDATE ai_usage SET neurons = MAX(0, neurons + ?), messages = messages + (user_id = ?) WHERE day = ? AND user_id IN (?, ?)';

/** Transcribe un ejercicio y guarda el resultado. Nunca falla: un error queda apuntado en la fila. */
async function transcribeOne(
  deps: TranscribeDeps,
  item: Claimed,
  day: string,
  limits: TranscribeLimits,
): Promise<{ status: TranscribeStatus; neurons: number }> {
  const { db, provider, assets, now } = deps;
  const model = AI_MODELS.transcribe;
  let usage: AiUsage | null = null;
  let status: TranscribeStatus = 'error';
  let text: string | null = null;
  let note: string | null = null;
  try {
    const paths = (JSON.parse(item.images) as string[]).slice(0, limits.maxImages);
    const images = await Promise.all(paths.map(path => imageDataUrl(assets, path)));
    if (!images.length || images.some(image => !image)) throw new Error('No se pudo leer la imagen del ejercicio.');
    const result = await provider!.complete!({
      model: model.id,
      options: model.options,
      messages: transcribeMessages(item.subject, images as string[]),
      maxTokens: limits.maxTokens,
      temperature: 0,
    });
    usage = result.usage;
    text = cleanTranscription(result.text);
    if (!text) throw new Error('La IA ha devuelto una transcripción vacía.');
    const verdict = classifyTranscription(text, result.cut, limits.minChars);
    status = verdict.status;
    note = verdict.note ?? null;
  } catch (error) {
    status = 'error';
    text = null;
    note = (error instanceof Error ? error.message : String(error)).slice(0, 300);
  }
  // Si la IA respondió sin decir lo gastado, se cuenta lo apartado; si no llegó a responder, nada.
  const neurons = usage ? estimateNeurons(model, usage) : status === 'error' ? 0 : limits.reserveNeurons;
  await db.batch([
    db
      .prepare('UPDATE exercise_transcriptions SET status = ?, text = ?, model = ?, neurons = neurons + ?, note = ?, updated_at = ? WHERE exercise_id = ?')
      .bind(status, text, model.id, neurons, note, now.toISOString(), item.id),
    db.prepare(SETTLE).bind(neurons - limits.reserveNeurons, TRANSCRIBE_USAGE_ID, day, TRANSCRIBE_USAGE_ID, GLOBAL),
  ]);
  return { status, neurons };
}

/** Una pasada del cron. */
export async function runTranscription(deps: TranscribeDeps): Promise<RunSummary> {
  const { db, provider, assets, now } = deps;
  const summary: RunSummary = { hecho: 0, dudoso: 0, error: 0, neurons: 0 };
  if (!inTranscribeWindow(now, (deps.limits ?? LIMITS).window)) return { ...summary, skipped: 'fuera de la franja' };
  if (!provider?.complete) return { ...summary, skipped: 'sin IA' };
  // El tope de la app es el de /admin, si se ha cambiado.
  const limits = deps.limits ?? { ...LIMITS, globalDailyNeurons: (await readLimits(db)).globalDailyNeurons };
  await releaseStale(db, now, limits);
  const prepared = await prepareNextSubject(db, assets, now);
  if (prepared) summary.prepared = prepared;
  const day = utcDay(now);
  const reserved = await reserveRun(db, day, limits);
  if (!reserved) return { ...summary, skipped: 'sin neuronas' };
  const items = await claim(db, reserved, day, now, limits);
  if (items.length < reserved) await giveBack(db, day, (reserved - items.length) * limits.reserveNeurons);
  if (!items.length) return { ...summary, skipped: 'nada pendiente' };
  for (const result of await Promise.all(items.map(item => transcribeOne(deps, item, day, limits)))) {
    summary[result.status as 'hecho' | 'dudoso' | 'error']++;
    summary.neurons += result.neurons;
  }
  summary.neurons = Math.round(summary.neurons * 10) / 10;
  return summary;
}

type Counts = { ejercicios: number; hechos: number; dudosos: number; errores: number; pendientes: number; en_curso: number; neuronas: number };

/** Progreso por asignatura, las últimas noches y una estimación de lo que falta. */
export async function transcriptionProgress(db: D1Database, limits: TranscribeLimits = LIMITS) {
  const [bySubject, prepared, nights] = await Promise.all([
    db
      .prepare(
        `SELECT subject, COUNT(*) AS ejercicios, SUM(status = 'hecho') AS hechos, SUM(status = 'dudoso') AS dudosos,
          SUM(status = 'error') AS errores, SUM(status = 'pendiente') AS pendientes, SUM(status = 'en_curso') AS en_curso,
          ROUND(SUM(neurons), 1) AS neuronas
         FROM exercise_transcriptions GROUP BY subject`,
      )
      .all<Counts & { subject: string }>(),
    db.prepare('SELECT subject FROM transcription_subjects').all<{ subject: string }>(),
    db
      .prepare('SELECT day AS noche, messages AS ejercicios, ROUND(neurons, 1) AS neuronas FROM ai_usage WHERE user_id = ? ORDER BY day DESC LIMIT 30')
      .bind(TRANSCRIBE_USAGE_ID)
      .all<{ noche: string; ejercicios: number; neuronas: number }>(),
  ]);
  const empty = (): Counts => ({ ejercicios: 0, hechos: 0, dudosos: 0, errores: 0, pendientes: 0, en_curso: 0, neuronas: 0 });
  const rows = new Map(bySubject.results.map(row => [row.subject, row]));
  const ready = new Set(prepared.results.map(row => row.subject));
  const asignaturas = TRANSCRIBE_SUBJECTS.map(subject => {
    const row = rows.get(subject);
    const counts = empty();
    for (const key of Object.keys(counts) as (keyof Counts)[]) counts[key] = Number(row?.[key] ?? 0);
    return { asignatura: subject, nombre: subjects[subject], preparada: ready.has(subject), ...counts };
  });
  const total = empty();
  for (const subject of asignaturas) for (const key of Object.keys(total) as (keyof Counts)[]) total[key] += subject[key];
  total.neuronas = Math.round(total.neuronas * 10) / 10;
  // Estimación con lo gastado hasta ahora. Cada noche caben como mucho las pasadas del cron por
  // perRun, y lo que dejen las neuronas. Solo cuenta las asignaturas ya preparadas (la primera
  // noche se preparan todas en las primeras pasadas).
  const finished = total.hechos + total.dudosos + total.errores;
  const perExercise = finished ? total.neuronas / finished : null;
  const left = total.pendientes + total.en_curso + total.errores;
  const perNight = perExercise && Math.min(Math.floor(limits.nightlyNeurons / perExercise), runsPerNight(limits.window) * limits.perRun);
  return {
    franja: `${limits.window.from}–${limits.window.to} (hora de Madrid)`,
    tope_por_noche: limits.nightlyNeurons,
    asignaturas_preparadas: ready.size,
    total,
    asignaturas,
    noches: nights.results,
    estimacion: perExercise &&
      perNight && {
        neuronas_por_ejercicio: Math.round(perExercise * 10) / 10,
        ejercicios_por_noche: perNight,
        noches_que_faltan: Math.ceil(left / perNight),
      },
  };
}

/**
 * Todo en un JSON, por asignatura y en orden. SQLite arma el JSON de cada asignatura (un solo
 * texto por consulta): así el Worker apenas gasta CPU aunque haya miles de filas.
 */
export async function transcriptionExport(db: D1Database, now: Date, only?: string): Promise<string> {
  const list = only ? TRANSCRIBE_SUBJECTS.filter(subject => subject === only) : TRANSCRIBE_SUBJECTS;
  const parts = await Promise.all(
    list.map(subject =>
      db
        .prepare(
          `SELECT json_group_array(json_object('id', exercise_id, 'estado', status, 'texto', text, 'modelo', model, 'neuronas', ROUND(neurons, 2),
             'intentos', attempts, 'nota', note, 'fecha', updated_at)) AS data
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
    if (only && !(TRANSCRIBE_SUBJECTS as readonly string[]).includes(only)) {
      return Response.json({ error: `Asignatura desconocida. Son: ${TRANSCRIBE_SUBJECTS.join(', ')}.` }, { status: 400, headers: HEADERS });
    }
    const name = `transcripciones-${only ? only + '-' : ''}${now.toISOString().slice(0, 10)}.json`;
    return new Response(await transcriptionExport(db, now, only), {
      headers: { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"` },
    });
  }
  return new Response(JSON.stringify(await transcriptionProgress(db), null, 2), { headers: { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8' } });
}
