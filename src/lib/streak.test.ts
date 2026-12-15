import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activityDay, activityStatement, entryDoneActivity, readStreak, readStreaks, streakFrom, streakText } from './streak.ts';
import { migrate } from './migrations.ts';
import { schemaSql, testDb } from './test-d1.ts';

async function db() {
  const d = testDb();
  await migrate(d, schemaSql());
  return d;
}
const at = (iso: string) => Date.parse(iso);

test('cambio de día: cuenta el día de Madrid, no el de UTC', () => {
  // Invierno (UTC+1).
  assert.equal(activityDay(at('2026-12-15T22:59:59Z')), '2026-12-15');
  assert.equal(activityDay(at('2026-12-15T23:00:00Z')), '2026-12-16');
  // Verano (UTC+2).
  assert.equal(activityDay(at('2026-07-01T21:59:59Z')), '2026-07-01');
  assert.equal(activityDay(at('2026-07-01T22:00:00Z')), '2026-07-02');
});

test('cambio de hora: las medianoches de alrededor caen en su día', () => {
  // 29 de marzo de 2026: a las 02:00 pasan a ser las 03:00.
  assert.equal(activityDay(at('2026-03-28T23:30:00Z')), '2026-03-29'); // 00:30 (UTC+1)
  assert.equal(activityDay(at('2026-03-29T21:59:00Z')), '2026-03-29'); // 23:59 (UTC+2)
  assert.equal(activityDay(at('2026-03-29T22:30:00Z')), '2026-03-30'); // 00:30 (UTC+2)
  // 25 de octubre de 2026: a las 03:00 vuelven a ser las 02:00.
  assert.equal(activityDay(at('2026-10-24T22:30:00Z')), '2026-10-25'); // 00:30 (UTC+2)
  assert.equal(activityDay(at('2026-10-25T22:59:00Z')), '2026-10-25'); // 23:59 (UTC+1)
  assert.equal(activityDay(at('2026-10-25T23:30:00Z')), '2026-10-26'); // 00:30 (UTC+1)
});

test('racha: días seguidos hasta hoy', () => {
  assert.deepEqual(streakFrom([], '2026-12-15'), { days: 0, today: false });
  assert.deepEqual(streakFrom(['2026-12-15'], '2026-12-15'), { days: 1, today: true });
  assert.deepEqual(streakFrom(['2026-12-13', '2026-12-14', '2026-12-15'], '2026-12-15'), { days: 3, today: true });
  // Desordenados y repetidos.
  assert.deepEqual(streakFrom(['2026-12-15', '2026-12-13', '2026-12-14', '2026-12-15'], '2026-12-15'), { days: 3, today: true });
});

test('racha: si hoy aún no cuenta, sigue viva la de ayer (sin perderla hasta que acabe el día)', () => {
  assert.deepEqual(streakFrom(['2026-12-13', '2026-12-14'], '2026-12-15'), { days: 2, today: false });
});

test('racha: un día sin actividad la corta', () => {
  assert.deepEqual(streakFrom(['2026-12-10', '2026-12-11', '2026-12-13'], '2026-12-15'), { days: 0, today: false });
  assert.deepEqual(streakFrom(['2026-12-10', '2026-12-11', '2026-12-13', '2026-12-14', '2026-12-15'], '2026-12-15'), { days: 3, today: true });
});

test('racha: atraviesa los cambios de hora y de mes y año', () => {
  assert.deepEqual(streakFrom(['2026-03-28', '2026-03-29', '2026-03-30'], '2026-03-30'), { days: 3, today: true });
  assert.deepEqual(streakFrom(['2026-10-24', '2026-10-25', '2026-10-26'], '2026-10-26'), { days: 3, today: true });
  assert.deepEqual(streakFrom(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01'), { days: 3, today: true });
});

test('texto: «🔥 1 día», «🔥 5 días»; sin racha, nada', () => {
  assert.equal(streakText(1), '🔥 1 día');
  assert.equal(streakText(5), '🔥 5 días');
  assert.equal(streakText(0), '');
});

test('D1: cada día cuenta una vez y la racha se lee en hora de Madrid', async () => {
  const d = await db();
  const now = new Date('2026-12-15T22:30:00Z'); // 23:30 del 15 en Madrid
  for (const day of ['2026-12-13', '2026-12-14', '2026-12-14']) await activityStatement(d, 'ana', day, now).run();
  assert.deepEqual(await readStreak(d, 'ana', now), { days: 2, today: false });
  await activityStatement(d, 'ana', '2026-12-15', now).run();
  assert.deepEqual(await readStreak(d, 'ana', now), { days: 3, today: true });
  // A las 00:30 del 16 en Madrid, hoy aún no cuenta pero la racha sigue.
  assert.deepEqual(await readStreak(d, 'ana', new Date('2026-12-15T23:30:00Z')), { days: 3, today: false });
  // Y si pasa el 16 entero sin nada, se pierde.
  assert.deepEqual(await readStreak(d, 'ana', new Date('2026-12-17T09:00:00Z')), { days: 0, today: false });
  assert.deepEqual(await readStreak(d, 'luis', now), { days: 0, today: false });
  assert.equal(await d.prepare('SELECT count(*) AS n FROM activity_days').first('n'), 3);
});

test('D1: completar una tarea cuenta; un evento personal o de Google, no', async () => {
  const d = await db();
  const now = new Date('2026-12-15T10:00:00Z');
  const add = (id: string, kind: string, source = 'web') =>
    d
      .prepare("INSERT INTO entries (id,user_id,title,subject,date,kind,source,updated_at) VALUES (?,'ana','x','general','2026-12-15',?,?,'x')")
      .bind(id, kind, source)
      .run();
  await add('p', 'personal');
  await add('g', 'task', 'google');
  await add('t', 'task');
  await entryDoneActivity(d, 'ana', 'p', '2026-12-14', now).run();
  await entryDoneActivity(d, 'ana', 'g', '2026-12-14', now).run();
  await entryDoneActivity(d, 'luis', 't', '2026-12-14', now).run(); // la tarea es de Ana
  assert.equal(await d.prepare('SELECT count(*) AS n FROM activity_days').first('n'), 0);
  await entryDoneActivity(d, 'ana', 't', '2026-12-15', now).run();
  assert.deepEqual(await readStreak(d, 'ana', now), { days: 1, today: true });
});

test('D1: rachas de varios alumnos a la vez (para el cron)', async () => {
  const d = await db();
  const now = new Date('2026-12-15T20:00:00Z');
  for (const [user, day] of [
    ['ana', '2026-12-14'],
    ['ana', '2026-12-15'],
    ['luis', '2026-12-14'],
  ])
    await activityStatement(d, user, day, now).run();
  const streaks = await readStreaks(d, ['ana', 'luis', 'eva'], now);
  assert.deepEqual(streaks.get('ana'), { days: 2, today: true });
  assert.deepEqual(streaks.get('luis'), { days: 1, today: false });
  assert.deepEqual(streaks.get('eva'), { days: 0, today: false });
});
