import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { migrate } from '../migrations.ts';
import { schemaSql, testDb } from '../test-d1.ts';
import { chooseProvider, handleAi, type AiDeps } from './api.ts';
import { AI_LIMITS } from './config.ts';
import { saveLimits } from './limits.ts';
import type { AssetFetcher } from './exercise.ts';
import { FAKE_DESCRIPTION, fakeProvider } from './fake.ts';
import { MARKERS, NO_TOOLS } from './prompts.ts';
import type { PauSubjectData } from '../pau-model.ts';
import type { AiEvent, AiProvider, AiRequest } from './provider.ts';
import { LIMIT_MESSAGES, type StreamEvent } from './shared.ts';

const WEB = new URL('../../../web/', import.meta.url);
const ORIGIN = 'https://norte.test';
const NOW = new Date('2027-01-10T10:00:00Z');
const DAY = '2027-01-10';
const OFFICIAL = 'biologia-2023-extraordinaria-original-1';

const diskAssets: AssetFetcher = async path => {
  try {
    return new Response(await readFile(new URL('.' + path, WEB)));
  } catch {
    return new Response('', { status: 404 });
  }
};

async function setup(provider: AiProvider | null = fakeProvider()) {
  const db = testDb();
  await migrate(db, schemaSql());
  const pending: Promise<unknown>[] = [];
  const deps: AiDeps = { db, provider, assets: diskAssets, waitUntil: promise => pending.push(promise), now: () => NOW };
  const settled = () => Promise.all(pending);
  return { db, deps, settled };
}

const post = (body: unknown, origin = ORIGIN) =>
  new Request(ORIGIN + '/api/ai', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const get = (query = '') => new Request(ORIGIN + '/api/ai' + query);

async function events(response: Response): Promise<StreamEvent[]> {
  const text = await response.text();
  return text
    .split('\n')
    .filter(Boolean)
    .map(line => JSON.parse(line) as StreamEvent);
}
const json = async (response: Response | Promise<Response>): Promise<any> => (await response).json();
const answer = (list: StreamEvent[]) => list.map(event => (event.type === 'text' ? event.text : '')).join('');

const usage = (db: D1Database, user: string) =>
  db.prepare('SELECT messages, neurons FROM ai_usage WHERE user_id = ? AND day = ?').bind(user, DAY).first<{ messages: number; neurons: number }>();
const photosUsed = (db: D1Database, user: string) =>
  db.prepare('SELECT photos FROM ai_usage WHERE user_id = ? AND day = ?').bind(user, DAY).first<number>('photos');

/** Proveedor de prueba que manda los eventos que se le dan y, si se pide, falla al final. */
function scripted(list: AiEvent[], fail = false): AiProvider {
  return {
    name: 'prueba',
    async *stream() {
      yield* list;
      if (fail) throw new Error('Se ha caído');
    },
  };
}

test('Explícamelo: responde en streaming, basado en la solución oficial, y gasta una pregunta', async () => {
  const { db, deps, settled } = await setup();
  const response = await handleAi(post({ action: 'exercise', subject: 'biologia', exerciseId: OFFICIAL, mode: 'explain', history: [] }), 'ana', deps);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /application\/x-ndjson/);
  const list = await events(response);
  await settled();
  assert.deepEqual(list[0], { type: 'start', remaining: AI_LIMITS.studentDailyMessages - 1 });
  assert.deepEqual(list.at(-1), { type: 'done', cut: false });
  assert.ok(list.filter(event => event.type === 'text').length > 3, 'debería llegar en varios trozos');
  assert.match(answer(list), /solución oficial/);
  assert.match(answer(list), /He recibido 1 imagen/);
  const used = await usage(db, 'ana');
  assert.equal(used?.messages, 1);
  assert.ok(used!.neurons > 0 && used!.neurons < AI_LIMITS.reserveNeurons, 'la reserva se cambia por lo gastado');
});

test('Dame una pista: el modo llega a la IA', async () => {
  const { deps } = await setup();
  const list = await events(await handleAi(post({ action: 'exercise', subject: 'biologia', exerciseId: OFFICIAL, mode: 'hint', history: [] }), 'ana', deps));
  assert.match(answer(list), /\*\*Pista:\*\*/);
});

test('pregunta de seguimiento: lleva el historial y la duda del alumno', async () => {
  const { deps } = await setup();
  const history = [
    { role: 'user', content: 'Explícame este ejercicio paso a paso.' },
    { role: 'assistant', content: 'Primero…' },
  ];
  const body = { action: 'exercise', subject: 'biologia', exerciseId: OFFICIAL, mode: 'ask', question: '¿Por qué el paso 2?', history };
  const list = await events(await handleAi(post(body), 'ana', deps));
  assert.match(answer(list), /¿Por qué el paso 2\?/);
});

test('modo «ask» sin pregunta: error y no gasta', async () => {
  const { db, deps } = await setup();
  const response = await handleAi(
    post({ action: 'exercise', subject: 'biologia', exerciseId: OFFICIAL, mode: 'ask', question: '  ', history: [] }),
    'ana',
    deps,
  );
  assert.equal(response.status, 400);
  assert.equal(await usage(db, 'ana'), null);
});

