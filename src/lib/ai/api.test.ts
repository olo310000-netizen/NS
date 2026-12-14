import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { migrate } from '../migrations.ts';
import { schemaSql, testDb } from '../test-d1.ts';
import { chooseProvider, handleAi, type AiDeps } from './api.ts';
import { AI_LIMITS } from './config.ts';
import type { AssetFetcher } from './exercise.ts';
import { fakeProvider } from './fake.ts';
import type { AiEvent, AiProvider } from './provider.ts';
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
  new Request(ORIGIN + '/api/ai', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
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
  const response = await handleAi(post({ action: 'exercise', subject: 'biologia', exerciseId: OFFICIAL, mode: 'ask', question: '  ', history: [] }), 'ana', deps);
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
  await db.prepare(save).bind('ana', 'selected_subjects', JSON.stringify(['matematicas', 'quimica'])).run();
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
  const { db, deps, settled } = await setup(scripted([{ type: 'text', text: 'Hola' }, { type: 'usage', usage: { promptTokens: 10, completionTokens: 5, neurons: 12.5 } }]));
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
    await db.prepare("INSERT INTO ai_conversations VALUES ('ana', ?, 'x', '2027-01-01', '2027-01-01')").bind('c' + i).run();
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
  const big = new Request(ORIGIN + '/api/ai', { method: 'POST', headers: { origin: ORIGIN }, body: JSON.stringify({ action: 'chat', message: 'x'.repeat(40_000) }) });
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
