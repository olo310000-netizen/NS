import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { migrate } from '../migrations.ts';
import { schemaSql, testDb } from '../test-d1.ts';
import { AI_LIMITS, AI_MODELS } from './config.ts';
import { base64, type AssetFetcher } from './exercise.ts';
import { fakeProvider } from './fake.ts';
import type { AiCompletion, AiProvider, AiRequest } from './provider.ts';
import {
  TRANSCRIBE_CRON,
  TRANSCRIBE_MARKER,
  TRANSCRIBE_SUBJECTS,
  classifyTranscription,
  cleanTranscription,
  inTranscribeWindow,
  runsPerNight,
  transcribeCandidates,
  transcribeMessages,
} from './transcribe.ts';
import {
  TRANSCRIBE_USAGE_ID,
  handleTranscriptions,
  runTranscription,
  sameSecret,
  transcriptionExport,
  transcriptionProgress,
  type TranscribeLimits,
} from './transcribe-store.ts';
import { readCompletion } from './workers-ai.ts';
import { saveLimits } from './limits.ts';

const WEB = new URL('../../../web/', import.meta.url);
const at = (iso: string) => new Date(iso);

// ---------- Cuándo ----------

test('franja de 03:00 a 05:00 en Madrid, en invierno y en verano', () => {
  // Invierno (UTC+1).
  assert.equal(inTranscribeWindow(at('2027-01-15T01:59:00Z')), false, '02:59');
  assert.equal(inTranscribeWindow(at('2027-01-15T02:00:00Z')), true, '03:00');
  assert.equal(inTranscribeWindow(at('2027-01-15T03:59:00Z')), true, '04:59');
  assert.equal(inTranscribeWindow(at('2027-01-15T04:00:00Z')), false, '05:00');
  // Verano (UTC+2).
  assert.equal(inTranscribeWindow(at('2027-07-15T00:59:00Z')), false, '02:59');
  assert.equal(inTranscribeWindow(at('2027-07-15T01:00:00Z')), true, '03:00');
  assert.equal(inTranscribeWindow(at('2027-07-15T02:59:00Z')), true, '04:59');
  assert.equal(inTranscribeWindow(at('2027-07-15T03:00:00Z')), false, '05:00');
});

test('franja en las noches del cambio de hora', () => {
  // 29 de marzo de 2026: a las 02:00 pasan a ser las 03:00.
  assert.equal(inTranscribeWindow(at('2026-03-29T00:59:00Z')), false, '01:59 en invierno');
  assert.equal(inTranscribeWindow(at('2026-03-29T01:00:00Z')), true, '03:00 en verano');
  assert.equal(inTranscribeWindow(at('2026-03-29T03:00:00Z')), false, '05:00');
  // 25 de octubre de 2026: a las 03:00 vuelven a ser las 02:00 (la hora de 02:00 a 03:00 se repite).
  assert.equal(inTranscribeWindow(at('2026-10-25T00:59:00Z')), false, '02:59 en verano');
  assert.equal(inTranscribeWindow(at('2026-10-25T01:30:00Z')), false, '02:30 en invierno');
  assert.equal(inTranscribeWindow(at('2026-10-25T02:00:00Z')), true, '03:00 en invierno');
  assert.equal(inTranscribeWindow(at('2026-10-25T04:00:00Z')), false, '05:00');
});

/** Minutos del día (UTC) en que salta TRANSCRIBE_CRON ('*\/2 1-3 * * *'). */
function cronMinutes(cron: string): number[] {
  const [minute, hour] = cron.split(' ');
  const step = Number(/^\*\/(\d+)$/.exec(minute)![1]);
  const [from, to] = hour.split('-').map(Number);
  const out: number[] = [];
  for (let h = from; h <= to; h++) for (let m = 0; m < 60; m += step) out.push(h * 60 + m);
  return out;
}

