import { test } from 'node:test';
import assert from 'node:assert/strict';
import { focusWeek, saveFocusSession, saveFocusSettings } from './focus-store.ts';
import { migrate } from './migrations.ts';
import { schemaSql, testDb } from './test-d1.ts';
import { UserError } from './http.ts';
import { readStreak } from './streak.ts';

const NOW = new Date('2026-12-15T17:00:00Z'); // martes, 18:00 en Madrid
const ID = '11111111-1111-4111-8111-111111111111';

async function db() {
  const d = testDb();
  await migrate(d, schemaSql());
  return d;
}

const session = (over: Record<string, unknown> = {}) => ({
  id: ID,
  subject: 'fisica',
  minutes: 25,
  startedAt: '2026-12-15T16:00:00.000Z',
  endedAt: '2026-12-15T16:25:00.000Z',
  ...over,
});

test('guarda una sesión completada con su día en hora de Madrid', async () => {
  const d = await db();
  assert.deepEqual(await saveFocusSession(d, 'ana', session(), NOW), { saved: true, day: '2026-12-15' });
  const row = await d.prepare('SELECT subject,minutes,day FROM focus_sessions WHERE user_id=?').bind('ana').first();
  assert.deepEqual({ ...row }, { subject: 'fisica', minutes: 25, day: '2026-12-15' });
});

test('la misma sesión dos veces (reintento) se guarda una sola vez', async () => {
  const d = await db();
  await saveFocusSession(d, 'ana', session(), NOW);
  assert.deepEqual(await saveFocusSession(d, 'ana', session(), NOW), { saved: false, day: '2026-12-15' });
  assert.equal(await d.prepare('SELECT count(*) AS n FROM focus_sessions').first('n'), 1);
});

test('el día es el de Madrid: a las 23:30 UTC ya es el día siguiente', async () => {
  const d = await db();
  const late = { startedAt: '2026-12-15T23:00:00.000Z', endedAt: '2026-12-15T23:30:00.000Z', minutes: 25 };
  const r = await saveFocusSession(d, 'ana', session(late), new Date('2026-12-15T23:31:00Z'));
  assert.equal(r.day, '2026-12-16');
});

test('no acepta sesiones que no cuadran, del futuro o muy antiguas', async () => {
  const d = await db();
  const fails = (over: Record<string, unknown>, now = NOW) => assert.rejects(saveFocusSession(d, 'ana', session(over), now), UserError);
  await fails({ endedAt: '2026-12-15T16:10:00.000Z' }); // 25 minutos en 10
  await fails({ startedAt: '2026-12-13T16:00:00.000Z' }); // dura más de un día
  await fails({ startedAt: '2026-12-15T18:00:00.000Z', endedAt: '2026-12-15T18:25:00.000Z' }); // acaba dentro de una hora
  await fails({ startedAt: '2026-10-01T16:00:00.000Z', endedAt: '2026-10-01T16:25:00.000Z' }); // hace más de 30 días
  await assert.rejects(saveFocusSession(d, 'ana', session({ subject: 'magia' }), NOW));
  await assert.rejects(saveFocusSession(d, 'ana', session({ minutes: 500 }), NOW));
  assert.equal(await d.prepare('SELECT count(*) AS n FROM focus_sessions').first('n'), 0);
});

test('un reloj del navegador unos minutos adelantado no pierde la sesión', async () => {
  const d = await db();
  const r = await saveFocusSession(d, 'ana', session({ startedAt: '2026-12-15T16:40:00.000Z', endedAt: '2026-12-15T17:05:00.000Z' }), NOW);
  assert.equal(r.saved, true);
});

test('horas de esta semana (de lunes a hoy) por asignatura, de más a menos, solo del alumno', async () => {
  const d = await db();
  const add = (user: string, id: string, subject: string, minutes: number, day: string) =>
    d
      .prepare("INSERT INTO focus_sessions (user_id,id,subject,minutes,started_at,ended_at,day,created_at) VALUES (?,?,?,?,'x','x',?,'x')")
      .bind(user, id, subject, minutes, day)
      .run();
  await add('ana', 'a', 'fisica', 25, '2026-12-14'); // lunes
  await add('ana', 'b', 'fisica', 25, '2026-12-15');
  await add('ana', 'c', 'quimica', 60, '2026-12-15');
  await add('ana', 'd', 'historia', 50, '2026-12-13'); // domingo pasado: otra semana
  await add('luis', 'e', 'ingles', 25, '2026-12-15');
  assert.deepEqual(await focusWeek(d, 'ana', NOW), [
    { subject: 'quimica', minutes: 60 },
    { subject: 'fisica', minutes: 50 },
  ]);
  assert.deepEqual(await focusWeek(d, 'pepa', NOW), []);
});

test('ajustes de concentración: se validan y se guardan en settings', async () => {
  const d = await db();
  assert.deepEqual(await saveFocusSettings(d, 'ana', { study: 50, rest: 10 }), { study: 50, rest: 10 });
  assert.equal(await d.prepare("SELECT value FROM settings WHERE user_id='ana' AND key='focus'").first('value'), '{"study":50,"rest":10}');
  await assert.rejects(saveFocusSettings(d, 'ana', { study: 0, rest: 10 }));
  await assert.rejects(saveFocusSettings(d, 'ana', { study: 25, rest: 5, extra: 1 }));
});

test('una sesión completada cuenta para la racha ese día', async () => {
  const d = await db();
  await saveFocusSession(d, 'ana', session(), NOW);
  assert.deepEqual(await readStreak(d, 'ana', NOW), { days: 1, today: true });
});