test('ejercicio que no existe: 404 y no gasta', async () => {
  const { db, deps } = await setup();
  const response = await handleAi(post({ action: 'exercise', subject: 'biologia', exerciseId: 'no-existe', mode: 'explain', history: [] }), 'ana', deps);
  assert.equal(response.status, 404);
  assert.equal(await usage(db, 'ana'), null);
});

test('límite diario del alumno: mensaje amable y no llama a la IA', async () => {
  let calls = 0;
  const provider: AiProvider = { name: 'cuenta', stream: request => (calls++, fakeProvider().stream(request)) };
  const { db, deps } = await setup(provider);
  await db.prepare('INSERT INTO ai_usage (user_id, day, messages, neurons) VALUES (?, ?, ?, 0)').bind('ana', DAY, AI_LIMITS.studentDailyMessages).run();
  const response = await handleAi(post({ action: 'chat', message: 'Hola' }), 'ana', deps);
  assert.equal(response.status, 429);
  assert.deepEqual(await json(response), { error: LIMIT_MESSAGES.student, limit: true });
  assert.equal(calls, 0);
  // Otro alumno sí puede.
  assert.equal((await handleAi(post({ action: 'chat', message: 'Hola' }), 'luis', deps)).status, 200);
});

test('tope global del día: mensaje amable para todos', async () => {
  const { db, deps } = await setup();
  await db.prepare("INSERT INTO ai_usage (user_id, day, messages, neurons) VALUES ('*', ?, 0, ?)").bind(DAY, AI_LIMITS.globalDailyNeurons).run();
  const response = await handleAi(post({ action: 'exercise', subject: 'biologia', exerciseId: OFFICIAL, mode: 'explain', history: [] }), 'ana', deps);
  assert.equal(response.status, 429);
  assert.deepEqual(await json(response), { error: LIMIT_MESSAGES.global, limit: true });
  assert.equal((await usage(db, 'ana'))?.messages ?? 0, 0);
});

test('chat: crea la conversación, sabe las asignaturas del alumno y guarda las dos partes', async () => {
  const { db, deps, settled } = await setup();
  const save = 'INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?)';
  await db.prepare(save).bind('ana', 'bach_track', 'ciencias').run();
  await db
    .prepare(save)
    .bind('ana', 'selected_subjects', JSON.stringify(['matematicas', 'quimica']))
    .run();
  const list = await events(await handleAi(post({ action: 'chat', message: '¿Cómo ajusto una reacción redox?' }), 'ana', deps));
  await settled();
  const start = list[0];
  assert.equal(start.type, 'start');
  assert.ok(start.type === 'start' && start.conversationId && start.title === '¿Cómo ajusto una reacción redox?');
  assert.match(answer(list), /Matemáticas II, Química/);
  const id = start.type === 'start' ? start.conversationId! : '';
  const read = await json(handleAi(get('?conversation=' + id), 'ana', deps));
  assert.deepEqual(
    read.conversation.messages.map((m: { role: string }) => m.role),
    ['user', 'assistant'],
  );
  assert.equal(read.conversation.messages[1].content, answer(list));
});

test('chat: seguir una conversación le pasa el historial a la IA', async () => {
  const seen: number[] = [];
  const provider: AiProvider = { name: 'mira', stream: request => (seen.push(request.messages.length), fakeProvider().stream(request)) };
  const { deps, settled } = await setup(provider);
  const first = await events(await handleAi(post({ action: 'chat', message: 'Primera' }), 'ana', deps));
  await settled();
  const id = first[0].type === 'start' ? first[0].conversationId : undefined;
  const second = await events(await handleAi(post({ action: 'chat', conversationId: id, message: 'Segunda' }), 'ana', deps));
  await settled();
  assert.equal(second[0].type === 'start' && second[0].conversationId, id);
  // sistema + pregunta; después sistema + pregunta + respuesta + pregunta.
  assert.deepEqual(seen, [2, 4]);
  const read = await json(handleAi(get('?conversation=' + id), 'ana', deps));
  assert.equal(read.conversation.messages.length, 4);
});

test('si la IA falla sin responder: aviso, no gasta la pregunta y no deja la conversación a medias', async () => {
  const { db, deps, settled } = await setup();
  const list = await events(await handleAi(post({ action: 'chat', message: 'Prueba #fallo' }), 'ana', deps));
  await settled();
  assert.equal(list.at(-1)?.type, 'error');
  assert.equal((await usage(db, 'ana'))?.messages, 0);
  assert.equal((await usage(db, '*'))?.neurons, 0);
  const listed = await json(handleAi(get(), 'ana', deps));
  assert.deepEqual(listed.conversations, []);
  assert.equal(listed.remaining, AI_LIMITS.studentDailyMessages);
});

test('si la IA se corta a medias: guarda lo que llegó con un aviso', async () => {
  const { deps, settled } = await setup(scripted([{ type: 'text', text: 'Empiezo bien' }], true));
  const list = await events(await handleAi(post({ action: 'chat', message: 'Hola' }), 'ana', deps));
  await settled();
  assert.deepEqual(list.at(-1), { type: 'done', cut: true });
  assert.match(answer(list), /^Empiezo bien\n\n_.+_$/);
  const id = list[0].type === 'start' ? list[0].conversationId : '';
  const read = await json(handleAi(get('?conversation=' + id), 'ana', deps));
  assert.equal(read.conversation.messages[1].content, answer(list));
});

