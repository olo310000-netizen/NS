import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { MIGRATIONS, migrate } from '../migrations.ts';
import { schemaSql, testDb } from '../test-d1.ts';
import { GEMINI, type GeminiModelKey } from './config.ts';
import type { AssetFetcher } from './exercise.ts';
import type { GeminiFetch } from './gemini.ts';
import {
  ALL_TRANSCRIBE_SUBJECTS,
  PDF_SUBJECTS,
  TRANSCRIBE_CRON,
  TRANSCRIBE_SUBJECTS,
  classifyTranscription,
  cleanTranscription,
  compareTranscriptions,
  exerciseLabel,
  imageParts,
  judgeReview,
  mark,
  parseBatch,
  pdfCandidates,
  pdfParts,
  similarity,
  transcribeCandidates,
  transcribeInstructions,
} from './transcribe.ts';
import {
  handleTranscriptions,
  hoursFor,
  prepareNextSubject,
  runTranscription,
  sameSecret,
  toBase64,
  transcriptionExport,
  transcriptionProgress,
  type TranscribeConfig,
} from './transcribe-store.ts';

const WEB = new URL('../../../web/', import.meta.url);
const at = (iso: string) => new Date(iso);
const NOW = at('2027-01-15T12:00:00Z'); // 04:00 en California: el día de Google es el 15
const EXERCISE = 'Ejercicio 3 (2 puntos)\na) Define fotosíntesis. (1 punto)\nb) Explica la fase luminosa. (1 punto)';
const OTHER = 'Ejercicio 5 (3 puntos)\nResuelve el sistema de ecuaciones lineales que aparece en la tabla adjunta y discute sus soluciones.';

// ---------- Qué ----------

test('el cron de la transcripción está en wrangler.json (cada minuto) y el de madrugada ya no', () => {
  const wrangler = JSON.parse(readFileSync(new URL('../../../wrangler.json', import.meta.url), 'utf8'));
  assert.equal(TRANSCRIBE_CRON, '* * * * *');
  assert.ok(wrangler.triggers.crons.includes(TRANSCRIBE_CRON));
  assert.ok(wrangler.triggers.crons.includes('*/30 * * * *'), 'el de calendarios y notificaciones sigue');
  assert.ok(!wrangler.triggers.crons.includes('*/2 1-3 * * *'), 'la transcripción nocturna con Workers AI está apagada');
});