test('pasadas por noche: 60 (una cada 2 minutos durante 2 horas)', () => {
  assert.equal(runsPerNight(), 60);
});

test('el cron está en wrangler.json y salta 60 veces dentro de la franja cada noche (también con cambio de hora)', () => {
  const wrangler = JSON.parse(readFileSync(new URL('../../../wrangler.json', import.meta.url), 'utf8'));
  assert.ok(wrangler.triggers.crons.includes(TRANSCRIBE_CRON));
  assert.ok(wrangler.triggers.crons.includes('*/30 * * * *'), 'el de calendarios y notificaciones sigue');
  for (const day of ['2027-01-15', '2027-07-15', '2026-03-29', '2026-10-25']) {
    const inside = cronMinutes(TRANSCRIBE_CRON).filter(minute => inTranscribeWindow(new Date(Date.parse(day + 'T00:00:00Z') + minute * 60_000)));
    assert.equal(inside.length, 60, day);
  }
});

// ---------- Qué ----------

test('candidatos: sin enunciado en texto y con imagen que lee el modelo, en orden', () => {
  const exercise = (id: string, images: string[], text?: string) => ({ id, images, ...(text ? { statement: { text, origin: 'manual' } } : {}) }) as never;
  const items = transcribeCandidates({
    exercises: [
      exercise('a', ['/pau-practice/a.webp']),
      exercise('b', ['/pau-practice/b.webp'], 'Ya tiene texto'),
      exercise('c', []),
      exercise('d', ['/pau/dibujo/lamina.pdf']),
      exercise('e', ['/x/1.png', '/x/2.jpg']),
    ],
  });
  assert.deepEqual(items, [
    { id: 'a', images: ['/pau-practice/a.webp'] },
    { id: 'e', images: ['/x/1.png', '/x/2.jpg'] },
  ]);
});

test('con los datos de verdad: unos 1.950 ejercicios de las 8 asignaturas', () => {
  const counts = Object.fromEntries(
    TRANSCRIBE_SUBJECTS.map(subject => [subject, transcribeCandidates(JSON.parse(readFileSync(new URL(`pau-data/${subject}.json`, WEB), 'utf8'))).length]),
  );
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  assert.ok(total > 1800 && total < 2300, `total ${total}: ${JSON.stringify(counts)}`);
  for (const subject of TRANSCRIBE_SUBJECTS) assert.ok(counts[subject] > 50, subject);
});

test('instrucciones: reglas, imágenes en orden y la lámina en Dibujo', () => {
  const [system, user] = transcribeMessages('quimica', ['data:image/webp;base64,AAA', 'data:image/webp;base64,BBB']);
  const rules = system.content as string;
  assert.ok(rules.startsWith(TRANSCRIBE_MARKER));
  for (const piece of ['tal cual', '$...$', 'Markdown', '[FIGURA:', '[ILEGIBLE]', 'INSTRUCCIONES:', 'No resuelvas']) {
    assert.ok(rules.includes(piece) || rules.toLowerCase().includes(piece.toLowerCase()), piece);
  }
  assert.ok(!rules.includes('Dibujo Técnico'));
  const parts = user.content as { type: string; text?: string; image_url?: { url: string } }[];
  assert.match(parts[0].text!, /2 imágenes/);
  assert.deepEqual(
    parts.slice(1).map(part => part.image_url!.url),
    ['data:image/webp;base64,AAA', 'data:image/webp;base64,BBB'],
  );
  assert.ok((transcribeMessages('dibujo', ['x'])[0].content as string).includes('lámina de Dibujo Técnico'));
});

// ---------- Cómo queda ----------

const EXERCISE = 'Ejercicio 3 (2 puntos)\na) Define fotosíntesis. (1 punto)\nb) Explica la fase luminosa. (1 punto)';