test('respuesta demasiado larga: avisa de que se ha cortado', async () => {
  const { deps } = await setup(scripted([{ type: 'text', text: 'Mucho texto' }, { type: 'cut' }]));
  const list = await events(await handleAi(post({ action: 'chat', message: 'Hola' }), 'ana', deps));
  assert.deepEqual(list.at(-1), { type: 'done', cut: true });
  assert.match(answer(list), /^Mucho texto\n\n_.+_$/);
});

test('las neuronas que dice la IA son las que se apuntan', async () => {
  const { db, deps, settled } = await setup(
    scripted([
      { type: 'text', text: 'Hola' },
      { type: 'usage', usage: { promptTokens: 10, completionTokens: 5, neurons: 12.5 } },
    ]),
  );
  await events(await handleAi(post({ action: 'chat', message: 'Hola' }), 'ana', deps));
  await settled();
  assert.equal((await usage(db, 'ana'))?.neurons, 12.5);
  assert.equal((await usage(db, '*'))?.neurons, 12.5);
});

test('lista de conversaciones y preguntas que quedan; nadie lee las de otro', async () => {
  const { deps, settled } = await setup();
  const list = await events(await handleAi(post({ action: 'chat', message: 'Hola' }), 'ana', deps));
  await settled();
  const id = list[0].type === 'start' ? list[0].conversationId : '';
  const mine = await json(handleAi(get(), 'ana', deps));
  assert.equal(mine.conversations.length, 1);
  assert.equal(mine.remaining, AI_LIMITS.studentDailyMessages - 1);
  assert.equal(mine.limit, AI_LIMITS.studentDailyMessages);
  assert.deepEqual((await json(handleAi(get(), 'luis', deps))).conversations, []);
  assert.equal((await handleAi(get('?conversation=' + id), 'luis', deps)).status, 404);
});

test('borrar una conversación o todas (solo las tuyas)', async () => {
  const { deps, settled } = await setup();
  for (const [user, message] of [
    ['ana', 'Una'],
    ['ana', 'Dos'],
    ['luis', 'De Luis'],
  ]) {
    await events(await handleAi(post({ action: 'chat', message }), user, deps));
  }
  await settled();
  const listed = async (user: string) => (await json(handleAi(get(), user, deps))).conversations as { id: string; title: string }[];
  const two = (await listed('ana')).find(c => c.title === 'Dos')!;
  assert.equal((await handleAi(post({ action: 'delete', id: two.id }), 'ana', deps)).status, 200);
  assert.deepEqual(
    (await listed('ana')).map(c => c.title),
    ['Una'],
  );
  assert.equal((await handleAi(post({ action: 'delete_all' }), 'ana', deps)).status, 200);
  assert.deepEqual(await listed('ana'), []);
  assert.equal((await listed('luis')).length, 1);
});

test('demasiadas conversaciones: mensaje claro y no gasta', async () => {
  const { db, deps } = await setup();
  for (let i = 0; i < AI_LIMITS.conversationsPerStudent; i++) {
    await db
      .prepare("INSERT INTO ai_conversations (user_id, id, title, created_at, updated_at) VALUES ('ana', ?, 'x', '2027-01-01', '2027-01-01')")
      .bind('c' + i)
      .run();
  }
  const response = await handleAi(post({ action: 'chat', message: 'Hola' }), 'ana', deps);
  assert.equal(response.status, 400);
  assert.match((await json(response)).error, /Borra alguna/);
  assert.equal((await usage(db, 'ana'))?.messages ?? 0, 0);
});

test('peticiones no válidas', async () => {
  const { deps } = await setup();
  assert.equal((await handleAi(post({ action: 'chat', message: 'Hola' }, 'https://otra.web'), 'ana', deps)).status, 403);
  assert.equal((await handleAi(post('{no es json'), 'ana', deps)).status, 400);
  assert.equal((await handleAi(post({ action: 'chat', message: 'x'.repeat(AI_LIMITS.messageChars + 1) }), 'ana', deps)).status, 400);
  assert.equal((await handleAi(post({ action: 'otra' }), 'ana', deps)).status, 400);
  // Más de 30 KB, aunque no diga su tamaño.
  const big = new Request(ORIGIN + '/api/ai', {
    method: 'POST',
    headers: { origin: ORIGIN },
    body: JSON.stringify({ action: 'chat', message: 'x'.repeat(40_000) }),
  });
  assert.equal((await handleAi(big, 'ana', deps)).status, 413);
  assert.equal((await handleAi(new Request(ORIGIN + '/api/ai', { method: 'PUT' }), 'ana', deps)).status, 405);
});

test('sin IA configurada: aviso y no gasta', async () => {
  const { db, deps } = await setup(null);
  const response = await handleAi(post({ action: 'chat', message: 'Hola' }), 'ana', deps);
  assert.equal(response.status, 503);
  assert.equal(await usage(db, 'ana'), null);
});

test('elegir proveedor: falso con AI_PROVIDER=fake, Workers AI con el binding, si no ninguno', () => {
  const binding = { run: async () => null };
  assert.equal(chooseProvider({ AI_PROVIDER: 'fake', AI: binding })?.name, 'fake');
  assert.equal(chooseProvider({ AI: binding })?.name, 'workers-ai');
  assert.equal(chooseProvider({}), null);
});