test('candidatos de imagen: sin enunciado en texto y con imagen que lee el modelo, en orden', () => {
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

test('candidatos de PDF: todos los ejercicios de exámenes con PDF propio, con su nombre (sin repetir dentro de un examen)', () => {
  const exercise = (id: string, examId: string, number: string, extra: object = {}) => ({ id, examId, number, topics: [], images: [], ...extra }) as never;
  const items = pdfCandidates({
    exams: [
      { id: 'x1', pdf: '/pau/x1.pdf#page=2' },
      { id: 'x2', pdf: 'https://otra.web/x2.pdf' },
      { id: 'x3', pdf: '/pau/x3.png' },
    ] as never,
    exercises: [
      exercise('e1', 'x1', 'Ejercicio 1', {
        block: 'A',
        topics: ['Matrices'],
        page: 1,
        images: ['/exercises/e1.png', '/pau/lamina.pdf'],
        statement: { text: 'Automático' },
      }),
      exercise('e2', 'x2', 'Ejercicio 1'),
      exercise('e3', 'x3', 'Ejercicio 1'),
      exercise('e4', 'x1', 'Cuestión 1a'),
      exercise('e5', 'x1', 'Cuestión 1a'),
    ],
  });
  assert.deepEqual(items, [
    { id: 'e1', images: ['/exercises/e1.png'], exam: 'x1', pdf: '/pau/x1.pdf', label: 'Ejercicio 1 (bloque A) · página 1 del PDF · tema: Matrices' },
    { id: 'e4', images: [], exam: 'x1', pdf: '/pau/x1.pdf', label: 'Cuestión 1a' },
    { id: 'e5', images: [], exam: 'x1', pdf: '/pau/x1.pdf', label: 'Cuestión 1a (el 2.º que se llama así en el examen)' },
  ]);
  assert.equal(exerciseLabel({ number: 'A1 · Ejercicio 2', block: 'A', topics: [] }), 'A1 · Ejercicio 2', 'el bloque no se repite');
});

test('con los datos de verdad: unos 1.900 ejercicios de imagen y unos 1.500 de PDF, con todos los PDF en web/', () => {
  const read = (subject: string) => JSON.parse(readFileSync(new URL(`pau-data/${subject}.json`, WEB), 'utf8'));
  const images = Object.fromEntries(TRANSCRIBE_SUBJECTS.map(subject => [subject, transcribeCandidates(read(subject)).length]));
  const total = Object.values(images).reduce((a, b) => a + b, 0);
  assert.ok(total > 1800 && total < 2300, `imágenes ${total}: ${JSON.stringify(images)}`);
  for (const subject of TRANSCRIBE_SUBJECTS) assert.ok(images[subject] > 50, subject);
  let pdfTotal = 0;
  for (const subject of PDF_SUBJECTS) {
    const items = pdfCandidates(read(subject));
    assert.ok(items.length > 50, subject);
    pdfTotal += items.length;
    const byExam = new Map<string, string[]>();
    for (const item of items) byExam.set(item.exam!, [...(byExam.get(item.exam!) ?? []), item.label!]);
    for (const [exam, labels] of byExam) {
      assert.equal(new Set(labels).size, labels.length, `nombres repetidos en ${exam}`);
      assert.ok(labels.length <= 30, `${exam}: ${labels.length} ejercicios`);
    }
    for (const pdf of new Set(items.map(item => item.pdf!))) assert.ok(existsSync(new URL('.' + pdf, WEB)), pdf);
  }
  assert.ok(pdfTotal > 1300 && pdfTotal < 1800, `PDF ${pdfTotal}`);
  assert.deepEqual(ALL_TRANSCRIBE_SUBJECTS, [...TRANSCRIBE_SUBJECTS, ...PDF_SUBJECTS]);
});

// ---------- Qué se manda ----------

const png = (data: string) => ({ mimeType: 'image/png', data });

test('instrucciones: las mismas reglas de siempre, y la lámina en Dibujo', () => {
  const rules = transcribeInstructions('quimica');
  for (const piece of ['tal cual', '$...$', 'Markdown', '[FIGURA:', '[ILEGIBLE]', 'INSTRUCCIONES:', 'No resuelvas', 'Química'])
    assert.ok(rules.includes(piece), piece);
  assert.ok(!rules.includes('Dibujo Técnico'));
  assert.ok(transcribeInstructions('dibujo').includes('láminas de Dibujo Técnico'));
});

test('imágenes: uno solo va sin marcas; varios, cada uno con su marca delante de sus imágenes', () => {
  const one = imageParts('biologia', [[png('A'), png('B')]]);
  assert.match((one[0] as { text: string }).text, /son 2 imágenes, en orden/);
  assert.ok(!(one[0] as { text: string }).text.includes('@@@'));
  assert.deepEqual(one.slice(1), [{ inlineData: png('A') }, { inlineData: png('B') }]);
  const many = imageParts('biologia', [[png('A')], [png('B'), png('C')]]);
  assert.match((many[0] as { text: string }).text, /Son 2 ejercicios.*@@@ E1 @@@/s);
  assert.deepEqual(many.slice(1), [
    { text: '@@@ E1 @@@ (1 imagen):' },
    { inlineData: png('A') },
    { text: '@@@ E2 @@@ (2 imágenes, en orden):' },
    { inlineData: png('B') },
    { inlineData: png('C') },
  ]);
});

test('PDF: el examen entero y la lista de ejercicios que se piden, con [NO ESTÁ] para los que falten', () => {
  const parts = pdfParts('fisica', ['Ejercicio 1', 'Ejercicio 2 (bloque B)'], { mimeType: 'application/pdf', data: 'PDF' });
  const text = (parts[0] as { text: string }).text;
  assert.ok(text.includes('@@@ E1 @@@: Ejercicio 1\n@@@ E2 @@@: Ejercicio 2 (bloque B)'));
  assert.ok(text.includes('[NO ESTÁ]'));
  assert.ok(text.includes('Son 2 ejercicios'));
  assert.deepEqual(parts[1], { inlineData: { mimeType: 'application/pdf', data: 'PDF' } });
});

test('leer una respuesta con marcas: en orden, aunque vengan decoradas, desordenadas o falte alguna', () => {
  const text = `${mark(0)}\n${EXERCISE}\n\n**${mark(2)}**\n${OTHER}\n### ${mark(1)}\n\n${mark(0)}\nrepetido\n${mark(7)}\nfuera`;
  assert.deepEqual(parseBatch(text, 3), [EXERCISE, null, OTHER]);
  assert.deepEqual(parseBatch('sin marcas', 2), [null, null]);
  assert.deepEqual(parseBatch(`${mark(0)}:\n\`\`\`\n${EXERCISE}\n\`\`\``, 1), [EXERCISE]);
});

// ---------- Cómo queda ----------

test('clasificar: hecho, o dudoso con el motivo', () => {
  assert.deepEqual(classifyTranscription(EXERCISE, false), { status: 'hecho' });
  assert.deepEqual(classifyTranscription('INSTRUCCIONES: Elige una opción.\n\n' + EXERCISE, false), { status: 'hecho' });
  assert.equal(classifyTranscription(EXERCISE + ' [ILEGIBLE] ', false).note, 'tiene partes ilegibles');
  assert.equal(classifyTranscription('[NO ESTÁ]', false).note, 'no está en el PDF');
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

test('parecido: sin contar figuras, comandos de LaTeX, acentos, mayúsculas ni instrucciones', () => {
  assert.equal(similarity(EXERCISE, EXERCISE), 1);
  assert.equal(similarity('Calcula $\\frac{x}{2}$ [FIGURA: un triángulo]', 'calcula $x/2$ [FIGURA: triángulo rectángulo de lados 3 y 4]'), 1);
  assert.equal(similarity('Explica la fotosíntesis', 'EXPLICA LA FOTOSINTESIS'), 1);
  assert.equal(similarity('INSTRUCCIONES: 90 minutos.\n\n' + EXERCISE, EXERCISE), 1);
  assert.ok(similarity(EXERCISE, EXERCISE.replace('luminosa', 'oscura')) > 0.9);
  assert.ok(similarity(EXERCISE, OTHER) < 0.5);
});

test('parecido: las instrucciones pegadas al ejercicio y una figura que se cortó a medias no lo bajan', () => {
  const instructions = 'INSTRUCCIONES: a) Duración: 1 hora y 30 minutos.\nb) Este examen consta de tres bloques.';
  // Uno separa las instrucciones con una línea en blanco y el otro no: antes salía 0.
  assert.ok(similarity(instructions + '\n\n' + EXERCISE, instructions + '\n' + EXERCISE) > 0.95);
  // Una deja la descripción de la figura sin cerrar (se cortó) y la otra la cierra.
  const figure = EXERCISE + '\n\n[FIGURA: Mapa de España con las regiones biogeográficas y sus subprovincias';
  assert.ok(similarity(figure, EXERCISE + '\n\n[FIGURA: Mapa de España, con la leyenda a la izquierda y una escala.]') > 0.95);
  // Lo que de verdad falta sí lo baja.
  assert.ok(similarity(EXERCISE, EXERCISE.slice(0, 30)) < 0.8);
});

test('comparar las dos transcripciones', () => {
  const first = { text: EXERCISE, status: 'hecho', note: null };
  assert.deepEqual(compareTranscriptions(first, EXERCISE, 0.8), { status: 'hecho', note: null, agreement: 1 });
  const apart = compareTranscriptions(first, OTHER, 0.8);
  assert.equal(apart.status, 'dudoso');
  assert.match(apart.note!, /^las dos transcripciones no coinciden \(\d+ %\)$/);
  assert.deepEqual(compareTranscriptions({ ...first, status: 'dudoso', note: 'tiene partes ilegibles' }, EXERCISE, 0.8), {
    status: 'dudoso',
    note: 'tiene partes ilegibles',
    agreement: 1,
  });
  assert.equal(compareTranscriptions(first, EXERCISE + ' [ILEGIBLE]', 0.8).note, 'en la segunda: tiene partes ilegibles');
  assert.deepEqual(compareTranscriptions({ text: null, status: 'error', note: 'fallo' }, EXERCISE, 0.8), {
    status: 'dudoso',
    note: 'solo hay una transcripción',
    agreement: null,
  });
});

test('comparar: una muy corta que las dos copian igual está bien (en Arte, «2. Francisco de Goya.»)', () => {
  const short = '2. Francisco de Goya.';
  assert.deepEqual(compareTranscriptions({ text: short, status: 'dudoso', note: 'muy corta' }, short, 0.8), { status: 'hecho', note: null, agreement: 1 });
  assert.equal(compareTranscriptions({ text: short, status: 'dudoso', note: 'muy corta' }, '3. La escultura neoclásica. Canova.', 0.8).status, 'dudoso');
});

test('revisión: la de Gemma o Flash-Lite vale si coincide con alguna de las anteriores; la del último modelo, siempre que esté bien', () => {
  const options = { agreement: 0.8, minChars: 40 };
  // Coincide con la segunda aunque la primera esté mal.
  assert.deepEqual(judgeReview(EXERCISE, false, ['[NO ESTÁ]', EXERCISE], options), { status: 'hecho', note: null, agreement: 1 });
  // No hay con qué comparar: hace falta otra.
  assert.deepEqual(judgeReview(EXERCISE, false, [], options), { status: 'dudoso', note: 'solo hay una transcripción', agreement: null });
  const apart = judgeReview(EXERCISE, false, [OTHER], options);
  assert.equal(apart.status, 'dudoso');
  assert.match(apart.note!, /^no coincide con las anteriores \(\d+ %\)$/);
  // Si la nueva es dudosa, no vale aunque coincida.
  assert.equal(judgeReview(EXERCISE + ' [ILEGIBLE]', false, [EXERCISE], options).note, 'tiene partes ilegibles');
  assert.equal(judgeReview(EXERCISE, true, [EXERCISE], options).note, 'se cortó: es más larga de lo que cabe');
  // Muy corta, pero igual que otra: vale.
  assert.equal(judgeReview('2. Francisco de Goya.', false, ['2. Francisco de Goya.'], options).status, 'hecho');
  // El último modelo (3.8 Flash) no necesita que coincida.
  assert.deepEqual(judgeReview(EXERCISE, false, [OTHER], { ...options, trusted: true }).status, 'hecho');
  assert.equal(judgeReview('2. Goya.', false, [], { ...options, trusted: true }).note, 'muy corta');
});

test('base64: igual que el de Node', () => {
  for (let n = 0; n < 40; n++) {
    const bytes = new Uint8Array(n).map((_, i) => (i * 97 + n * 13) & 255);
    assert.equal(toBase64(bytes), Buffer.from(bytes).toString('base64'), `${n} bytes`);
  }
  const random = new Uint8Array(100_000).map((_, i) => (Math.imul(i, 2654435761) >>> 23) & 255);
  assert.equal(toBase64(random), Buffer.from(random).toString('base64'));
});

// ---------- La API de prueba ----------

type Fixture = {
  /** Asignaturas de imagen: id de cada ejercicio. */
  images?: Record<string, string[]>;
  /** Asignaturas de PDF: examen → ids (cada uno con una imagen, salvo los que acaban en «-sin»). */
  pdf?: Record<string, Record<string, string[]>>;
  /** Archivos que no se pueden leer. */
  missing?: string[];
  /** Tamaño de cada imagen (bytes) para probar el tope de la pasada. */
  size?: number;
  /** Temas de cada ejercicio (por defecto, ninguno). */
  topics?: Record<string, string[]>;
};

const ALL_MODELS: Record<GeminiModelKey, string> = {
  gemma26: 'gemma-4-26b-a4b-it',
  gemma31: 'gemma-4-31b-it',
  lite31: 'gemini-3.1-flash-lite',
  lite35: 'gemini-3.5-flash-lite',
  flash38: 'gemini-3.8-flash',
};

const fileBytes = (content: string, size = 0) => {
  const text = new TextEncoder().encode(content + '|');
  const bytes = new Uint8Array(Math.max(size, text.length));
  bytes.set(text);
  return bytes;
};
/** Lo que hay dentro de un archivo de prueba (va antes de la «|»). */
const fileContent = (data: string) => Buffer.from(data, 'base64').toString('latin1').split('|')[0];

/** web/ de mentira: index.json, un archivo por asignatura, las imágenes y los PDF. */
function fakeAssets(fixture: Fixture): AssetFetcher {
  const subjectFiles = new Map<string, object>();
  for (const [subject, ids] of Object.entries(fixture.images ?? {})) {
    const exercises: object[] = ids.map(id => ({ id, examId: `${subject}-x`, number: id, topics: fixture.topics?.[id] ?? [], images: [`/pau-practice/${id}.webp`] }));
    exercises.push({
      id: `${subject}-con-texto`,
      examId: `${subject}-x`,
      number: 'x',
      topics: [],
      images: ['/pau-practice/x.webp'],
      statement: { text: 'Ya está', origin: 'manual' },
    });
    subjectFiles.set(subject, { subject, exams: [], exercises });
  }
  for (const [subject, exams] of Object.entries(fixture.pdf ?? {})) {
    subjectFiles.set(subject, {
      subject,
      exams: Object.keys(exams).map(exam => ({ id: exam, pdf: `/pau/${exam}.pdf` })),
      exercises: Object.entries(exams).flatMap(([exam, ids]) =>
        ids.map(id => ({ id, examId: exam, number: id, topics: fixture.topics?.[id] ?? [], images: id.endsWith('-sin') ? [] : [`/exercises/${id}.png`] })),
      ),
    });
  }
  return async path => {
    if (fixture.missing?.includes(path)) return new Response('No encontrado', { status: 404 });
    if (path === '/pau-data/index.json') {
      return Response.json({
        version: 1,
        subjects: [...subjectFiles].map(([subject, data]) => ({ subject, exercises: (data as { exercises: unknown[] }).exercises.length })),
      });
    }
    const subject = /^\/pau-data\/(.+)\.json$/.exec(path)?.[1];
    if (subject && subjectFiles.has(subject)) return Response.json(subjectFiles.get(subject));
    const image = /^\/(?:pau-practice|exercises)\/(.+)\.(?:webp|png)$/.exec(path)?.[1];
    if (image) return new Response(fileBytes('IMG:' + image, fixture.size));
    const pdf = /^\/pau\/(.+)\.pdf$/.exec(path)?.[1];
    if (pdf) return new Response(fileBytes('PDF:' + pdf, fixture.size));
    return new Response('No encontrado', { status: 404 });
  };
}

type Call = { model: string; key: string; ids: string[]; pdf: string | null; labels: string[]; body: Record<string, any> };
type Reply = string | { status: number; json?: object } | { cut: true; text: string };

/**
 * API de Gemini de prueba. answer(model, id) dice qué transcribe cada modelo de cada ejercicio
 * (por defecto, EXERCISE); error(model) hace fallar todas las peticiones de un modelo.
 */
function fakeGemini(
  options: {
    models?: string[];
    answer?: (model: string, id: string) => string;
    error?: (model: string) => Reply | undefined;
    list?: Reply;
    /** Respuesta a cada ejercicio al clasificar por tipo (por defecto «1»), con su enunciado. */
    types?: (statement: string) => string;
  } = {},
) {
  const calls: Call[] = [];
  let lists = 0;
  const fetch: GeminiFetch = async (url, init) => {
    const key = (init.headers as Record<string, string>)['x-goog-api-key'];
    const path = new URL(url).pathname;
    if (path === '/v1beta/models') {
      lists++;
      if (options.list && typeof options.list === 'object' && 'status' in options.list)
        return Response.json(options.list.json ?? {}, { status: options.list.status });
      const names = options.models ?? Object.values(ALL_MODELS);
      return Response.json({ models: names.map(name => ({ name: 'models/' + name, supportedGenerationMethods: ['generateContent', 'countTokens'] })) });
    }
    const model = decodeURIComponent(/^\/v1beta\/models\/(.+):generateContent$/.exec(path)![1]);
    const body = JSON.parse(init.body as string);
    const parts = body.contents[0].parts as ({ text: string } | { inlineData: { mimeType: string; data: string } })[];
    const files = parts.filter(part => 'inlineData' in part).map(part => fileContent((part as { inlineData: { data: string } }).inlineData.data));
    const prompt = (parts[0] as { text: string }).text;
    if (prompt.startsWith('Clasificas ejercicios')) {
      const statements = [...prompt.matchAll(/^@@@ E\d+ @@@\nTipos posibles:\n[\s\S]*?\nEnunciado:\n([\s\S]*?)(?=\n\n@@@ E\d+ @@@\n|$)/gm)].map(match => match[1]);
      calls.push({ model, key, ids: statements, pdf: null, labels: [], body });
      const failure = options.error?.(model);
      if (failure && typeof failure === 'object' && 'status' in failure) return Response.json(failure.json ?? { error: { message: 'fallo' } }, { status: failure.status });
      const out = statements.map((statement, i) => `${mark(i)}\n${options.types?.(statement) ?? '1'}`).join('\n');
      return Response.json({ candidates: [{ content: { parts: [{ text: out }] }, finishReason: 'STOP' }], usageMetadata: { totalTokenCount: 300 * statements.length } });
    }
    const pdf = files.find(file => file.startsWith('PDF:'))?.slice(4) ?? null;
    const labels = pdf ? [...(parts[0] as { text: string }).text.matchAll(/^@@@ E\d+ @@@: (.+)$/gm)].map(match => match[1]) : [];
    const ids = pdf ? labels : [...new Set(files.map(file => file.slice(4)))];
    calls.push({ model, key, ids, pdf, labels, body });
    const failure = options.error?.(model);
    if (failure && typeof failure === 'object' && 'status' in failure)
      return Response.json(failure.json ?? { error: { message: 'fallo' } }, { status: failure.status });
    const marked = pdf !== null || ids.length > 1;
    const text = (id: string) => options.answer?.(model, id) ?? EXERCISE;
    const out = marked ? ids.map((id, i) => `${mark(i)}\n${text(id)}`).join('\n\n') : text(ids[0]);
    const cut = failure && typeof failure === 'object' && 'cut' in failure;
    return Response.json({
      candidates: [{ content: { parts: [{ text: cut ? failure.text : out }] }, finishReason: cut ? 'MAX_TOKENS' : 'STOP' }],
      usageMetadata: { totalTokenCount: 1000 * ids.length },
    });
  };
  return { fetch, calls, lists: () => lists };
}

const tooMany = (quotaId: string, retry?: string) => ({
  status: 429,
  json: {
    error: {
      code: 429,
      status: 'RESOURCE_EXHAUSTED',
      message: 'Quota exceeded',
      details: [
        { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId }] },
        ...(retry ? [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: retry }] : []),
      ],
    },
  },
});

/** Configuración pequeña para los tests: pocos por pasada, y Gemma y Flash-Lite con lotes de 2 y 3. */
const CFG: TranscribeConfig = {
  ...GEMINI,
  models: {
    gemma26: { ...GEMINI.models.gemma26, perRun: 2 },
    gemma31: { ...GEMINI.models.gemma31, perRun: 2 },
    lite31: { ...GEMINI.models.lite31, batch: 3, perRun: 1 },
    lite35: { ...GEMINI.models.lite35, batch: 3, perRun: 1 },
    flash38: { ...GEMINI.models.flash38, batch: 3, perRun: 1 },
  },
};

async function db() {
  const d = testDb();
  await migrate(d, schemaSql());
  return d;
}

const rows = async (d: D1Database) =>
  (
    await d
      .prepare(
        `SELECT exercise_id AS id, subject, stage, status, attempts, text, model, text2, model2, agreement, text3, model3, agreement3, tried,
           review, review_model, note, lease, tokens FROM exercise_transcriptions ORDER BY queue`,
      )
      .all<Record<string, any>>()
  ).results;
const byId = async (d: D1Database) => new Map((await rows(d)).map(row => [row.id, row]));
async function quota(d: D1Database, model: string, period: string) {
  const row = await d
    .prepare('SELECT requests, tokens FROM gemini_quota WHERE model = ? AND period = ?')
    .bind(model, period)
    .first<{ requests: number; tokens: number }>();
  return row && { requests: row.requests, tokens: row.tokens };
}
const minutes = (n: number) => new Date(NOW.getTime() + n * 60_000);

function run(d: D1Database, assets: AssetFetcher, gemini: ReturnType<typeof fakeGemini>, now = NOW, config: TranscribeConfig = CFG) {
  return runTranscription({ db: d, assets, now, apiKey: 'clave-de-prueba', fetch: gemini.fetch, config });
}

// ---------- La pasada del cron ----------

test('sin la clave no hace nada; con una clave que no vale, tampoco (y lo apunta)', async () => {
  const d = await db();
  const gemini = fakeGemini({
    list: { status: 400, json: { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.' } } },
  });
  const assets = fakeAssets({ images: { lengua: ['l1'] } });
  assert.equal((await runTranscription({ db: d, assets, now: NOW, apiKey: ' ', fetch: gemini.fetch, config: CFG })).skipped, 'sin clave');
  assert.equal(gemini.lists(), 0);
  assert.equal((await run(d, assets, gemini)).skipped, 'clave no válida');
  assert.deepEqual(await rows(d), [], 'no prepara nada');
  const progress = await transcriptionProgress(d, NOW, CFG);
  assert.match(progress.modelos[0].ultimo_error!, /no vale/);
  assert.equal(progress.modelos[0].estado, 'sin comprobar');
});

test('primera pasada: mira los modelos, prepara Lengua (la primera) y Gemma transcribe desde la imagen', async () => {
  const d = await db();
  const gemini = fakeGemini();
  // Arte va antes en el archivo, pero Lengua va primero en el orden.
  const assets = fakeAssets({ images: { arte: ['a1', 'a2'], lengua: ['l1', 'l2', 'l3', 'l4', 'l5'] } });
  const result = await run(d, assets, gemini);
  assert.equal(result.prepared, 'lengua');
  assert.equal(gemini.lists(), 1);
  assert.deepEqual(result.porModelo, { gemma26: 2, gemma31: 2 });
  assert.equal(result.hecho, 4);
  assert.deepEqual(
    gemini.calls.map(call => [call.model, call.ids.join()]),
    [
      ['gemma-4-26b-a4b-it', 'l1'],
      ['gemma-4-26b-a4b-it', 'l2'],
      ['gemma-4-31b-it', 'l3'],
      ['gemma-4-31b-it', 'l4'],
    ],
  );
  assert.equal(gemini.calls[0].key, 'clave-de-prueba');
  assert.ok(!JSON.stringify(gemini.calls[0].body).includes('clave-de-prueba'), 'la clave va solo en la cabecera');
  const config = gemini.calls[0].body.generationConfig;
  assert.equal(config.temperature, 0);
  assert.equal(config.thinkingConfig, undefined, 'Gemma no lleva razonamiento');
  const image = gemini.calls[0].body.contents[0].parts[1].inlineData;
  assert.deepEqual(image, { mimeType: 'image/webp', data: Buffer.from(fileBytes('IMG:l1')).toString('base64') });
  const after = await byId(d);
  assert.deepEqual(
    [after.get('l1')!.stage, after.get('l1')!.status, after.get('l1')!.text, after.get('l1')!.model],
    ['segunda', 'hecho', EXERCISE, 'gemma-4-26b-a4b-it'],
  );
  assert.equal(after.get('l1')!.attempts, 0);
  assert.equal(after.get('l1')!.lease, null);
  assert.equal(after.get('l1')!.tokens, 1000);
  assert.deepEqual([after.get('l5')!.stage, after.get('l5')!.status], ['primera', 'pendiente']);
  assert.ok(!after.has('lengua-con-texto'), 'los que ya tienen texto no entran');
  // Cupos: en el minuto y en el día de Google, con los tokens de verdad (no lo calculado).
  assert.deepEqual(await quota(d, 'gemma26', 'm:2027-01-15T12:00'), { requests: 2, tokens: 2000 });
  assert.deepEqual(await quota(d, 'gemma26', 'd:2027-01-15'), { requests: 2, tokens: 2000 });
  // En la siguiente pasada no vuelve a mirar la lista de modelos (cada 12 horas).
  await run(d, assets, gemini, minutes(1));
  assert.equal(gemini.lists(), 1);
});

test('segunda: Flash-Lite vuelve a transcribir varios en una petición; si coinciden, hecho; si no, a la revisión', async () => {
  const d = await db();
  const gemini = fakeGemini({ answer: (model, id) => (model.includes('flash-lite') && id === 'l2' ? OTHER : EXERCISE) });
  const assets = fakeAssets({ images: { lengua: ['l1', 'l2', 'l3', 'l4'] } });
  await run(d, assets, gemini);
  const second = await run(d, assets, gemini, minutes(1));
  assert.deepEqual(second.porModelo, { lite31: 1, lite35: 1 });
  const lite = gemini.calls.filter(call => call.model.includes('flash-lite'));
  assert.deepEqual(
    lite.map(call => [call.model, call.ids.join()]),
    [
      ['gemini-3.1-flash-lite', 'l1,l2,l3'],
      ['gemini-3.5-flash-lite', 'l4'],
    ],
  );
  assert.deepEqual(lite[0].body.generationConfig.thinkingConfig, { thinkingLevel: 'low' });
  assert.match(lite[0].body.contents[0].parts[0].text, /Son 3 ejercicios/);
  const after = await byId(d);
  assert.deepEqual(
    [after.get('l1')!.stage, after.get('l1')!.status, after.get('l1')!.text2, after.get('l1')!.model2, after.get('l1')!.agreement],
    ['fin', 'hecho', EXERCISE, 'gemini-3.1-flash-lite', 1],
  );
  assert.equal(after.get('l1')!.text, EXERCISE, 'se guardan las dos');
  assert.equal(after.get('l2')!.stage, 'revision');
  assert.equal(after.get('l2')!.status, 'dudoso');
  assert.match(after.get('l2')!.note, /no coinciden/);
  assert.equal(after.get('l4')!.stage, 'fin');
});

test('de principio a fin: el dudoso lo resuelve otro modelo que lo vuelve a transcribir; 3.8 Flash solo hace Dibujo', async () => {
  const d = await db();
  const gemini = fakeGemini({
    answer: (model, id) => {
      if (model === 'gemini-3.8-flash') return 'Revisada: ' + EXERCISE;
      return id === 'l1' && model.startsWith('gemma') ? EXERCISE + ' [ILEGIBLE]' : EXERCISE;
    },
  });
  const assets = fakeAssets({ images: { lengua: ['l1', 'l2'], dibujo: ['d1'] } });
  for (let i = 0; i < 5; i++) await run(d, assets, gemini, minutes(i));
  const after = await byId(d);
  const l1 = after.get('l1')!;
  assert.deepEqual([l1.stage, l1.status, l1.review], ['fin', 'hecho', null]);
  assert.equal(l1.text3, EXERCISE, 'la tercera, de otro modelo, coincide con la segunda');
  assert.ok(![l1.model, l1.model2].includes(l1.model3), 'la hace un modelo que no lo había transcrito');
  assert.equal(after.get('l2')!.text3, null, 'lo que está bien no se revisa');
  assert.deepEqual([after.get('d1')!.stage, after.get('d1')!.review_model], ['fin', 'gemini-3.8-flash'], 'Dibujo se revisa aunque coincidan');
  const flash = gemini.calls.filter(call => call.model === 'gemini-3.8-flash');
  assert.deepEqual(
    flash.map(call => call.ids.join()),
    ['d1'],
  );
  assert.match(flash[0].body.contents[0].parts[0].text, /láminas de Dibujo Técnico/);
  const data = JSON.parse(await transcriptionExport(d, NOW));
  assert.equal(data.asignaturas.dibujo[0].texto, 'Revisada: ' + EXERCISE, 'la mejor que hay: la revisión');
  assert.equal(data.asignaturas.lengua[0].texto, EXERCISE, 'si no, la tercera');
  assert.deepEqual(data.asignaturas.lengua[0].primera, { texto: EXERCISE + ' [ILEGIBLE]', modelo: l1.model });
  assert.deepEqual(data.asignaturas.lengua[0].tercera, { texto: EXERCISE, modelo: l1.model3, parecido: 1 });
});

type Seed = {
  id: string;
  subject?: string;
  status?: string;
  text?: string | null;
  model?: string | null;
  text2?: string | null;
  model2?: string | null;
  attempts?: number;
  tried?: string;
  note?: string;
};

/** Ejercicios que ya están en la revisión (y sus asignaturas, ya en la cola: no se prepara nada). */
async function inReview(list: Seed[]) {
  const d = await db();
  const ids: Record<string, string[]> = {};
  for (const [i, row] of list.entries()) {
    const subject = row.subject ?? 'lengua';
    (ids[subject] ??= []).push(row.id);
    await d
      .prepare(
        `INSERT INTO exercise_transcriptions (exercise_id, subject, queue, images, status, text, model, text2, model2, attempts, tried, note, stage)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'revision')`,
      )
      .bind(
        row.id,
        subject,
        (subject === 'dibujo' ? 1000 : 0) + i,
        JSON.stringify([`/pau-practice/${row.id}.webp`]),
        row.status ?? 'dudoso',
        row.text ?? null,
        row.model ?? null,
        row.text2 ?? null,
        row.model2 ?? null,
        row.attempts ?? 0,
        row.tried ?? '',
        row.note ?? null,
      )
      .run();
  }
  for (const [subject, list] of Object.entries(ids)) {
    await d
      .prepare("INSERT INTO transcription_subjects (subject, exercises, candidates, prepared_at) VALUES (?, ?, ?, 'x')")
      .bind(subject, list.length + 1, list.length)
      .run();
  }
  return { d, assets: fakeAssets({ images: ids }) };
}

const OTHER2 = 'Ejercicio 9 (1 punto)\nCalcula la derivada de la función logaritmo neperiano y estudia su monotonía en todo su dominio.';

test('revisión repartida: Flash-Lite y Gemma hacen otra transcripción de los dudosos; 3.8 Flash, Dibujo y lo que sigue sin resolver', async () => {
  const { d, assets } = await inReview([
    // Solo hay una (la primera falló): la tercera, de otro modelo, coincide.
    { id: 'r1', text2: EXERCISE, model2: ALL_MODELS.lite35, note: 'solo hay una transcripción' },
    // Las dos no coinciden y la tercera tampoco: al último modelo.
    { id: 'r3', text: EXERCISE, model: ALL_MODELS.gemma31, text2: OTHER, model2: ALL_MODELS.lite35, note: 'las dos transcripciones no coinciden (40 %)' },
    { id: 'd1', subject: 'dibujo', status: 'hecho', text: EXERCISE, model: ALL_MODELS.gemma26, text2: EXERCISE, model2: ALL_MODELS.lite31 },
  ]);
  const gemini = fakeGemini({
    answer: (model, id) => (model === ALL_MODELS.flash38 ? 'Revisada: ' + EXERCISE : id === 'r3' ? OTHER2 : EXERCISE),
  });
  const first = await run(d, assets, gemini);
  assert.deepEqual(
    gemini.calls.map(call => [call.model, call.ids.join()]),
    [
      [ALL_MODELS.flash38, 'd1'],
      [ALL_MODELS.lite31, 'r1,r3'],
    ],
    '3.8 Flash solo coge Dibujo; los dudosos, un Flash-Lite que no los ha transcrito',
  );
  assert.deepEqual(first.porModelo, { flash38: 1, lite31: 1 });
  let after = await byId(d);
  assert.deepEqual(
    [after.get('r1')!.stage, after.get('r1')!.status, after.get('r1')!.text3, after.get('r1')!.model3, after.get('r1')!.agreement3, after.get('r1')!.note],
    ['fin', 'hecho', EXERCISE, ALL_MODELS.lite31, 1, null],
  );
  assert.deepEqual([after.get('r3')!.stage, after.get('r3')!.status, after.get('r3')!.model3], ['revision', 'dudoso', ALL_MODELS.lite31]);
  assert.match(after.get('r3')!.note, /^no coincide con las anteriores/);
  assert.deepEqual([after.get('d1')!.stage, after.get('d1')!.review, after.get('d1')!.review_model], ['fin', 'Revisada: ' + EXERCISE, ALL_MODELS.flash38]);

  await run(d, assets, gemini, minutes(1));
  assert.deepEqual(gemini.calls.at(-1)!.ids, ['r3'], 'lo que sigue sin resolver, al último modelo');
  after = await byId(d);
  assert.deepEqual([after.get('r3')!.stage, after.get('r3')!.status, after.get('r3')!.review_model], ['fin', 'hecho', ALL_MODELS.flash38]);
});

test('revisión: los errores los reintenta otro modelo; el que falla con un ejercicio no vuelve a cogerlo', async () => {
  // Las dos transcripciones fallaron: hacen falta dos de otros modelos.
  const { d, assets } = await inReview([{ id: 'r2', status: 'error', note: 'Respuesta bloqueada por recitación (texto con derechos de autor) (RECITATION).' }]);
  const blocked = { status: 200, json: { candidates: [{ finishReason: 'RECITATION', content: { parts: [] } }], usageMetadata: { totalTokenCount: 10 } } };
  const gemini = fakeGemini({ error: model => (model === ALL_MODELS.lite31 ? blocked : undefined) });
  await run(d, assets, gemini);
  let row = (await byId(d)).get('r2')!;
  assert.deepEqual([row.stage, row.tried, row.attempts], ['revision', ',lite31,', 1]);
  assert.match(row.note, /recitación/);
  await run(d, assets, gemini, minutes(1));
  row = (await byId(d)).get('r2')!;
  assert.deepEqual([row.stage, row.text2, row.model2, row.note], ['revision', EXERCISE, ALL_MODELS.lite35, 'solo hay una transcripción'], 'primero, el hueco de la segunda');
  await run(d, assets, gemini, minutes(2));
  row = (await byId(d)).get('r2')!;
  assert.deepEqual([row.stage, row.status, row.text3, row.model3], ['fin', 'hecho', EXERCISE, ALL_MODELS.gemma26]);
  assert.deepEqual(
    gemini.calls.map(call => call.model),
    [ALL_MODELS.lite31, ALL_MODELS.lite35, ALL_MODELS.gemma26],
  );
});

test('revisión: si ya no queda nadie que pueda revisarlo, va al último modelo; si también falla, se queda como estaba', async () => {
  const { d, assets } = await inReview([
    // Gemma 4 31B y 3.5 Flash-Lite ya lo transcribieron y 3.1 Flash-Lite y Gemma 4 26B fallaron con él.
    { id: 'r4', text: EXERCISE, model: ALL_MODELS.gemma31, text2: OTHER, model2: ALL_MODELS.lite35, tried: ',lite31,gemma26,', attempts: 0 },
    { id: 'r5', text2: EXERCISE, model2: ALL_MODELS.lite35, attempts: 5 },
  ]);
  const gemini = fakeGemini({ error: model => (model === ALL_MODELS.flash38 ? { status: 503 } : undefined) });
  await run(d, assets, gemini);
  assert.deepEqual(gemini.calls.find(call => call.model === ALL_MODELS.flash38)!.ids, ['r4', 'r5']);
  assert.ok(!gemini.calls.some(call => call.model !== ALL_MODELS.flash38), 'nadie más');
  // r5 ya ha gastado sus intentos (3 de los que revisan y 3 del último): a fin, como estaba.
  await run(d, assets, gemini, minutes(5));
  const after = await byId(d);
  assert.deepEqual([after.get('r5')!.stage, after.get('r5')!.status], ['fin', 'dudoso']);
  assert.equal(after.get('r4')!.stage, 'revision');
});

test('PDF: Flash-Lite transcribe un examen entero por petición; lo que no está va a la revisión si tiene imagen', async () => {
  const d = await db();
  const gemini = fakeGemini({ answer: (_model, id) => (id.startsWith('f3') ? '[NO ESTÁ]' : `${EXERCISE} (${id})`) });
  // Solo una asignatura de PDF: se prepara en la primera pasada.
  const assets = fakeAssets({ pdf: { fisica: { 'fisica-2025': ['f1', 'f2', 'f3', 'f3-sin'], 'fisica-2024': ['f4'] } } });
  const result = await run(d, assets, gemini);
  assert.equal(result.prepared, 'fisica');
  assert.deepEqual(result.porModelo, { lite31: 1, lite35: 1 }, 'un examen cada uno');
  const [first, second] = gemini.calls;
  assert.equal(first.pdf, 'fisica-2025');
  assert.deepEqual(first.labels, ['f1', 'f2', 'f3', 'f3-sin']);
  assert.equal(first.body.contents[0].parts[1].inlineData.mimeType, 'application/pdf');
  assert.equal(second.pdf, 'fisica-2024');
  const after = await byId(d);
  assert.deepEqual(
    [after.get('f1')!.stage, after.get('f1')!.status, after.get('f1')!.text, after.get('f1')!.model],
    ['fin', 'hecho', `${EXERCISE} (f1)`, 'gemini-3.1-flash-lite'],
  );
  assert.deepEqual([after.get('f3')!.stage, after.get('f3')!.status, after.get('f3')!.note], ['revision', 'dudoso', 'no está en el PDF']);
  assert.deepEqual([after.get('f3-sin')!.stage, after.get('f3-sin')!.status], ['fin', 'dudoso'], 'sin imagen no hay nada que revisar');
  assert.equal(after.get('f4')!.model, 'gemini-3.5-flash-lite');
});

test('un PDF que no se puede leer: sus ejercicios van a la primera desde la imagen (o a error si no tienen)', async () => {
  const d = await db();
  const gemini = fakeGemini();
  const assets = fakeAssets({ pdf: { fisica: { 'fisica-2025': ['f1', 'f2-sin'] } }, missing: ['/pau/fisica-2025.pdf'] });
  await run(d, assets, gemini);
  const after = await byId(d);
  assert.deepEqual([after.get('f1')!.stage, after.get('f1')!.status, after.get('f1')!.attempts], ['primera', 'pendiente', 0]);
  assert.deepEqual(
    [after.get('f2-sin')!.stage, after.get('f2-sin')!.status, after.get('f2-sin')!.note],
    ['fin', 'error', 'No se pudo leer el PDF del examen.'],
  );
  assert.ok(!gemini.calls.some(call => call.pdf), 'no se manda nada sin PDF');
  await run(d, assets, gemini, minutes(1));
  assert.equal((await byId(d)).get('f1')!.model, 'gemma-4-26b-a4b-it');
});

test('una imagen que no está: error y fin, sin llamar a la API; los demás siguen', async () => {
  const d = await db();
  const gemini = fakeGemini();
  const assets = fakeAssets({ images: { lengua: ['l1', 'l2'] }, missing: ['/pau-practice/l1.webp'] });
  const result = await run(d, assets, gemini);
  const after = await byId(d);
  assert.deepEqual([after.get('l1')!.stage, after.get('l1')!.status, after.get('l1')!.note], ['fin', 'error', 'No se pudo leer la imagen del ejercicio.']);
  assert.equal(after.get('l2')!.stage, 'segunda');
  assert.deepEqual(
    gemini.calls.map(call => call.ids.join()),
    ['l2'],
  );
  assert.equal(result.hecho, 1);
});

test('429 por minuto: el modelo espera lo que dice la API, sus ejercicios vuelven sin gastar intento y los demás modelos siguen', async () => {
  const d = await db();
  const gemini = fakeGemini({
    error: model => (model === 'gemma-4-26b-a4b-it' ? tooMany('GenerateContentInputTokensPerModelPerMinute-FreeTier', '40s') : undefined),
  });
  const assets = fakeAssets({ images: { lengua: ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8'] } });
  // De una en una, para ver que tras el 429 no se manda la siguiente del mismo modelo.
  const result = await run(d, assets, gemini, NOW, { ...CFG, parallel: 1 });
  assert.equal(result.esperan, 2);
  assert.equal(result.hecho, 2);
  assert.equal(gemini.calls.filter(call => call.model === 'gemma-4-26b-a4b-it').length, 1, 'tras el 429, la otra petición del mismo modelo no se manda');
  const after = await byId(d);
  assert.deepEqual([after.get('l1')!.stage, after.get('l1')!.attempts, after.get('l1')!.lease], ['primera', 0, null]);
  assert.deepEqual([after.get('l3')!.stage, after.get('l3')!.model], ['segunda', 'gemma-4-31b-it']);
  assert.deepEqual(await quota(d, 'gemma26', 'm:2027-01-15T12:00'), { requests: 1, tokens: 0 }, 'cuenta la petición que se mandó, no la que no');
  const progress = await transcriptionProgress(d, NOW, CFG);
  const gemma = progress.modelos.find(model => model.clave === 'gemma26')!;
  assert.equal(gemma.estado, 'esperando');
  assert.equal(gemma.espera_hasta, '2027-01-15T12:00:40.000Z');
  // Mientras espera, la siguiente pasada no lo usa.
  const ok = fakeGemini();
  await run(d, assets, ok, at('2027-01-15T12:00:30Z'));
  assert.ok(!ok.calls.some(call => call.model === 'gemma-4-26b-a4b-it'));
  await run(d, assets, ok, minutes(1));
  assert.ok(ok.calls.some(call => call.model === 'gemma-4-26b-a4b-it'));
});

test('429 por día: el modelo espera hasta el día siguiente de Google (medianoche de California)', async () => {
  const d = await db();
  const gemini = fakeGemini({ error: model => (model === 'gemma-4-31b-it' ? tooMany('GenerateRequestsPerDayPerProjectPerModel-FreeTier') : undefined) });
  await run(d, fakeAssets({ images: { lengua: ['l1', 'l2', 'l3', 'l4'] } }), gemini);
  const gemma = (await transcriptionProgress(d, NOW, CFG)).modelos.find(model => model.clave === 'gemma31')!;
  assert.equal(gemma.espera_hasta, '2027-01-16T08:00:00.000Z');
});

test('un fallo del servicio cuenta como intento; al tercero, el ejercicio pasa a la etapa siguiente', async () => {
  const d = await db();
  const broken = fakeGemini({
    error: model => (model.startsWith('gemma') ? { status: 503, json: { error: { code: 503, message: 'The model is overloaded.' } } } : undefined),
  });
  const assets = fakeAssets({ images: { lengua: ['l1'] } });
  for (let i = 0; i < 3; i++) await run(d, assets, broken, minutes(i * 5));
  let row = (await byId(d)).get('l1')!;
  assert.deepEqual([row.stage, row.attempts, row.status], ['primera', 3, 'pendiente']);
  assert.match(row.note, /overloaded/);
  // En la siguiente pasada se da por perdida la primera y va a la segunda (Flash-Lite), que la transcribe sola.
  const ok = fakeGemini();
  await run(d, assets, ok, minutes(20));
  row = (await byId(d)).get('l1')!;
  assert.deepEqual([row.stage, row.status, row.text, row.text2 !== null, row.note], ['revision', 'dudoso', null, true, 'solo hay una transcripción']);
});

test('una respuesta sin las marcas: los ejercicios de esa petición vuelven a la cola con el motivo', async () => {
  const d = await db();
  const gemini = fakeGemini({ answer: () => EXERCISE });
  const assets = fakeAssets({ images: { lengua: ['l1', 'l2', 'l3'] } });
  await run(d, assets, gemini, NOW, {
    ...CFG,
    models: { ...CFG.models, gemma26: { ...CFG.models.gemma26, perRun: 3 }, gemma31: { ...CFG.models.gemma31, perRun: 0 } },
  });
  const bad = fakeGemini({ error: model => (model.includes('flash-lite') ? { cut: true, text: 'Aquí tienes las transcripciones.' } : undefined) });
  const result = await run(d, assets, bad, minutes(1));
  assert.equal(result.error, 3);
  const row = (await byId(d)).get('l1')!;
  assert.deepEqual([row.stage, row.attempts, row.note], ['segunda', 1, 'La respuesta no traía las marcas de los ejercicios.']);
});

test('cupos: no pasa del tope del día (con margen) ni de los tokens por minuto', async () => {
  const d = await db();
  const assets = fakeAssets({ images: { lengua: ['l1', 'l2', 'l3', 'l4', 'l5', 'l6'] } });
  // Hoy ya se han hecho casi todas las de Gemma 26B (tope: 14.400 × 0,9 = 12.960).
  await d.prepare("INSERT INTO gemini_quota (period, model, requests, tokens) VALUES ('d:2027-01-15', 'gemma26', 12959, 0)").run();
  // Y en este minuto, Gemma 31B ya ha gastado casi todos sus tokens (16.000 × 0,8 = 12.800).
  await d.prepare("INSERT INTO gemini_quota (period, model, requests, tokens) VALUES ('m:2027-01-15T12:00', 'gemma31', 1, 11000)").run();
  const gemini = fakeGemini();
  const result = await run(d, assets, gemini);
  assert.deepEqual(result.porModelo, { gemma26: 1, gemma31: 1 }, '1 que queda del día y 1.500 tokens que caben en el minuto');
  // Si un modelo no puede, los demás siguen; si no queda cupo en ninguno, la pasada no hace nada.
  await d.prepare("UPDATE gemini_quota SET requests = 99999 WHERE model = 'gemma26' AND period = 'd:2027-01-15'").run();
  await d.prepare("INSERT INTO gemini_quota (period, model, requests, tokens) VALUES ('m:2027-01-15T12:01', 'gemma31', 0, 12000)").run();
  await d
    .prepare("INSERT INTO gemini_quota (period, model, requests, tokens) VALUES ('d:2027-01-15', 'lite31', 450, 0), ('d:2027-01-15', 'lite35', 450, 0)")
    .run();
  const none = await run(d, assets, fakeGemini(), minutes(1));
  assert.equal(none.skipped, 'sin cupo');
  assert.equal(none.peticiones, 0);
});

test('tope de bytes por pasada: la primera petición siempre va; lo que no cabe espera a la siguiente sin gastar intento', async () => {
  const d = await db();
  const gemini = fakeGemini();
  const assets = fakeAssets({ images: { lengua: ['l1', 'l2', 'l3', 'l4'] }, size: 1000 });
  // Con un tope menor que una imagen, la primera va igual.
  assert.equal((await run(d, assets, gemini, NOW, { ...CFG, maxBytesPerRun: 500 })).peticiones, 1);
  const result = await run(d, assets, gemini, minutes(1), { ...CFG, maxBytesPerRun: 2500 });
  assert.equal(result.peticiones, 2, '1.000 + 1.000; la tercera ya no cabe');
  const after = await byId(d);
  for (const id of ['l4']) assert.deepEqual([after.get(id)!.stage, after.get(id)!.attempts, after.get(id)!.lease], ['primera', 0, null], id);
});

test('un modelo que no tiene la clave no se usa; si la API ya no da un id, se usa una versión suya', async () => {
  const d = await db();
  const gemini = fakeGemini({
    models: ['gemma-4-31b-it', 'gemini-3.1-flash-lite-preview', 'gemini-3.8-flash-preview-09-2026', 'gemini-3.8-flash-preview-tts'],
  });
  await run(d, fakeAssets({ images: { lengua: ['l1', 'l2', 'l3'] } }), gemini);
  assert.deepEqual(
    gemini.calls.map(call => call.model),
    ['gemma-4-31b-it', 'gemma-4-31b-it'],
  );
  const progress = await transcriptionProgress(d, NOW, CFG);
  const state = Object.fromEntries(progress.modelos.map(model => [model.clave, [model.estado, model.id]]));
  assert.deepEqual(state, {
    gemma26: ['no está', null],
    gemma31: ['listo', 'gemma-4-31b-it'],
    lite31: ['listo', 'gemini-3.1-flash-lite-preview'],
    lite35: ['no está', null],
    flash38: ['listo', 'gemini-3.8-flash-preview-09-2026'],
  });
});

// ---------- Tipos de ejercicio ----------

const lenguaTopics = { l1: ['Sintaxis'], l2: ['Literatura', 'Sintaxis'], l3: ['Tema que no tiene lista'] };
const typesOf = async (d: D1Database) =>
  new Map(
    (
      await d.prepare('SELECT exercise_id AS id, topics, types, types_model, types_attempts FROM exercise_transcriptions').all<Record<string, any>>()
    ).results.map(row => [row.id, { ...row }]),
  );

test('tipos: lo transcrito bien se clasifica con Gemma, solo con texto y varios por petición; sin lista de tipos, nada', async () => {
  const d = await db();
  const gemini = fakeGemini({ types: () => 'Tipos: 2' });
  const assets = fakeAssets({ images: { lengua: ['l1', 'l2', 'l3'] }, topics: lenguaTopics });
  for (let i = 0; i < 6; i++) await run(d, assets, gemini, minutes(i));
  const after = await typesOf(d);
  assert.deepEqual(JSON.parse(after.get('l1')!.types), [{ topic: 'Sintaxis', type: 'Clases de oraciones' }]);
  assert.deepEqual(JSON.parse(after.get('l2')!.types), [{ topic: 'Literatura', type: 'Novela' }], 'numerados en el orden de sus temas');
  assert.match(after.get('l1')!.types_model, /^gemma/);
  assert.deepEqual([after.get('l3')!.topics, after.get('l3')!.types], ['[]', null], 'un tema sin lista no se clasifica');
  const calls = gemini.calls.filter(call => call.labels.length === 0 && call.pdf === null && /Clasificas/.test(call.body.contents[0].parts[0].text));
  assert.equal(calls.length, 1, 'los dos en una petición');
  assert.ok(calls[0].body.contents[0].parts.every((part: object) => 'text' in part), 'solo texto, sin imágenes');
  assert.match(calls[0].body.contents[0].parts[0].text, /1\. Sintaxis → Análisis de oración compuesta/);
  const data = JSON.parse(await transcriptionExport(d, NOW));
  assert.deepEqual(data.asignaturas.lengua[0].tipos, [{ topic: 'Sintaxis', type: 'Clases de oraciones' }]);
  assert.deepEqual((await transcriptionProgress(d, NOW)).tipos, { clasificados: 2, sin_tipo: 0, pendientes: 0 });
  assert.equal((await run(d, assets, gemini, minutes(7))).skipped, 'nada pendiente');
});

test('tipos: una respuesta que no vale se reintenta; al tercer intento se queda sin tipo y deja de estar pendiente', async () => {
  const d = await db();
  const gemini = fakeGemini({ types: () => 'No lo sé' });
  const assets = fakeAssets({ images: { lengua: ['l1'] }, topics: lenguaTopics });
  for (let i = 0; i < 10; i++) await run(d, assets, gemini, minutes(i));
  const l1 = (await typesOf(d)).get('l1')!;
  assert.deepEqual([l1.types, l1.types_attempts], ['[]', 3]);
  assert.equal((await run(d, assets, gemini, minutes(11))).skipped, 'nada pendiente');
});

test('tipos: si cambian las listas de la asignatura (su firma), se vuelve a clasificar todo', async () => {
  const d = await db();
  let answer = '1';
  const gemini = fakeGemini({ types: () => answer });
  const assets = fakeAssets({ images: { lengua: ['l1'] }, topics: lenguaTopics });
  for (let i = 0; i < 6; i++) await run(d, assets, gemini, minutes(i));
  assert.deepEqual(JSON.parse((await typesOf(d)).get('l1')!.types), [{ topic: 'Sintaxis', type: 'Análisis de oración compuesta' }]);
  await d.prepare("UPDATE transcription_subjects SET types_lists = 'antigua'").run();
  answer = '3';
  const result = await run(d, assets, gemini, minutes(10));
  assert.equal(result.prepared, 'lengua');
  assert.deepEqual(JSON.parse((await typesOf(d)).get('l1')!.types), [{ topic: 'Sintaxis', type: 'Funciones sintácticas' }]);
});

test('nada pendiente: no manda nada', async () => {
  const d = await db();
  const gemini = fakeGemini();
  assert.equal((await run(d, fakeAssets({}), gemini)).skipped, 'nada pendiente');
  assert.equal(gemini.calls.length, 0);
});

test('si la asignatura cambia (más ejercicios), entran solo los nuevos', async () => {
  const d = await db();
  const gemini = fakeGemini();
  await run(d, fakeAssets({ images: { lengua: ['l1', 'l2'] } }), gemini);
  const result = await run(d, fakeAssets({ images: { lengua: ['l1', 'l2', 'l3'] } }), gemini, minutes(1));
  assert.equal(result.prepared, 'lengua');
  const after = await byId(d);
  assert.deepEqual(
    [...after.values()].map(row => [row.id, row.stage]),
    [
      ['l1', 'fin'],
      ['l2', 'fin'],
      ['l3', 'segunda'],
    ],
  );
});

test('una pasada con todo en marcha no pasa de 30 consultas a D1 (el plan gratuito permite 50)', async () => {
  const d = await db();
  let queries = 0;
  const wrap = (statement: any): any =>
    new Proxy(statement, {
      get(target, prop) {
        if (prop === 'bind') return (...values: unknown[]) => wrap(target.bind(...values));
        if (prop === 'first' || prop === 'all' || prop === 'run') {
          return (...args: unknown[]) => {
            queries++;
            return target[prop](...args);
          };
        }
        return target[prop];
      },
    });
  const counted = new Proxy(d, {
    get(target, prop) {
      if (prop === 'prepare') return (sql: string) => wrap(target.prepare(sql));
      if (prop === 'batch') {
        return (statements: unknown[]) => {
          queries++;
          return target.batch(statements as never);
        };
      }
      return (target as any)[prop];
    },
  }) as D1Database;
  const assets = fakeAssets({ images: { lengua: Array.from({ length: 100 }, (_, i) => `l${i}`), dibujo: ['d1', 'd2'] }, pdf: { fisica: { f: ['f1', 'f2'] } } });
  const gemini = fakeGemini({ answer: (model, id) => (model.includes('lite') && id.endsWith('3') ? OTHER : EXERCISE) });
  // Con la configuración de verdad: unas pasadas para que haya trabajo en todas las etapas.
  for (let i = 0; i < 5; i++) await runTranscription({ db: d, assets, now: minutes(i), apiKey: 'k', fetch: gemini.fetch });
  // Y Dibujo ya en la revisión, para que también trabaje el último modelo.
  await d.prepare("UPDATE exercise_transcriptions SET stage = 'revision', attempts = 0 WHERE subject = 'dibujo'").run();
  queries = 0;
  const result = await runTranscription({ db: counted, assets, now: minutes(5), apiKey: 'k', fetch: gemini.fetch });
  assert.ok(result.peticiones >= 10, `peticiones: ${result.peticiones}`);
  assert.ok(result.porModelo.flash38 && result.porModelo.lite31 && result.porModelo.lite35 && result.porModelo.gemma31, JSON.stringify(result.porModelo));
  assert.ok(queries <= 30, `consultas: ${queries}`);
});

test('con los archivos de verdad: Lengua primero, con sus imágenes, sin pasar del tope de bytes', async () => {
  const d = await db();
  const disk: AssetFetcher = async path => {
    try {
      return new Response(await readFile(new URL('.' + path, WEB)));
    } catch {
      return new Response('No encontrado', { status: 404 });
    }
  };
  const gemini = fakeGemini();
  const result = await runTranscription({ db: d, assets: disk, now: NOW, apiKey: 'k', fetch: gemini.fetch });
  assert.equal(result.prepared, 'lengua');
  assert.ok(result.peticiones > 0 && result.peticiones <= 12);
  const sent = gemini.calls.reduce((sum, call) => sum + JSON.stringify(call.body).length, 0);
  assert.ok(sent < (GEMINI.maxBytesPerRun * 4) / 3 + 200_000, `${sent} caracteres en base64`);
  const progress = await transcriptionProgress(d, NOW);
  assert.equal(progress.asignaturas[0].asignatura, 'lengua');
  assert.ok(progress.asignaturas[0].pendientes > 250);
  // Las de PDF, con un examen de verdad.
  for (let i = 0; i < ALL_TRANSCRIBE_SUBJECTS.length; i++) await prepareNextSubject(d, disk, NOW);
  const prepared = await d
    .prepare('SELECT COUNT(*) AS n, COUNT(DISTINCT exam) AS exams FROM exercise_transcriptions WHERE stage = ?')
    .bind('pdf')
    .first<{ n: number; exams: number }>();
  assert.ok(prepared!.n > 1300 && prepared!.exams > 250, JSON.stringify(prepared));
});

// ---------- Lo que ya estaba transcrito ----------

test('migración: lo transcrito de noche con Workers AI se queda como primera y pasa a la segunda; lo demás vuelve a la primera', async () => {
  const d = testDb();
  await migrate(
    d,
    schemaSql(),
    MIGRATIONS.slice(
      0,
      MIGRATIONS.findIndex(migration => migration.id === '2026-12-transcripcion-gemini'),
    ),
  );
  const insert = (id: string, status: string, text: string | null, attempts: number) =>
    d
      .prepare(
        "INSERT INTO exercise_transcriptions (exercise_id, subject, queue, images, status, text, model, attempts) VALUES (?, 'lengua', ?, ?, ?, ?, ?, ?)",
      )
      .bind(id, Number(id.slice(1)), JSON.stringify([`/pau-practice/${id}.webp`]), status, text, text ? '@cf/google/gemma-4' : null, attempts)
      .run();
  await insert('l1', 'hecho', EXERCISE, 1);
  await insert('l2', 'dudoso', EXERCISE + ' [ILEGIBLE]', 1);
  await insert('l3', 'error', null, 2);
  await insert('l4', 'en_curso', null, 1);
  await insert('l5', 'pendiente', null, 0);
  await migrate(d, schemaSql());
  assert.deepEqual(
    (await rows(d)).map(row => [row.id, row.stage, row.status, row.attempts, row.text, row.model]),
    [
      ['l1', 'segunda', 'hecho', 0, EXERCISE, '@cf/google/gemma-4'],
      ['l2', 'segunda', 'dudoso', 0, EXERCISE + ' [ILEGIBLE]', '@cf/google/gemma-4'],
      ['l3', 'primera', 'error', 0, null, null],
      ['l4', 'primera', 'pendiente', 0, null, null],
      ['l5', 'primera', 'pendiente', 0, null, null],
    ],
  );
  // Y la segunda se hace con Flash-Lite, sin volver a la primera.
  await d.prepare("INSERT INTO transcription_subjects (subject, exercises, candidates, prepared_at) VALUES ('lengua', 6, 5, 'x')").run();
  const gemini = fakeGemini();
  const assets: AssetFetcher = async path =>
    path === '/pau-data/index.json' ? Response.json({ subjects: [{ subject: 'lengua', exercises: 6 }] }) : fakeAssets({ images: {} })(path);
  await run(d, assets, gemini);
  const lite = gemini.calls.find(call => call.model.includes('flash-lite'))!;
  assert.deepEqual(lite.ids, ['l1', 'l2']);
  const after = await byId(d);
  assert.equal(after.get('l1')!.stage, 'fin');
  assert.equal(after.get('l1')!.text, EXERCISE);
  assert.equal(after.get('l2')!.stage, 'revision', 'la primera era dudosa');
});

test('migración de la revisión repartida: las cortas que coinciden, hechas; lo que acabó sin revisar, otra vez a la revisión', async () => {
  const d = testDb();
  await migrate(
    d,
    schemaSql(),
    MIGRATIONS.slice(
      0,
      MIGRATIONS.findIndex(migration => migration.id === '2026-12-revision-repartida'),
    ),
  );
  const insert = (id: string, stage: string, status: string, note: string | null, texts: [string | null, string | null, string | null], images = true, attempts = 0) =>
    d
      .prepare(
        `INSERT INTO exercise_transcriptions (exercise_id, subject, queue, images, status, note, stage, text, text2, review, attempts)
         VALUES (?, 'arte', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, Number(id.slice(1)), images ? '["/pau-practice/x.webp"]' : '[]', status, note, stage, ...texts, attempts)
      .run();
  const goya = '2. Francisco de Goya.';
  await insert('a1', 'fin', 'dudoso', 'muy corta', [goya, goya, goya]);
  await insert('a2', 'revision', 'dudoso', 'muy corta', [goya, goya + ' ', null]);
  await insert('a3', 'fin', 'dudoso', 'La API de Gemini ha respondido 503', [EXERCISE, null, null]);
  await insert('a4', 'fin', 'error', 'sin imagen', [null, null, null], false);
  await insert('a5', 'fin', 'dudoso', 'tiene partes ilegibles', [EXERCISE, EXERCISE, EXERCISE + ' [ILEGIBLE]']);
  await insert('a6', 'revision', 'dudoso', 'solo hay una transcripción', [null, EXERCISE, null], true, 2);
  await migrate(d, schemaSql());
  assert.deepEqual(
    (await rows(d)).map(row => [row.id, row.stage, row.status, row.attempts, row.tried, row.text3]),
    [
      ['a1', 'fin', 'hecho', 0, '', null],
      ['a2', 'fin', 'hecho', 0, '', null],
      ['a3', 'revision', 'dudoso', 0, '', null],
      ['a4', 'fin', 'error', 0, '', null],
      ['a5', 'fin', 'dudoso', 0, '', null],
      ['a6', 'revision', 'dudoso', 0, '', null],
    ],
  );
});

// ---------- Progreso, descarga y /api/transcripciones ----------

test('horas que faltan: al ritmo por minuto y sin pasar del tope de cada día de Google', () => {
  // 15 de enero a las 12:00 UTC: quedan 20 horas para la medianoche de California.
  assert.equal(hoursFor(0, 4, 900, 0, NOW), 0);
  assert.equal(hoursFor(600, 10, 100_000, 0, NOW), 1);
  assert.equal(hoursFor(10, 0, 100, 0, NOW), null, 'sin modelos');
  // 36 al día a 1 por minuto: hoy quedan 6 (ya se han hecho 30); los otros 30, mañana a partir de medianoche de California.
  assert.equal(hoursFor(36, 1, 36, 30, NOW), 20.5);
  // 100 al día: tres días.
  assert.equal(hoursFor(250, 10, 100, 0, NOW), Math.round((20 * 60 + 1440 + 5) / 6) / 10);
});

test('progreso: asignaturas, etapas, modelos y cuánto falta', async () => {
  const d = await db();
  const gemini = fakeGemini({ answer: (model, id) => (model.includes('lite') && id === 'l3' ? OTHER : EXERCISE) });
  const assets = fakeAssets({ images: { lengua: ['l1', 'l2', 'l3', 'l4', 'l5', 'l6'] }, pdf: { fisica: { f: ['f1'] } } });
  await run(d, assets, gemini);
  await run(d, assets, gemini, minutes(1));
  const progress = await transcriptionProgress(d, minutes(1), CFG);
  assert.equal(progress.asignaturas.length, 14);
  const lengua = progress.asignaturas.find(row => row.asignatura === 'lengua')!;
  assert.equal(lengua.desde, 'imagen');
  assert.equal(lengua.ejercicios, 6);
  assert.equal(lengua.comparados, 3);
  assert.equal(progress.asignaturas.find(row => row.asignatura === 'fisica')!.desde, 'pdf');
  assert.equal(progress.asignaturas_preparadas, 2);
  // Gemma ha hecho la primera de los 6; Flash-Lite, el examen de Física y la segunda de 3 (l3 no coincide).
  assert.deepEqual(progress.etapas, { primera: 0, segunda: 3, pdf: 0, revision: 1, fin: 3 });
  const gemma = progress.modelos.find(model => model.clave === 'gemma26')!;
  assert.deepEqual(
    [gemma.estado, gemma.id, gemma.hoy.peticiones, gemma.hoy.tope, gemma.ejercicios, gemma.tokens_por_ejercicio],
    ['listo', 'gemma-4-26b-a4b-it', 4, 12960, 4, 1000],
  );
  assert.deepEqual(
    progress.dias.map(row => ({ ...row })),
    [{ dia: '2027-01-15', peticiones: 8, tokens: 10000 }],
  );
  // Falta: la segunda de 3 (1 petición de Flash-Lite) y otra transcripción de l3 y de lo que se
  // espera que salga dudoso de los 3 que faltan (1 de cada 4): 2. De esos, 3 de cada 10 al último modelo.
  assert.equal(progress.revision_final, 0, 'ninguno espera aún al último modelo');
  assert.equal(progress.estimacion.revisiones_previstas, 1);
  assert.equal(progress.estimacion.dudosos_por_ciento, 25);
  assert.deepEqual(Object.keys(progress.estimacion.por_etapa_en_horas), ['primera', 'segunda_y_pdf', 'revision', 'revision_final']);
  assert.equal(progress.estimacion.por_etapa_en_horas.primera, 0);
  assert.ok(progress.estimacion.horas_que_faltan! > 0 && progress.estimacion.horas_que_faltan! < 1, String(progress.estimacion.horas_que_faltan));
});

test('descarga: por asignatura y en orden, con las dos transcripciones', async () => {
  const d = await db();
  const gemini = fakeGemini({ answer: (model, id) => (id === 'l2' && model.startsWith('gemma') ? EXERCISE + ' [ILEGIBLE]' : EXERCISE) });
  await run(d, fakeAssets({ images: { lengua: ['l1', 'l2', 'l3', 'l4', 'l5'] } }), gemini);
  const data = JSON.parse(await transcriptionExport(d, NOW));
  assert.deepEqual(Object.keys(data.asignaturas), [...ALL_TRANSCRIBE_SUBJECTS]);
  assert.deepEqual(
    data.asignaturas.lengua.map((row: { id: string; estado: string; etapa: string }) => [row.id, row.estado, row.etapa]),
    [
      ['l1', 'hecho', 'segunda'],
      ['l2', 'dudoso', 'segunda'],
      ['l3', 'hecho', 'segunda'],
      ['l4', 'hecho', 'segunda'],
      ['l5', 'pendiente', 'primera'],
    ],
  );
  assert.equal(data.asignaturas.lengua[0].texto, EXERCISE);
  assert.deepEqual(data.asignaturas.lengua[0].primera, { texto: EXERCISE, modelo: 'gemma-4-26b-a4b-it' });
  assert.deepEqual(data.asignaturas.lengua[0].segunda, { texto: null, modelo: null, parecido: null });
  assert.equal(data.asignaturas.lengua[1].nota, 'tiene partes ilegibles');
  assert.deepEqual(Object.keys(JSON.parse(await transcriptionExport(d, NOW, 'lengua')).asignaturas), ['lengua']);
});

test('/api/transcripciones: solo con la clave (cabecera o ?key=)', async () => {
  const d = await db();
  const url = 'https://norte.test/api/transcripciones';
  assert.equal((await handleTranscriptions(new Request(url), d, undefined, NOW)).status, 503, 'sin el secreto, nada');
  assert.equal((await handleTranscriptions(new Request(url), d, 'secreto', NOW)).status, 401);
  assert.equal((await handleTranscriptions(new Request(url + '?key=otro'), d, 'secreto', NOW)).status, 401);
  assert.equal((await handleTranscriptions(new Request(url, { method: 'POST' }), d, 'secreto', NOW)).status, 405);
  const byHeader = await handleTranscriptions(new Request(url, { headers: { Authorization: 'Bearer secreto' } }), d, 'secreto', NOW);
  assert.equal(byHeader.status, 200);
  assert.equal(byHeader.headers.get('Cache-Control'), 'no-store');
  const body = (await byHeader.json()) as { asignaturas: unknown[]; modelos: unknown[] };
  assert.equal(body.asignaturas.length, 14);
  assert.equal(body.modelos.length, 5);
  const download = await handleTranscriptions(new Request(url + '?key=secreto&descargar'), d, 'secreto', NOW);
  assert.equal(download.status, 200);
  assert.match(download.headers.get('Content-Disposition')!, /attachment; filename="transcripciones-2027-01-15\.json"/);
  assert.ok(JSON.parse(await download.text()).asignaturas);
  assert.equal((await handleTranscriptions(new Request(url + '?key=secreto&descargar&asignatura=fisica'), d, 'secreto', NOW)).status, 200);
  assert.equal((await handleTranscriptions(new Request(url + '?key=secreto&descargar&asignatura=nada'), d, 'secreto', NOW)).status, 400);
  assert.equal(await sameSecret('', ''), false);
});