test('clasificar: hecho, o dudoso con el motivo', () => {
  assert.deepEqual(classifyTranscription(EXERCISE, false), { status: 'hecho' });
  assert.deepEqual(classifyTranscription('INSTRUCCIONES: Elige una opción.\n\n' + EXERCISE, false), { status: 'hecho' });
  assert.equal(classifyTranscription(EXERCISE + ' [ILEGIBLE] ', false).note, 'tiene partes ilegibles');
  assert.equal(classifyTranscription(EXERCISE, true).status, 'dudoso', 'cortada');
  assert.equal(classifyTranscription('a) Calcula x.', false).note, 'muy corta');
  assert.equal(classifyTranscription('INSTRUCCIONES: Dispone de 90 minutos. Elija una de las dos opciones propuestas.', false).status, 'dudoso');
  assert.equal(classifyTranscription('Lo siento, no puedo leer la imagen que me has enviado porque está borrosa.', false).note, 'no parece un ejercicio');
  assert.equal(classifyTranscription('$$12 + 34 = 46$$\n$$56 - 7 = 49$$\n$$100 / 4 = 25$$', false).note, 'no parece un ejercicio');
  // En Dibujo lo importante es la figura: una descripción larga cuenta.
  assert.equal(classifyTranscription('[FIGURA: lámina con la planta y el alzado de una pieza; cotas 40, 25 y 10 mm; escala 1:2]', false).status, 'hecho');
});

test('limpiar: sin espacios alrededor ni bloque de código que lo envuelva', () => {
  assert.equal(cleanTranscription('```markdown\n' + EXERCISE + '\n```'), EXERCISE);
  assert.equal(cleanTranscription('\n  ' + EXERCISE + '  \n'), EXERCISE);
});

test('respuesta sin streaming de Workers AI: formato OpenAI y formato antiguo', () => {
  const openai = readCompletion(
    { choices: [{ message: { content: 'Hola' }, finish_reason: 'stop' }], usage: { prompt_tokens: 900, completion_tokens: 120 } },
    1500,
  );
  assert.deepEqual(openai, { text: 'Hola', usage: { promptTokens: 900, completionTokens: 120 }, cut: false });
  assert.equal(readCompletion({ choices: [{ message: { content: 'Hola' }, finish_reason: 'length' }] }, 1500).cut, true);
  const old = readCompletion({ response: 'Hola', usage: { prompt_tokens: 10, completion_tokens: 1500 } }, 1500);
  assert.equal(old.text, 'Hola');
  assert.equal(old.cut, true, 'ha llegado al tope de tokens');
  assert.throws(() => readCompletion({ result: {} }, 1500), /no ha devuelto texto/);
});

test('base64 rápido: igual que el de Node', () => {
  for (let n = 0; n < 40; n++) {
    const bytes = new Uint8Array(n).map((_, i) => (i * 97 + n * 13) & 255);
    assert.equal(base64(bytes), Buffer.from(bytes).toString('base64'), `${n} bytes`);
  }
  const random = crypto.getRandomValues(new Uint8Array(65_536));
  assert.equal(base64(random), Buffer.from(random).toString('base64'));
});

// ---------- La cola y la pasada del cron ----------

const NIGHT = at('2027-01-15T02:10:00Z'); // 03:10 en Madrid
const NEXT_NIGHT = at('2027-01-16T02:10:00Z');
const LIMITS: TranscribeLimits = { ...AI_LIMITS.transcribe, globalDailyNeurons: AI_LIMITS.globalDailyNeurons, perRun: 3 };

async function db() {
  const d = testDb();
  await migrate(d, schemaSql());
  return d;
}

type Fixture = Record<string, string[]>; // asignatura → ids
/** La «imagen» de cada ejercicio lleva su id dentro, así la IA de prueba sabe cuál es. */
const imageOf = (id: string) => new TextEncoder().encode('IMG:' + id);