// Una foto JPEG pequeña y otra de unos 300 KB (más que los 30 KB del resto de peticiones).
const PHOTO =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=';
const BIG_PHOTO = 'data:image/jpeg;base64,/9j/' + 'A'.repeat(300_000);

/** Proveedor falso que apunta lo que recibe. */
function watching() {
  const seen: AiRequest[] = [];
  const provider: AiProvider = { name: 'mira', stream: request => (seen.push(request), fakeProvider().stream(request)) };
  return { seen, provider };
}
const isDescribe = (request: AiRequest) => JSON.stringify(request.messages).includes(MARKERS.describe);
const images = (request: AiRequest) => request.messages.flatMap(m => (typeof m.content === 'string' ? [] : m.content.filter(p => p.type === 'image_url')));

test('chat con foto: la foto llega a la IA, gasta una foto del cupo (no preguntas) y en el historial queda una descripción', async () => {
  const { seen, provider } = watching();
  const { db, deps, settled } = await setup(provider);
  const list = await events(await handleAi(post({ action: 'chat', message: '¿Cómo empiezo?', photo: BIG_PHOTO }), 'ana', deps));
  await settled();
  assert.deepEqual(list[0].type === 'start' && list[0].remaining, AI_LIMITS.studentDailyMessages);
  assert.deepEqual(list[0].type === 'start' && list[0].photos, AI_LIMITS.photo.dailyLimit - 1);
  assert.equal(list.at(-1)?.type, 'done');
  assert.match(answer(list), /He recibido 1 imagen/);
  const main = seen.find(request => !isDescribe(request))!;
  assert.deepEqual(images(main), [{ type: 'image_url', image_url: { url: BIG_PHOTO } }]);
  assert.ok(JSON.stringify(main.messages[0]).includes('datos personales'));
  const describe = seen.find(isDescribe)!;
  assert.equal(images(describe).length, 1);
  assert.equal((await usage(db, 'ana'))?.messages, 0);
  assert.equal(await photosUsed(db, 'ana'), 1);
  const id = list[0].type === 'start' ? list[0].conversationId : '';
  const read = await json(handleAi(get('?conversation=' + id), 'ana', deps));
  assert.equal(read.conversation.messages[0].content, `[Foto: ${FAKE_DESCRIPTION}]\n\n¿Cómo empiezo?`);
  assert.equal(read.conversation.title, '¿Cómo empiezo?');
  const stored = await db.prepare("SELECT COUNT(*) AS n FROM ai_messages WHERE content LIKE '%base64%'").first<number>('n');
  assert.equal(stored, 0, 'la foto no se guarda');
  // Las neuronas de la descripción también cuentan.
  assert.ok((await usage(db, '*'))!.neurons > 0);
});

test('foto sin texto: la conversación se llama como la descripción', async () => {
  const { deps, settled } = await setup();
  const list = await events(await handleAi(post({ action: 'chat', message: '', photo: PHOTO }), 'ana', deps));
  await settled();
  assert.equal(list[0].type === 'start' && list[0].title, 'Foto');
  assert.deepEqual(list.at(-1), { type: 'done', cut: false, title: `Foto: ${FAKE_DESCRIPTION}` });
  const listed = await json(handleAi(get(), 'ana', deps));
  assert.equal(listed.conversations[0].title, `Foto: ${FAKE_DESCRIPTION}`);
});

test('si no se puede describir la foto, se guarda la nota sin descripción', async () => {
  const provider: AiProvider = {
    name: 'sin-descripcion',
    stream: request => {
      if (isDescribe(request)) throw new Error('No describe');
      return fakeProvider().stream(request);
    },
  };
  const { deps, settled } = await setup(provider);
  const list = await events(await handleAi(post({ action: 'chat', message: 'Hola', photo: PHOTO }), 'ana', deps));
  await settled();
  assert.equal(list.at(-1)?.type, 'done');
  const id = list[0].type === 'start' ? list[0].conversationId : '';
  const read = await json(handleAi(get('?conversation=' + id), 'ana', deps));
  assert.equal(read.conversation.messages[0].content, '[Foto]\n\nHola');
});

test('con las fotos de hoy gastadas, la foto no entra: aviso claro, sin bloquear el chat', async () => {
  const { db, deps, settled } = await setup();
  await db.prepare('INSERT INTO ai_usage (user_id, day, messages, neurons, photos) VALUES (?, ?, 0, 0, ?)').bind('ana', DAY, AI_LIMITS.photo.dailyLimit).run();
  const response = await handleAi(post({ action: 'chat', message: 'Hola', photo: PHOTO }), 'ana', deps);
  assert.equal(response.status, 429);
  assert.deepEqual(await json(response), { error: LIMIT_MESSAGES.photo, limit: false });
  // Sin foto, sigue pudiendo preguntar.
  const list = await events(await handleAi(post({ action: 'chat', message: 'Hola' }), 'ana', deps));
  await settled();
  assert.equal(list.at(-1)?.type, 'done');
});

