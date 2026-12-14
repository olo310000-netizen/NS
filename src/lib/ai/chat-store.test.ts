import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChatError, createExerciseConversation, deleteAllConversations, deleteConversation, listConversations, readConversation, saveAnswer, startTurn, undoTurn } from './chat-store.ts';
import { migrate } from '../migrations.ts';
import { schemaSql, testDb } from '../test-d1.ts';

async function db() {
  const d = testDb();
  await migrate(d, schemaSql());
  return d;
}
const limits = { conversationsPerStudent: 2, messagesPerConversation: 4 };
const at = (minute: number) => new Date(Date.UTC(2027, 2, 1, 10, minute));

test('la primera pregunta crea la conversación con su título', async () => {
  const d = await db();
  const turn = await startTurn(d, 'ana', undefined, '  ¿Cómo se calcula\nel pH de un ácido fuerte? Explícamelo con un ejemplo, por favor  ', at(0), limits);
  assert.equal(turn.created, true);
  assert.deepEqual(turn.history, []);
  assert.equal(turn.title, '¿Cómo se calcula el pH de un ácido fuerte? Explícamelo con…');
  const list = await listConversations(d, 'ana');
  assert.deepEqual(list.map(c => c.title), [turn.title]);
});

test('las siguientes preguntas llevan el historial y guardan la respuesta', async () => {
  const d = await db();
  const first = await startTurn(d, 'ana', undefined, 'Hola', at(0), limits);
  await saveAnswer(d, 'ana', first.conversationId, '¡Hola! ¿En qué te ayudo?', at(1));
  const second = await startTurn(d, 'ana', first.conversationId, 'Derivadas', at(2), limits);
  assert.equal(second.created, false);
  assert.deepEqual(second.history, [
    { role: 'user', content: 'Hola' },
    { role: 'assistant', content: '¡Hola! ¿En qué te ayudo?' },
  ]);
  const read = await readConversation(d, 'ana', first.conversationId);
  assert.deepEqual(
    read?.messages.map(m => m.content),
    ['Hola', '¡Hola! ¿En qué te ayudo?', 'Derivadas'],
  );
});

test('cada alumno solo ve y borra sus conversaciones', async () => {
  const d = await db();
  const ana = await startTurn(d, 'ana', undefined, 'Hola', at(0), limits);
  assert.equal(await readConversation(d, 'luis', ana.conversationId), null);
  await assert.rejects(startTurn(d, 'luis', ana.conversationId, 'Hola', at(1), limits), ChatError);
  await deleteConversation(d, 'luis', ana.conversationId);
  assert.equal((await listConversations(d, 'ana')).length, 1);
});

test('límite de conversaciones: no se borra nada, se pide borrar alguna', async () => {
  const d = await db();
  await startTurn(d, 'ana', undefined, 'Una', at(0), limits);
  await startTurn(d, 'ana', undefined, 'Dos', at(1), limits);
  await assert.rejects(startTurn(d, 'ana', undefined, 'Tres', at(2), limits), /Borra alguna/);
  assert.equal((await listConversations(d, 'ana')).length, 2);
});

test('límite de mensajes por conversación', async () => {
  const d = await db();
  const c = await startTurn(d, 'ana', undefined, '1', at(0), limits);
  await saveAnswer(d, 'ana', c.conversationId, '2', at(1));
  await startTurn(d, 'ana', c.conversationId, '3', at(2), limits);
  await saveAnswer(d, 'ana', c.conversationId, '4', at(3));
  await assert.rejects(startTurn(d, 'ana', c.conversationId, '5', at(4), limits), /Empieza otra/);
});

test('si la IA falla, se quita la pregunta (y la conversación si era nueva)', async () => {
  const d = await db();
  const c = await startTurn(d, 'ana', undefined, 'Hola', at(0), limits);
  await undoTurn(d, 'ana', c);
  assert.equal((await listConversations(d, 'ana')).length, 0);
  const kept = await startTurn(d, 'ana', undefined, 'Hola', at(1), limits);
  await saveAnswer(d, 'ana', kept.conversationId, 'Respuesta', at(2));
  const failed = await startTurn(d, 'ana', kept.conversationId, 'Otra', at(3), limits);
  await undoTurn(d, 'ana', failed);
  assert.deepEqual((await readConversation(d, 'ana', kept.conversationId))?.messages.map(m => m.content), ['Hola', 'Respuesta']);
});