/** web/ de mentira: index.json, un archivo por asignatura y las imágenes. */
function fakeAssets(subjects: Fixture, missing: string[] = []): AssetFetcher {
  return async path => {
    if (path === '/pau-data/index.json') {
      return Response.json({ version: 1, subjects: Object.entries(subjects).map(([subject, ids]) => ({ subject, exercises: ids.length + 1 })) });
    }
    const subject = /^\/pau-data\/(.+)\.json$/.exec(path)?.[1];
    if (subject && subjects[subject]) {
      const exercises = subjects[subject].map(id => ({ id, images: [`/pau-practice/${id}.webp`] }));
      // Uno con enunciado en texto: no entra en la cola.
      exercises.push({ id: `${subject}-con-texto`, images: [`/pau-practice/x.webp`], statement: { text: 'Ya está', origin: 'manual' } } as never);
      return Response.json({ exercises });
    }
    const image = /^\/pau-practice\/(.+)\.webp$/.exec(path)?.[1];
    if (image && !missing.includes(image)) return new Response(imageOf(image));
    return new Response('No encontrado', { status: 404 });
  };
}

/** Id del ejercicio que va en la imagen (data URL) de la petición. */
function exerciseIn(request: AiRequest): string {
  const part = (request.messages[1].content as { type: string; image_url?: { url: string } }[]).find(p => p.type === 'image_url')!;
  return Buffer.from(part.image_url!.url.split(',')[1], 'base64').toString().slice(4);
}

/** IA de prueba: guarda lo que le piden y responde según el ejercicio ('*': todos). cut: los que se cortan. */
function testProvider(answers: Record<string, string | Error> = {}, cut: string[] = []) {
  const calls: AiRequest[] = [];
  const ids: string[] = [];
  const provider: AiProvider = {
    name: 'prueba',
    stream: () => {
      throw new Error('no se usa');
    },
    async complete(request: AiRequest): Promise<AiCompletion> {
      const id = exerciseIn(request);
      calls.push(request);
      ids.push(id);
      const answer = answers[id] ?? answers['*'] ?? EXERCISE;
      if (answer instanceof Error) throw answer;
      return { text: answer, usage: { promptTokens: 1000, completionTokens: 400 }, cut: cut.includes(id) };
    },
  };
  return { provider, calls, ids };
}

const NEURONS = (1000 * AI_MODELS.transcribe.neuronsPerMillion.input + 400 * AI_MODELS.transcribe.neuronsPerMillion.output) / 1_000_000;

const rows = async (d: D1Database) =>
  (
    await d
      .prepare('SELECT exercise_id AS id, status, attempts, text, note, neurons, model FROM exercise_transcriptions ORDER BY queue')
      .all<Record<string, any>>()
  ).results;
const usage = (d: D1Database, user: string, day = '2027-01-15') =>
  d.prepare('SELECT messages, neurons FROM ai_usage WHERE user_id = ? AND day = ?').bind(user, day).first<{ messages: number; neurons: number }>();

test('fuera de la franja no hace nada', async () => {
  const d = await db();
  const { provider, calls } = testProvider();
  const result = await runTranscription({ db: d, provider, assets: fakeAssets({ lengua: ['l1'] }), now: at('2027-01-15T12:00:00Z'), limits: LIMITS });
  assert.equal(result.skipped, 'fuera de la franja');
  assert.equal(calls.length, 0);
  assert.deepEqual(await rows(d), []);
});