test('sin preguntas, todavía puede mandar fotos', async () => {
  const { db, deps, settled } = await setup();
  await db.prepare('INSERT INTO ai_usage (user_id, day, messages, neurons) VALUES (?, ?, ?, 0)').bind('ana', DAY, AI_LIMITS.studentDailyMessages).run();
  const list = await events(await handleAi(post({ action: 'chat', message: 'Mira', photo: PHOTO }), 'ana', deps));
  await settled();
  assert.equal(list.at(-1)?.type, 'done');
  assert.equal(await photosUsed(db, 'ana'), 1);
});

test('si la IA falla con una foto: no gasta la foto ni deja la conversación', async () => {
  const { db, deps, settled } = await setup();
  const list = await events(await handleAi(post({ action: 'chat', message: 'Prueba #fallo', photo: PHOTO }), 'ana', deps));
  await settled();
  assert.equal(list.at(-1)?.type, 'error');
  assert.equal((await usage(db, 'ana'))?.messages, 0);
  assert.equal(await photosUsed(db, 'ana'), 0);
  assert.deepEqual((await json(handleAi(get(), 'ana', deps))).conversations, []);
});

test('fotos no válidas o demasiado grandes, y el resto de peticiones siguen con 30 KB', async () => {
  const { db, deps } = await setup();
  const send = (body: unknown) => handleAi(post(body), 'ana', deps);
  assert.equal((await send({ action: 'chat', message: 'Hola', photo: 'data:image/png;base64,iVBORw0KGgo=' })).status, 400);
  const huge = 'data:image/jpeg;base64,/9j/' + 'A'.repeat(AI_LIMITS.photo.maxChars);
  assert.ok([400, 413].includes((await send({ action: 'chat', message: 'Hola', photo: huge })).status));
  // La foto solo vale en el chat.
  assert.equal((await send({ action: 'exercise', subject: 'biologia', exerciseId: OFFICIAL, mode: 'explain', photo: PHOTO })).status, 400);
  // Con foto, el resto de la petición tampoco puede pasar de 30 KB.
  assert.equal((await send({ action: 'chat', message: 'x'.repeat(40_000), photo: PHOTO })).status, 413);
  assert.equal(await usage(db, 'ana'), null);
});

// ---------- Herramientas en el Profesor IA ----------

/** Guarda lo que se le pide a la IA (para comprobar las vueltas y las herramientas). */
function recording(inner: AiProvider = fakeProvider()) {
  const requests: AiRequest[] = [];
  const provider: AiProvider = { name: 'graba', stream: request => (requests.push(structuredClone(request)), inner.stream(request)) };
  return { provider, requests };
}
const realData = async (subject: string) => JSON.parse(await readFile(new URL(`./pau-data/${subject}.json`, WEB), 'utf8')) as PauSubjectData;
const cardsOf = (list: StreamEvent[]) => list.flatMap(event => (event.type === 'cards' ? [event.cards] : [])).at(-1) ?? [];

test('«dame un ejercicio de integrales»: busca en la Biblioteca, salen tarjetas reales y cuenta como 2 preguntas', async () => {
  const { provider, requests } = recording();
  const { db, deps, settled } = await setup(provider);
  const list = await events(await handleAi(post({ action: 'chat', message: 'Dame un ejercicio de integrales' }), 'ana', deps));
  await settled();
  const tool = list.find(event => event.type === 'tool');
  assert.deepEqual(tool, { type: 'tool', name: 'buscar_ejercicios', remaining: AI_LIMITS.studentDailyMessages - 1 - AI_LIMITS.tools.cost });
  const cards = cardsOf(list);
  const data = await realData('matematicas');
  assert.ok(cards.length >= 1 && cards.length <= 3);
  for (const card of cards) {
    const exercise = data.exercises.find(e => e.id === card.id);
    assert.ok(exercise && exercise.topics.some(topic => /integral/i.test(topic)), card.id);
  }
  assert.match(answer(list), /He encontrado/);
  assert.equal(list.at(-1)?.type, 'done');
  // Dos vueltas: la primera con herramientas pide buscar; la segunda responde con el resultado.
  assert.equal(requests.length, 2);
  assert.ok(requests[0].tools?.some(t => t.function.name === 'buscar_ejercicios'));
  assert.ok(requests[1].messages.some(message => message.role === 'tool'));
  assert.equal((await usage(db, 'ana'))?.messages, 1 + AI_LIMITS.tools.cost);
  // Las tarjetas se guardan con la respuesta.
  const start = list[0] as Extract<StreamEvent, { type: 'start' }>;
  const saved = await json(handleAi(get('?conversation=' + start.conversationId), 'ana', deps));
  assert.deepEqual(saved.conversation.messages[1].cards, cards);
});

test('«dame otro»: no repite los ejercicios que ya salieron en la conversación', async () => {
  const { deps, settled } = await setup();
  const first = await events(await handleAi(post({ action: 'chat', message: 'Dame un ejercicio de integrales' }), 'ana', deps));
  await settled();
  const conversationId = (first[0] as Extract<StreamEvent, { type: 'start' }>).conversationId;
  const second = await events(await handleAi(post({ action: 'chat', conversationId, message: 'Dame otro ejercicio de integrales' }), 'ana', deps));
  await settled();
  const before = new Set(cardsOf(first).map(card => card.id));
  assert.ok(cardsOf(second).length > 0);
  for (const card of cardsOf(second)) assert.ok(!before.has(card.id), 'repite ' + card.id);
});