test('la lista va de la más reciente a la más antigua', async () => {
  const d = await db();
  const old = await startTurn(d, 'ana', undefined, 'Vieja', at(0), limits);
  await startTurn(d, 'ana', undefined, 'Nueva', at(1), limits);
  await saveAnswer(d, 'ana', old.conversationId, 'Respuesta', at(5));
  assert.deepEqual((await listConversations(d, 'ana')).map(c => c.title), ['Vieja', 'Nueva']);
});

test('borrar todas deja vacío solo lo del alumno', async () => {
  const d = await db();
  await startTurn(d, 'ana', undefined, 'A', at(0), limits);
  await startTurn(d, 'ana', undefined, 'B', at(1), limits);
  await startTurn(d, 'luis', undefined, 'C', at(2), limits);
  await deleteAllConversations(d, 'ana');
  assert.equal((await listConversations(d, 'ana')).length, 0);
  assert.equal((await listConversations(d, 'luis')).length, 1);
  assert.equal(await d.prepare("SELECT COUNT(*) AS n FROM ai_messages WHERE user_id = 'ana'").first('n'), 0);
});

test('si la conversación se borra mientras la IA responde, la respuesta no se guarda', async () => {
  const base = await db();
  const turn = await startTurn(base, 'ana', undefined, 'Hola', at(1), limits);
  await deleteConversation(base, 'ana', turn.conversationId);
  await saveAnswer(base, 'ana', turn.conversationId, 'Respuesta tardía', at(2));
  const left = await base.prepare("SELECT COUNT(*) AS n FROM ai_messages WHERE user_id = 'ana'").first<number>('n');
  assert.equal(left, 0);
});

const CARD = { subject: 'quimica', id: 'quimica-2024-ordinaria-original-3', year: 2024, session: 'Ordinaria', number: 'A3', topic: 'Formulación', image: '/pau-practice/x.webp' };

test('las tarjetas se guardan con la respuesta y vuelven con el historial', async () => {
  const d = await db();
  const first = await startTurn(d, 'ana', undefined, 'Dame un ejercicio de formulación', at(0), limits);
  await saveAnswer(d, 'ana', first.conversationId, 'Aquí tienes uno.', at(1), [CARD]);
  const read = await readConversation(d, 'ana', first.conversationId);
  assert.deepEqual(read?.messages.at(-1), { role: 'assistant', content: 'Aquí tienes uno.', cards: [CARD] });
  assert.deepEqual(read?.messages[0], { role: 'user', content: 'Dame un ejercicio de formulación' });
  const second = await startTurn(d, 'ana', first.conversationId, 'Otro', at(2), limits);
  assert.deepEqual(second.history.at(-1)?.cards, [CARD]);
});

test('una conversación de un ejercicio guarda el ejercicio y lo que se habló en «Explícame»', async () => {
  const d = await db();
  const turns = [
    { role: 'user' as const, content: 'Explícame este ejercicio paso a paso.' },
    { role: 'assistant' as const, content: 'Primero, formula el compuesto…' },
  ];
  const created = await createExerciseConversation(d, 'ana', CARD, turns, at(0), limits);
  assert.equal(created.title, 'A3 · Química 2024');
  const read = await readConversation(d, 'ana', created.conversationId);
  assert.deepEqual(read?.exercise, CARD);
  assert.deepEqual(read?.messages, turns);
  const next = await startTurn(d, 'ana', created.conversationId, '¿Y el b?', at(1), limits);
  assert.deepEqual(next.exercise, CARD);
  assert.equal(next.history.length, 2);
  assert.equal(await readConversation(d, 'otro', created.conversationId), null);
  // Las normales no tienen ejercicio.
  const plain = await startTurn(d, 'ana', undefined, 'Hola', at(2), limits);
  assert.equal(plain.exercise, undefined);
});

test('una conversación de un ejercicio respeta el límite de conversaciones', async () => {
  const d = await db();
  await startTurn(d, 'ana', undefined, 'Una', at(0), limits);
  await startTurn(d, 'ana', undefined, 'Dos', at(1), limits);
  await assert.rejects(createExerciseConversation(d, 'ana', CARD, [], at(2), limits), ChatError);
});