test('una pasada: prepara la primera asignatura en orden, transcribe unos pocos y apunta lo gastado', async () => {
  const d = await db();
  const { provider, calls } = testProvider();
  // Arte va antes en el archivo, pero Lengua va primero en el orden.
  const assets = fakeAssets({ arte: ['a1', 'a2'], lengua: ['l1', 'l2', 'l3', 'l4'] });
  const result = await runTranscription({ db: d, provider, assets, now: NIGHT, limits: LIMITS });
  assert.equal(result.prepared, 'lengua');
  assert.equal(result.hecho, 3);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].model, AI_MODELS.transcribe.id);
  assert.equal(calls[0].temperature, 0);
  const image = (calls[0].messages[1].content as { type: string; image_url?: { url: string } }[])[1].image_url!.url;
  assert.equal(image, 'data:image/webp;base64,' + Buffer.from(imageOf('l1')).toString('base64'));
  const after = await rows(d);
  assert.deepEqual(
    after.map(row => [row.id, row.status]),
    [
      ['l1', 'hecho'],
      ['l2', 'hecho'],
      ['l3', 'hecho'],
      ['l4', 'pendiente'],
    ],
  );
  assert.equal(after[0].text, EXERCISE);
  assert.equal(after[0].model, AI_MODELS.transcribe.id);
  assert.ok(Math.abs(after[0].neurons - NEURONS) < 1e-9, 'neuronas de los tokens que devuelve la IA');
  // Lo gastado: en la noche y en el total de la app (lo apartado de más se devuelve).
  const night = await usage(d, TRANSCRIBE_USAGE_ID);
  assert.equal(night!.messages, 3);
  assert.ok(Math.abs(night!.neurons - 3 * NEURONS) < 1e-9);
  assert.ok(Math.abs((await usage(d, '*'))!.neurons - 3 * NEURONS) < 1e-9);
  assert.equal((await usage(d, '*'))!.messages, 0, 'no cuenta como preguntas de alumnos');
});

test('retoma donde lo dejó, sin repetir, y sigue con la siguiente asignatura', async () => {
  const d = await db();
  const { provider, ids } = testProvider();
  const assets = fakeAssets({ arte: ['a1', 'a2'], lengua: ['l1', 'l2', 'l3', 'l4'] });
  await runTranscription({ db: d, provider, assets, now: NIGHT, limits: LIMITS });
  const second = await runTranscription({ db: d, provider, assets, now: at('2027-01-15T02:12:00Z'), limits: LIMITS });
  assert.equal(second.prepared, 'arte');
  assert.equal(second.hecho, 3);
  const third = await runTranscription({ db: d, provider, assets, now: at('2027-01-15T02:14:00Z'), limits: LIMITS });
  assert.equal(third.skipped, 'nada pendiente');
  assert.equal(third.prepared, undefined, 'ya estaban las dos');
  assert.deepEqual(ids, ['l1', 'l2', 'l3', 'l4', 'a1', 'a2'], 'cada uno una vez, en orden');
  assert.deepEqual(
    (await rows(d)).map(row => row.status),
    ['hecho', 'hecho', 'hecho', 'hecho', 'hecho', 'hecho'],
  );
});

test('errores: se reintentan una vez, la noche siguiente (no la misma), y no una tercera', async () => {
  const d = await db();
  const assets = fakeAssets({ lengua: ['l1', 'l2'] });
  const failing = testProvider({ '*': new Error('Workers AI: 500') });
  const first = await runTranscription({ db: d, provider: failing.provider, assets, now: NIGHT, limits: LIMITS });
  assert.equal(first.error, 2);
  let after = await rows(d);
  assert.deepEqual(
    after.map(row => [row.status, row.attempts, row.note]),
    [
      ['error', 1, 'Workers AI: 500'],
      ['error', 1, 'Workers AI: 500'],
    ],
  );
  assert.equal((await usage(d, TRANSCRIBE_USAGE_ID))!.neurons, 0, 'sin respuesta no se cuenta nada');
  // La misma noche no se reintenta.
  const same = await runTranscription({ db: d, provider: failing.provider, assets, now: at('2027-01-15T02:30:00Z'), limits: LIMITS });
  assert.equal(same.skipped, 'nada pendiente');
  // La noche siguiente, sí (y vuelve a fallar uno).
  const mixed = testProvider({ l1: new Error('otra vez') });
  const next = await runTranscription({ db: d, provider: mixed.provider, assets: fakeAssets({ lengua: ['l1', 'l2'] }), now: NEXT_NIGHT, limits: LIMITS });
  assert.equal(next.hecho + next.error, 2);
  after = await rows(d);
  assert.deepEqual(
    after.map(row => [row.id, row.status, row.attempts]),
    [
      ['l1', 'error', 2],
      ['l2', 'hecho', 2],
    ],
  );
  // Una tercera noche, ya no.
  const third = await runTranscription({ db: d, provider: mixed.provider, assets, now: at('2027-01-17T02:10:00Z'), limits: LIMITS });
  assert.equal(third.skipped, 'nada pendiente');
});