test('«¿qué temas caen más en Biología?»: cuenta los temas de los exámenes reales', async () => {
  const { deps } = await setup();
  const list = await events(await handleAi(post({ action: 'chat', message: '¿Qué temas caen más en Biología?' }), 'ana', deps));
  assert.deepEqual(
    list.filter(event => event.type === 'tool').map(event => (event as { name: string }).name),
    ['temas_frecuentes'],
  );
  // Los mismos números que «Qué cae más» de la Biblioteca: solo exámenes reales (sin modelos).
  const { frequency } = await realData('biologia');
  const top = frequency!.topics.find(t => !t.generic)!;
  assert.ok(answer(list).includes(`(${frequency!.exams} exámenes,`), answer(list));
  assert.ok(answer(list).includes(`**${top.topic}**: en ${top.exams} exámenes`), answer(list));
  assert.deepEqual(cardsOf(list), []);
});

test('«llevo mal Química, ¿qué practico?»: mira su progreso y le propone ejercicios (primero los de repetir)', async () => {
  const { db, deps } = await setup();
  const review = 'quimica-2024-ordinaria-original-3';
  await db.prepare("INSERT INTO progress (user_id, id, status, updated_at) VALUES ('ana', ?, 'review', '2027-01-01')").bind(review).run();
  const list = await events(await handleAi(post({ action: 'chat', message: 'Llevo mal Química, ¿qué practico?' }), 'ana', deps));
  assert.equal((list.find(event => event.type === 'tool') as { name: string }).name, 'mi_progreso');
  const cards = cardsOf(list);
  assert.equal(cards[0].id, review);
  assert.ok(cards.length <= 3);
  assert.match(answer(list), /tienes 1 para repetir/);
});

test('si solo le queda una pregunta: no hay herramientas, se le dice a la IA y cuenta 1', async () => {
  const { provider, requests } = recording();
  const { db, deps } = await setup(provider);
  await db
    .prepare('INSERT INTO ai_usage (user_id, day, messages, neurons) VALUES (?, ?, ?, 0)')
    .bind('ana', DAY, AI_LIMITS.studentDailyMessages - 1)
    .run();
  const list = await events(await handleAi(post({ action: 'chat', message: 'Dame un ejercicio de integrales' }), 'ana', deps));
  assert.ok(!list.some(event => event.type === 'tool'));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].tools, undefined);
  assert.ok(String(requests[0].messages[0].content).includes(NO_TOOLS));
  assert.equal((await usage(db, 'ana'))?.messages, AI_LIMITS.studentDailyMessages);
});

test('como mucho AI_LIMITS.tools.maxRounds vueltas con herramientas; después tiene que responder', async () => {
  const requests: AiRequest[] = [];
  const greedy: AiProvider = {
    name: 'insistente',
    async *stream(request) {
      requests.push(request);
      if (request.tools) yield { type: 'tool_call', call: { id: 'c' + requests.length, name: 'temas_frecuentes', arguments: '{"asignatura":"fisica"}' } };
      else yield { type: 'text', text: 'Ya con los datos: lo que más cae es Óptica.' };
      yield { type: 'usage', usage: { promptTokens: 100, completionTokens: 10 } };
    },
  };
  const { db, deps, settled } = await setup(greedy);
  const list = await events(await handleAi(post({ action: 'chat', message: 'Temas' }), 'ana', deps));
  await settled();
  assert.equal(requests.length, AI_LIMITS.tools.maxRounds + 1);
  assert.equal(requests.at(-1)!.tools, undefined);
  assert.match(answer(list), /Ya con los datos/);
  // Varias vueltas cuentan una vez.
  assert.equal((await usage(db, 'ana'))?.messages, 1 + AI_LIMITS.tools.cost);
});

test('si la IA falla después de consultar herramientas: no gasta nada ni deja la conversación', async () => {
  let round = 0;
  const flaky: AiProvider = {
    name: 'se-cae',
    async *stream() {
      round++;
      if (round === 1) {
        yield { type: 'tool_call', call: { id: 'c1', name: 'buscar_ejercicios', arguments: '{"asignatura":"matematicas","tema":"integrales"}' } };
        return;
      }
      throw new Error('Se ha caído');
    },
  };
  const { db, deps, settled } = await setup(flaky);
  const list = await events(await handleAi(post({ action: 'chat', message: 'Dame integrales' }), 'ana', deps));
  await settled();
  assert.equal(list.at(-1)?.type, 'error');
  assert.equal((await usage(db, 'ana'))?.messages, 0);
  assert.deepEqual((await json(handleAi(get(), 'ana', deps))).conversations, []);
});

