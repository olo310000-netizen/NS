import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LIMITS, estimateNeurons, readLimits, readUsage, refund, reserve, saveLimits, settle, utcDay } from './limits.ts';
import { migrate } from '../migrations.ts';
import { schemaSql, testDb } from '../test-d1.ts';
import { AI_LIMITS, AI_MODELS } from './config.ts';

const limits = { studentDailyMessages: 3, photoDailyLimit: 2, globalDailyNeurons: 100, reserveNeurons: 40 };
const monday = new Date('2027-03-01T10:00:00Z');

async function db() {
  const d = testDb();
  await migrate(d, schemaSql());
  return d;
}

const row = (d: Awaited<ReturnType<typeof db>>, user: string, day = '2027-03-01') =>
  d.prepare('SELECT messages, neurons FROM ai_usage WHERE user_id = ? AND day = ?').bind(user, day).first<{ messages: number; neurons: number }>();
const photos = (d: Awaited<ReturnType<typeof db>>, user: string, day = '2027-03-01') =>
  d.prepare('SELECT photos FROM ai_usage WHERE user_id = ? AND day = ?').bind(user, day).first<number>('photos');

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

test('las fotos tienen su propio cupo diario y no gastan preguntas', async () => {
  const d = await db();
  const generous = { ...limits, globalDailyNeurons: 10_000 };
  const first = await reserve(d, 'ana', monday, generous, 0, 1);
  assert.ok(first.ok);
  assert.equal(first.remaining, 3);
  assert.equal(first.photosRemaining, 1);
  assert.equal((await row(d, 'ana'))?.messages, 0);
  assert.equal(await photos(d, 'ana'), 1);
  assert.equal(await photos(d, '*'), 1);
  assert.equal((await reserve(d, 'ana', monday, generous, 0, 1)).ok, true);
  assert.deepEqual(await reserve(d, 'ana', monday, generous, 0, 1), { ok: false, reason: 'photo' });
  // Sin fotos, sigue pudiendo preguntar.
  assert.equal((await reserve(d, 'ana', monday, generous)).ok, true);
  assert.equal(await photos(d, 'ana'), 2);
});

test('sin preguntas, todavía puede mandar las fotos que le quedan', async () => {
  const d = await db();
  const generous = { ...limits, globalDailyNeurons: 10_000 };
  for (let i = 0; i < 3; i++) await reserve(d, 'ana', monday, generous);
  assert.deepEqual(await reserve(d, 'ana', monday, generous), { ok: false, reason: 'student' });
  assert.equal((await reserve(d, 'ana', monday, generous, 0, 1)).ok, true);
});

test('con el cupo de fotos a 0 no entra ni la primera', async () => {
  const d = await db();
  assert.deepEqual(await reserve(d, 'ana', monday, { ...limits, photoDailyLimit: 0 }, 0, 1), { ok: false, reason: 'photo' });
  assert.deepEqual(await reserve(d, 'luis', monday, { ...limits, studentDailyMessages: 0 }), { ok: false, reason: 'student' });
  assert.equal(await row(d, 'ana'), null);
  assert.equal(await row(d, 'luis'), null);
});

test('si la IA falla, también se devuelve la foto', async () => {
  const d = await db();
  const r = await reserve(d, 'ana', monday, limits, 0, 1);
  assert.ok(r.ok);
  assert.equal((await row(d, 'ana'))?.neurons, 40);
  await refund(d, 'ana', r);
  assert.equal(await photos(d, 'ana'), 0);
  assert.equal(await photos(d, '*'), 0);
  assert.deepEqual({ ...(await row(d, 'ana')) }, { messages: 0, neurons: 0 });
});

test('readUsage da lo que le queda al alumno hoy', async () => {
  const d = await db();
  assert.deepEqual(await readUsage(d, 'ana', monday, limits), { remaining: 3, limit: 3, photos: { remaining: 2, limit: 2 } });
  await reserve(d, 'ana', monday, limits);
  await reserve(d, 'ana', monday, limits, 0, 1);
  assert.deepEqual(await readUsage(d, 'ana', monday, limits), { remaining: 2, limit: 3, photos: { remaining: 1, limit: 2 } });
});

test('los límites son los de config.ts hasta que se cambian (desde /admin)', async () => {
  const d = await db();
  assert.deepEqual(DEFAULT_LIMITS, {
    studentDailyMessages: AI_LIMITS.studentDailyMessages,
    photoDailyLimit: AI_LIMITS.photo.dailyLimit,
    globalDailyNeurons: AI_LIMITS.globalDailyNeurons,
    reserveNeurons: AI_LIMITS.reserveNeurons,
  });
  assert.deepEqual(await readLimits(d), DEFAULT_LIMITS);
  const saved = await saveLimits(d, { studentDailyMessages: 80, photoDailyLimit: 5 }, monday);
  assert.deepEqual(saved, { ...DEFAULT_LIMITS, studentDailyMessages: 80, photoDailyLimit: 5 });
  assert.deepEqual(await readLimits(d), saved);
  // Se puede cambiar uno solo: el resto se queda como estaba.
  assert.deepEqual(await saveLimits(d, { globalDailyNeurons: 8000 }, monday), { ...saved, globalDailyNeurons: 8000 });
  await assert.rejects(saveLimits(d, { studentDailyMessages: -1 }, monday));
  await assert.rejects(saveLimits(d, { reserveNeurons: 1 } as never, monday));
  assert.equal((await readLimits(d)).studentDailyMessages, 80);
});

test('si lo guardado no es válido, se usan los de config.ts', async () => {
  const d = await db();
  await d.prepare("INSERT INTO app_settings (key, value, updated_at) VALUES ('ai_limits', '{\"studentDailyMessages\":\"muchas\"}', '')").run();
  assert.deepEqual(await readLimits(d), DEFAULT_LIMITS);
});

test('las neuronas se estiman con el precio del modelo si la respuesta no las trae', () => {
  assert.equal(estimateNeurons(AI_MODELS.vision, { promptTokens: 1134, completionTokens: 900, neurons: 34.85 }), 34.85);
  // Con los mismos tokens, la estimación da lo que cobró Workers AI en la prueba real.
  assert.equal(Math.round(estimateNeurons(AI_MODELS.vision, { promptTokens: 1134, completionTokens: 900 }) * 10) / 10, 34.9);
});