test('una imagen que no está: error, sin llamar a la IA', async () => {
  const d = await db();
  const { provider, calls } = testProvider();
  await runTranscription({ db: d, provider, assets: fakeAssets({ lengua: ['l1'] }, ['l1']), now: NIGHT, limits: LIMITS });
  assert.equal(calls.length, 0);
  assert.deepEqual(
    (await rows(d)).map(row => [row.status, row.note]),
    [['error', 'No se pudo leer la imagen del ejercicio.']],
  );
});

test('dudosos: ilegible, muy corta o cortada; se guarda el texto y el motivo', async () => {
  const d = await db();
  const { provider } = testProvider({ l1: EXERCISE + ' [ILEGIBLE]', l2: 'a) x' }, ['l3']);
  await runTranscription({ db: d, provider, assets: fakeAssets({ lengua: ['l1', 'l2', 'l3'] }), now: NIGHT, limits: LIMITS });
  assert.deepEqual(
    (await rows(d)).map(row => [row.status, row.note]),
    [
      ['dudoso', 'tiene partes ilegibles'],
      ['dudoso', 'muy corta'],
      ['dudoso', 'se cortó: es más larga de lo que cabe'],
    ],
  );
  assert.equal((await rows(d))[0].text, EXERCISE + ' [ILEGIBLE]');
});

test('tope de la noche: no empieza si no caben las neuronas de un ejercicio más', async () => {
  const d = await db();
  const { provider, calls } = testProvider();
  const assets = fakeAssets({ lengua: ['l1', 'l2', 'l3'] });
  // Ya se han gastado casi todas las de la noche: solo cabe uno.
  const cap = LIMITS.nightlyNeurons;
  await d
    .prepare('INSERT INTO ai_usage (user_id, day, messages, neurons) VALUES (?, ?, 50, ?)')
    .bind(TRANSCRIBE_USAGE_ID, '2027-01-15', cap - LIMITS.reserveNeurons - 1)
    .run();
  const result = await runTranscription({ db: d, provider, assets, now: NIGHT, limits: LIMITS });
  assert.equal(result.hecho, 1);
  assert.ok((await usage(d, TRANSCRIBE_USAGE_ID))!.neurons <= cap);
  const again = await runTranscription({ db: d, provider, assets, now: at('2027-01-15T02:12:00Z'), limits: { ...LIMITS, nightlyNeurons: cap - 30 } });
  assert.equal(again.skipped, 'sin neuronas');
  assert.equal(calls.length, 1);
});

test('siempre quedan 4.000 neuronas para los alumnos ese día', async () => {
  const d = await db();
  const { provider } = testProvider();
  const assets = fakeAssets({ lengua: ['l1', 'l2', 'l3'] });
  const appCap = LIMITS.globalDailyNeurons - LIMITS.keepForStudents;
  // Alumnos trasnochadores ya han gastado lo suyo antes de las 3.
  await d
    .prepare("INSERT INTO ai_usage (user_id, day, messages, neurons) VALUES ('*', '2027-01-15', 30, ?)")
    .bind(appCap - 100)
    .run();
  const result = await runTranscription({ db: d, provider, assets, now: NIGHT, limits: LIMITS });
  assert.equal(result.hecho, 1, 'solo cabe uno (60 apartadas de 100)');
  assert.ok((await usage(d, '*'))!.neurons <= appCap);
  assert.ok(LIMITS.globalDailyNeurons - (await usage(d, '*'))!.neurons >= LIMITS.keepForStudents);
  await d
    .prepare("UPDATE ai_usage SET neurons = ? WHERE user_id = '*'")
    .bind(appCap - 10)
    .run();
  assert.equal((await runTranscription({ db: d, provider, assets, now: at('2027-01-15T02:12:00Z'), limits: LIMITS })).skipped, 'sin neuronas');
});