test('«Seguir en el chat»: crea la conversación del ejercicio sin gastar, y la IA lo tiene delante', async () => {
  const { provider, requests } = recording();
  const { db, deps, settled } = await setup(provider);
  const history = [
    { role: 'user', content: 'Explícame este ejercicio paso a paso.' },
    { role: 'assistant', content: 'Primero, mira el dibujo.' },
  ];
  const created = await json(handleAi(post({ action: 'exercise_chat', subject: 'biologia', exerciseId: OFFICIAL, history }), 'ana', deps));
  assert.ok(created.conversationId);
  assert.equal(await usage(db, 'ana'), null);
  const saved = await json(handleAi(get('?conversation=' + created.conversationId), 'ana', deps));
  assert.equal(saved.conversation.exercise.id, OFFICIAL);
  assert.equal(saved.conversation.exercise.subject, 'biologia');
  assert.deepEqual(saved.conversation.messages, history);

  const list = await events(await handleAi(post({ action: 'chat', conversationId: created.conversationId, message: '¿Y el apartado b?' }), 'ana', deps));
  await settled();
  assert.equal(list.at(-1)?.type, 'done');
  const first = requests[0].messages[1];
  assert.ok(Array.isArray(first.content));
  const text = (first.content as { type: string; text?: string }[]).map(part => part.text ?? '').join('');
  assert.ok(text.includes(MARKERS.exercise) && text.includes(MARKERS.official));
  assert.match(answer(list), /¿Y el apartado b\?/);

  const missing = await handleAi(post({ action: 'exercise_chat', subject: 'biologia', exerciseId: 'no-existe', history: [] }), 'ana', deps);
  assert.equal(missing.status, 404);
});

// ---------- Añadir a la Agenda por voz ----------

/** Audio de prueba: `size` bytes y, si se da, lo que «dice» (el proveedor falso lo lee tras «#dicho:»). */
const audio = (said?: string, size = 8000) => Buffer.concat([Buffer.alloc(size, 7), Buffer.from(said ? '#dicho:' + said : '')]).toString('base64');

async function withSubjects(db: D1Database, user: string, values: Record<string, string>) {
  for (const [key, value] of Object.entries(values)) {
    await db.prepare('INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?)').bind(user, key, value).run();
  }
}

test('voz: el audio pasa a una lista de exámenes y tareas con fechas en hora de Madrid, y gasta una pregunta', async () => {
  const { db, deps } = await setup();
  await withSubjects(db, 'ana', { bach_track: 'ciencias', selected_subjects: JSON.stringify(['quimica', 'biologia', 'matematicas']) });
  // 10 de enero de 2027, domingo.
  const result = await json(handleAi(post({ action: 'voice', audio: audio() }), 'ana', deps));
  assert.match(result.transcript, /examen de Química/);
  assert.deepEqual(result.items, [
    { kind: 'exam', title: 'Examen de Química', subject: 'quimica', date: '2027-01-11', time: '09:00', dateSure: true },
    { kind: 'task', title: 'Entregar el trabajo de Biología', subject: 'biologia', date: '2027-01-14', time: '', dateSure: true },
  ]);
  assert.equal(result.remaining, AI_LIMITS.studentDailyMessages - 1);
  const used = await usage(db, 'ana');
  assert.equal(used?.messages, 1);
  assert.ok(used!.neurons > 0 && used!.neurons < AI_LIMITS.reserveNeurons, 'la reserva se cambia por lo gastado');
  const saved = await db.prepare('SELECT COUNT(*) AS n FROM entries').first<number>('n');
  assert.equal(saved, 0, 'no se guarda nada sin confirmar');
});

test('voz: en 1.º salen las asignaturas de 1.º', async () => {
  const { db, deps } = await setup();
  await withSubjects(db, 'ana', { bach_track: 'ciencias', course: '1', first_year_subjects: JSON.stringify(['biologia-1', 'fisica-quimica-1']) });
  const result = await json(handleAi(post({ action: 'voice', audio: audio('El viernes examen de Biología.') }), 'ana', deps));
  assert.equal(result.items[0].subject, 'biologia-1');
  assert.equal(result.items[0].date, '2027-01-15');
});

test('voz: si no se oye nada, lo dice y la pregunta cuenta', async () => {
  const { db, deps } = await setup();
  const response = await handleAi(post({ action: 'voice', audio: audio(undefined, 500) }), 'ana', deps);
  assert.equal(response.status, 422);
  assert.match(((await response.json()) as any).error, /No te he entendido/);
  assert.equal((await usage(db, 'ana'))?.messages, 1);
});

test('voz: si lo dicho no tiene exámenes ni tareas, lo dice', async () => {
  const { deps } = await setup();
  const response = await handleAi(post({ action: 'voice', audio: audio('Hola, ¿qué tal estás?') }), 'ana', deps);
  assert.equal(response.status, 422);
  const result: any = await response.json();
  assert.match(result.error, /No he encontrado exámenes ni tareas/);
  assert.equal(result.transcript, 'Hola, ¿qué tal estás?');
});

test('voz: si falla la IA, la pregunta no cuenta pero lo gastado se apunta', async () => {
  const { db, deps } = await setup();
  const response = await handleAi(post({ action: 'voice', audio: audio('Mañana examen #fallo') }), 'ana', deps);
  assert.equal(response.status, 502);
  assert.match(((await response.json()) as any).error, /esta vez no cuenta/);
  const used = await usage(db, 'ana');
  assert.equal(used?.messages, 0);
  assert.ok(used!.neurons > 0, 'la transcripción se ha gastado');
});

