import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateNeurons, readUsage, refund, reserve, settle, utcDay } from './limits.ts';
import { migrate } from '../migrations.ts';
import { schemaSql, testDb } from '../test-d1.ts';
import { AI_MODELS } from './config.ts';

const limits = { studentDailyMessages: 3, globalDailyNeurons: 100, reserveNeurons: 40 };
const monday = new Date('2027-03-01T10:00:00Z');

async function db() {
  const d = testDb();
  await migrate(d, schemaSql());
  return d;
}

const row = (d: Awaited<ReturnType<typeof db>>, user: string, day = '2027-03-01') =>
  d.prepare('SELECT messages, neurons FROM ai_usage WHERE user_id = ? AND day = ?').bind(user, day).first<{ messages: number; neurons: number }>();

test('el día es el de UTC, como el contador de Workers AI', () => {
  // En Madrid ya es día 2, pero en UTC todavía es día 1.
  assert.equal(utcDay(new Date('2027-03-02T00:30:00+01:00')), '2027-03-01');
  assert.equal(utcDay(new Date('2027-03-01T00:30:00Z')), '2027-03-01');
});

test('cada alumno tiene su límite diario de mensajes', async () => {
  const d = await db();
  const generous = { ...limits, globalDailyNeurons: 10_000 };
  const results = [];
  for (let i = 0; i < 4; i++) results.push(await reserve(d, 'ana', monday, generous));
  assert.deepEqual(
    results.map(r => (r.ok ? r.remaining : r.reason)),
    [2, 1, 0, 'student'],
  );
  assert.equal((await reserve(d, 'luis', monday, generous)).ok, true);
  assert.equal((await row(d, 'ana'))?.messages, 3);
});

test('al día siguiente se vuelve a empezar', async () => {
  const d = await db();
  const generous = { ...limits, globalDailyNeurons: 10_000 };
  for (let i = 0; i < 3; i++) await reserve(d, 'ana', monday, generous);
  const tuesday = await reserve(d, 'ana', new Date('2027-03-02T08:00:00Z'), generous);
  assert.deepEqual(tuesday.ok && tuesday.remaining, 2);
});

test('tope global de neuronas: avisa y no gasta el mensaje del alumno', async () => {
  const d = await db();
  // 40 + 40 + 40 = 120: la tercera reserva entra con 80 < 100; la cuarta ya no.
  for (const user of ['a', 'b', 'c']) assert.equal((await reserve(d, user, monday, { ...limits, studentDailyMessages: 9 })).ok, true);
  const blocked = await reserve(d, 'd', monday, { ...limits, studentDailyMessages: 9 });
  assert.deepEqual(blocked, { ok: false, reason: 'global' });
  assert.equal((await row(d, 'd'))?.messages, 0);
  assert.equal((await row(d, '*'))?.messages, 3);
});

test('al terminar, la reserva se cambia por lo gastado de verdad', async () => {
  const d = await db();
  const r = await reserve(d, 'ana', monday, limits);
  assert.ok(r.ok);
  await settle(d, 'ana', r, 12.5);
  assert.equal((await row(d, 'ana'))?.neurons, 12.5);
  assert.equal((await row(d, '*'))?.neurons, 12.5);
});

test('si la IA falla sin responder, se devuelve el mensaje y la reserva', async () => {
  const d = await db();
  const r = await reserve(d, 'ana', monday, limits);
  assert.ok(r.ok);
  await refund(d, 'ana', r);
  assert.deepEqual({ ...(await row(d, 'ana')) }, { messages: 0, neurons: 0 });
  assert.deepEqual({ ...(await row(d, '*')) }, { messages: 0, neurons: 0 });
});

test('una foto cuenta como varias preguntas y aparta más neuronas', async () => {
  const d = await db();
  const generous = { ...limits, studentDailyMessages: 5, globalDailyNeurons: 10_000 };
  const photo = await reserve(d, 'ana', monday, generous, 2);
  assert.deepEqual(photo.ok && photo.remaining, 3);
  assert.deepEqual({ ...(await row(d, 'ana')) }, { messages: 2, neurons: 80 });
  assert.ok(photo.ok);
  await refund(d, 'ana', photo);
  assert.deepEqual({ ...(await row(d, 'ana')) }, { messages: 0, neurons: 0 });
  assert.deepEqual({ ...(await row(d, '*')) }, { messages: 0, neurons: 0 });
});

test('si solo le queda una pregunta, la foto no entra (pero una pregunta de texto sí)', async () => {
  const d = await db();
  const generous = { ...limits, globalDailyNeurons: 10_000 };
  await reserve(d, 'ana', monday, generous);
  await reserve(d, 'ana', monday, generous);
  assert.deepEqual(await reserve(d, 'ana', monday, generous, 2), { ok: false, reason: 'photo' });
  assert.equal((await row(d, 'ana'))?.messages, 2);
  assert.deepEqual((await reserve(d, 'ana', monday, generous)).ok, true);
  assert.deepEqual(await reserve(d, 'ana', monday, generous, 2), { ok: false, reason: 'student' });
});

test('readUsage da lo que le queda al alumno hoy', async () => {
  const d = await db();
  assert.deepEqual(await readUsage(d, 'ana', monday, limits), { remaining: 3, limit: 3 });
  await reserve(d, 'ana', monday, limits);
  assert.deepEqual(await readUsage(d, 'ana', monday, limits), { remaining: 2, limit: 3 });
});

test('las neuronas se estiman con el precio del modelo si la respuesta no las trae', () => {
  assert.equal(estimateNeurons(AI_MODELS.vision, { promptTokens: 1134, completionTokens: 900, neurons: 34.85 }), 34.85);
  // Con los mismos tokens, la estimación da lo que cobró Workers AI en la prueba real.
  assert.equal(Math.round(estimateNeurons(AI_MODELS.vision, { promptTokens: 1134, completionTokens: 900 }) * 10) / 10, 34.9);
});