test('el tope global cambiado desde /admin también cuenta de madrugada', async () => {
  const d = await db();
  const { provider } = testProvider();
  const assets = fakeAssets({ lengua: ['l1', 'l2', 'l3'] });
  // Con un tope de la app menor que lo que se guarda para los alumnos, no cabe ninguno.
  await saveLimits(d, { globalDailyNeurons: AI_LIMITS.transcribe.keepForStudents }, NIGHT);
  assert.equal((await runTranscription({ db: d, provider, assets, now: NIGHT })).skipped, 'sin neuronas');
});

test('una pasada que se cortó: sus ejercicios pasan a error y se reintentan la noche siguiente', async () => {
  const d = await db();
  const assets = fakeAssets({ lengua: ['l1'] });
  const hanging: AiProvider = { name: 'colgada', stream: () => [] as never, complete: () => new Promise(() => {}) };
  void runTranscription({ db: d, provider: hanging, assets, now: NIGHT, limits: LIMITS });
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal((await rows(d))[0].status, 'en_curso');
  const { provider } = testProvider();
  const later = await runTranscription({ db: d, provider, assets, now: at('2027-01-15T02:40:00Z'), limits: LIMITS });
  assert.equal(later.skipped, 'nada pendiente');
  assert.deepEqual(
    (await rows(d)).map(row => [row.status, row.note]),
    [['error', 'La pasada se cortó sin terminar.']],
  );
  assert.equal((await runTranscription({ db: d, provider, assets, now: NEXT_NIGHT, limits: LIMITS })).hecho, 1);
});

test('si la asignatura cambia (más ejercicios), entran solo los nuevos', async () => {
  const d = await db();
  const { provider } = testProvider();
  await runTranscription({ db: d, provider, assets: fakeAssets({ lengua: ['l1', 'l2'] }), now: NIGHT, limits: LIMITS });
  const result = await runTranscription({
    db: d,
    provider,
    assets: fakeAssets({ lengua: ['l1', 'l2', 'l3'] }),
    now: at('2027-01-15T02:12:00Z'),
    limits: LIMITS,
  });
  assert.equal(result.prepared, 'lengua');
  assert.equal(result.hecho, 1);
  assert.deepEqual(
    (await rows(d)).map(row => [row.id, row.attempts]),
    [
      ['l1', 1],
      ['l2', 1],
      ['l3', 1],
    ],
  );
});

test('con el proveedor falso y los archivos de verdad: Lengua primero, con sus imágenes', async () => {
  const d = await db();
  const disk: AssetFetcher = async path => {
    try {
      return new Response(await readFile(new URL('.' + path, WEB)));
    } catch {
      return new Response('No encontrado', { status: 404 });
    }
  };
  const result = await runTranscription({ db: d, provider: fakeProvider(), assets: disk, now: NIGHT });
  assert.equal(result.prepared, 'lengua');
  assert.equal(result.hecho, AI_LIMITS.transcribe.perRun);
  const progress = await transcriptionProgress(d);
  assert.equal(progress.asignaturas[0].asignatura, 'lengua');
  assert.equal(progress.asignaturas[0].hechos, AI_LIMITS.transcribe.perRun);
  assert.ok(progress.asignaturas[0].pendientes > 250);
  assert.equal(progress.asignaturas_preparadas, 1);
  assert.ok(progress.estimacion && progress.estimacion.neuronas_por_ejercicio > 0);
  // El proveedor falso gasta poco: manda el número de pasadas (60 × perRun).
  assert.equal(progress.estimacion.ejercicios_por_noche, 60 * AI_LIMITS.transcribe.perRun);
  assert.equal(progress.estimacion.noches_que_faltan, Math.ceil(progress.asignaturas[0].pendientes / (60 * AI_LIMITS.transcribe.perRun)));
});