test('voz: audio demasiado grande, roto o sin IA de voz', async () => {
  const { deps } = await setup();
  const big = await handleAi(post({ action: 'voice', audio: 'A'.repeat(AI_LIMITS.voice.maxChars + 4) }), 'ana', deps);
  assert.equal(big.status, 400);
  assert.match(((await big.json()) as any).error, /demasiado larga/);
  const broken = await handleAi(post({ action: 'voice', audio: 'no es base64!' }), 'ana', deps);
  assert.equal(broken.status, 400);
  assert.match(((await broken.json()) as any).error, /Vuelve a grabar/);
  const extra = await handleAi(post({ action: 'voice', audio: audio(), x: 'a'.repeat(31_000) }), 'ana', deps);
  assert.equal(extra.status, 413, 'solo el audio puede pasar de 30 KB');
  const textOnly: AiProvider = { name: 'sin voz', stream: fakeProvider().stream };
  const { deps: noSpeech } = await setup(textOnly);
  assert.equal((await handleAi(post({ action: 'voice', audio: audio() }), 'ana', noSpeech)).status, 503);
});

test('voz: con las preguntas de hoy gastadas no se graba', async () => {
  const { db, deps } = await setup();
  await db.prepare('INSERT INTO ai_usage (user_id, day, messages, neurons) VALUES (?, ?, ?, 0)').bind('ana', DAY, AI_LIMITS.studentDailyMessages).run();
  const response = await handleAi(post({ action: 'voice', audio: audio() }), 'ana', deps);
  assert.equal(response.status, 429);
  assert.equal(((await response.json()) as any).error, LIMIT_MESSAGES.student);
});

// ---------- Límites cambiados desde /admin ----------

test('los límites guardados en D1 cuentan sin tocar código', async () => {
  const { db, deps, settled } = await setup();
  await saveLimits(db, { studentDailyMessages: 2, photoDailyLimit: 1 }, NOW);
  const listed = await json(handleAi(get(), 'ana', deps));
  assert.equal(listed.remaining, 2);
  assert.equal(listed.limit, 2);
  assert.deepEqual(listed.photos, { remaining: 1, limit: 1 });
  const first = await events(await handleAi(post({ action: 'chat', message: 'Hola' }), 'ana', deps));
  await settled();
  assert.deepEqual(first[0].type === 'start' && first[0].remaining, 1);
  await events(await handleAi(post({ action: 'chat', message: 'Hola' }), 'ana', deps));
  await settled();
  const blocked = await handleAi(post({ action: 'chat', message: 'Hola' }), 'ana', deps);
  assert.equal(blocked.status, 429);
});

// ---------- Dictar en los chats ----------

test('dictar: el audio pasa a texto, gasta una pregunta, no se guarda nada y no usa el modelo de texto', async () => {
  const { seen, provider } = watching();
  const speaking: AiProvider = { ...provider, transcribe: fakeProvider().transcribe };
  const { db, deps } = await setup(speaking);
  const result = await json(handleAi(post({ action: 'dictate', audio: audio('¿Cómo se calcula el pH de un tampón?') }), 'ana', deps));
  assert.deepEqual(result, { text: '¿Cómo se calcula el pH de un tampón?', remaining: AI_LIMITS.studentDailyMessages - 1 });
  assert.equal(seen.length, 0, 'solo se pasa a texto');
  const used = await usage(db, 'ana');
  assert.equal(used?.messages, 1);
  assert.ok(used!.neurons > 0 && used!.neurons < AI_LIMITS.reserveNeurons);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM ai_messages').first<number>('n'), 0);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM ai_conversations').first<number>('n'), 0);
});

test('dictar: si no se oye nada, lo dice y cuenta; si falla la IA, no cuenta', async () => {
  const { db, deps } = await setup();
  const empty = await handleAi(post({ action: 'dictate', audio: audio(undefined, 500) }), 'ana', deps);
  assert.equal(empty.status, 422);
  assert.match(((await empty.json()) as any).error, /No te he entendido/);
  assert.equal((await usage(db, 'ana'))?.messages, 1);
  const failing: AiProvider = {
    name: 'voz rota',
    stream: fakeProvider().stream,
    transcribe: async () => {
      throw new Error('caída');
    },
  };
  const { db: db2, deps: deps2 } = await setup(failing);
  const broken = await handleAi(post({ action: 'dictate', audio: audio('Hola') }), 'ana', deps2);
  assert.equal(broken.status, 502);
  assert.match(((await broken.json()) as any).error, /esta vez no cuenta/);
  assert.equal((await usage(db2, 'ana'))?.messages, 0);
});

test('dictar: con las preguntas de hoy gastadas no se graba, y el audio tiene su propio límite', async () => {
  const { db, deps } = await setup();
  const big = await handleAi(post({ action: 'dictate', audio: 'A'.repeat(AI_LIMITS.voice.maxChars + 4) }), 'ana', deps);
  assert.equal(big.status, 400);
  await db.prepare('INSERT INTO ai_usage (user_id, day, messages, neurons) VALUES (?, ?, ?, 0)').bind('ana', DAY, AI_LIMITS.studentDailyMessages).run();
  const response = await handleAi(post({ action: 'dictate', audio: audio('Hola') }), 'ana', deps);
  assert.equal(response.status, 429);
  assert.deepEqual(await response.json(), { error: LIMIT_MESSAGES.student, limit: true });
});