// ---------- Ver y descargar ----------

test('progreso y descarga: por asignatura y en orden', async () => {
  const d = await db();
  const { provider } = testProvider({ l2: EXERCISE + ' [ILEGIBLE]', l3: new Error('fallo') });
  await runTranscription({ db: d, provider, assets: fakeAssets({ lengua: ['l1', 'l2', 'l3', 'l4'] }), now: NIGHT, limits: LIMITS });
  const progress = await transcriptionProgress(d);
  const lengua = progress.asignaturas.find(row => row.asignatura === 'lengua')!;
  assert.deepEqual([lengua.ejercicios, lengua.hechos, lengua.dudosos, lengua.errores, lengua.pendientes, lengua.preparada], [4, 1, 1, 1, 1, true]);
  assert.equal(progress.asignaturas.length, 8);
  assert.equal(progress.asignaturas.find(row => row.asignatura === 'dibujo')!.preparada, false);
  assert.equal(progress.noches[0].noche, '2027-01-15');
  assert.equal(progress.noches[0].ejercicios, 3);
  const data = JSON.parse(await transcriptionExport(d, NIGHT));
  assert.deepEqual(Object.keys(data.asignaturas), [...TRANSCRIBE_SUBJECTS]);
  assert.deepEqual(
    data.asignaturas.lengua.map((row: { id: string; estado: string }) => [row.id, row.estado]),
    [
      ['l1', 'hecho'],
      ['l2', 'dudoso'],
      ['l3', 'error'],
      ['l4', 'pendiente'],
    ],
  );
  assert.equal(data.asignaturas.lengua[0].texto, EXERCISE);
  assert.equal(data.asignaturas.lengua[1].nota, 'tiene partes ilegibles');
  assert.deepEqual(Object.keys(JSON.parse(await transcriptionExport(d, NIGHT, 'lengua')).asignaturas), ['lengua']);
});

test('/api/transcripciones: solo con la clave (cabecera o ?key=)', async () => {
  const d = await db();
  const url = 'https://norte.test/api/transcripciones';
  assert.equal((await handleTranscriptions(new Request(url), d, undefined, NIGHT)).status, 503, 'sin el secreto, nada');
  assert.equal((await handleTranscriptions(new Request(url), d, 'secreto', NIGHT)).status, 401);
  assert.equal((await handleTranscriptions(new Request(url + '?key=otro'), d, 'secreto', NIGHT)).status, 401);
  assert.equal((await handleTranscriptions(new Request(url, { method: 'POST' }), d, 'secreto', NIGHT)).status, 405);
  const byHeader = await handleTranscriptions(new Request(url, { headers: { Authorization: 'Bearer secreto' } }), d, 'secreto', NIGHT);
  assert.equal(byHeader.status, 200);
  assert.equal(byHeader.headers.get('Cache-Control'), 'no-store');
  assert.equal(((await byHeader.json()) as { asignaturas: unknown[] }).asignaturas.length, 8);
  const download = await handleTranscriptions(new Request(url + '?key=secreto&descargar'), d, 'secreto', NIGHT);
  assert.equal(download.status, 200);
  assert.match(download.headers.get('Content-Disposition')!, /attachment; filename="transcripciones-2027-01-15\.json"/);
  assert.ok(JSON.parse(await download.text()).asignaturas);
  assert.equal((await handleTranscriptions(new Request(url + '?key=secreto&descargar&asignatura=fisica'), d, 'secreto', NIGHT)).status, 400);
  assert.equal(await sameSecret('', ''), false);
});
