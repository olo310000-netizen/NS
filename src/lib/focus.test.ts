import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FOCUS_DEFAULTS,
  advanceFocus,
  clockText,
  focusRemaining,
  hoursText,
  nextBlock,
  parseFocusSettings,
  parseStoredTimer,
  pauseFocus,
  resumeFocus,
  startFocus,
  weekStart,
} from './focus.ts';

const T0 = Date.parse('2026-12-15T16:00:00Z');
const MIN = 60_000;
const settings = { study: 25, rest: 5 };
const timer = () => startFocus({ id: '11111111-1111-4111-8111-111111111111', subject: 'fisica', title: 'Repasar ondas' }, settings, T0);

test('ajustes: 25 y 5 por defecto; lo que no vale, por defecto campo a campo', () => {
  assert.deepEqual(FOCUS_DEFAULTS, { study: 25, rest: 5 });
  assert.deepEqual(parseFocusSettings(null), { study: 25, rest: 5 });
  assert.deepEqual(parseFocusSettings('no es json'), { study: 25, rest: 5 });
  assert.deepEqual(parseFocusSettings('{"study":50,"rest":10}'), { study: 50, rest: 10 });
  assert.deepEqual(parseFocusSettings('{"study":500,"rest":10}'), { study: 25, rest: 10 });
});

test('el tiempo sale de la hora de inicio, no de un contador', () => {
  const t = timer();
  assert.equal(t.phase, 'study');
  assert.equal(focusRemaining(t, T0), 25 * MIN);
  assert.equal(focusRemaining(t, T0 + 10 * MIN + 30_000), 14 * MIN + 30_000);
});

test('pausar congela el tiempo y seguir descuenta la pausa', () => {
  const paused = pauseFocus(timer(), T0 + 10 * MIN);
  assert.equal(focusRemaining(paused, T0 + 40 * MIN), 15 * MIN);
  const resumed = resumeFocus(paused, T0 + 40 * MIN);
  assert.equal(resumed.pausedAt, null);
  assert.equal(focusRemaining(resumed, T0 + 45 * MIN), 10 * MIN);
  // Pausar dos veces no cambia nada.
  assert.deepEqual(pauseFocus(paused, T0 + 50 * MIN), paused);
});

test('al acabar el estudio: sesión completada y empieza el descanso donde acabó', () => {
  const r = advanceFocus(timer(), T0 + 25 * MIN + 2000);
  assert.deepEqual(r.ended, ['study']);
  assert.deepEqual(r.completed, {
    id: '11111111-1111-4111-8111-111111111111',
    subject: 'fisica',
    minutes: 25,
    startedAt: '2026-12-15T16:00:00.000Z',
    endedAt: '2026-12-15T16:25:00.000Z',
  });
  assert.equal(r.timer.phase, 'rest');
  assert.equal(focusRemaining(r.timer, T0 + 25 * MIN + 2000), 5 * MIN - 2000);
});

test('con pausas, la sesión acaba más tarde pero cuenta los minutos de estudio', () => {
  let t = pauseFocus(timer(), T0 + 5 * MIN);
  t = resumeFocus(t, T0 + 15 * MIN);
  const r = advanceFocus(t, T0 + 36 * MIN);
  assert.equal(r.completed?.minutes, 25);
  assert.equal(r.completed?.endedAt, '2026-12-15T16:35:00.000Z');
});

test('antes de tiempo no pasa nada; en pausa tampoco aunque pase la hora', () => {
  const r = advanceFocus(timer(), T0 + 24 * MIN);
  assert.equal(r.completed, null);
  assert.deepEqual(r.ended, []);
  assert.equal(r.timer.phase, 'study');
  assert.equal(advanceFocus(pauseFocus(timer(), T0 + MIN), T0 + 90 * MIN).completed, null);
});

test('al volver mucho después (recargar): estudio y descanso terminados de una vez', () => {
  const r = advanceFocus(timer(), T0 + 3 * 60 * MIN);
  assert.deepEqual(r.ended, ['study', 'rest']);
  assert.equal(r.completed?.endedAt, '2026-12-15T16:25:00.000Z');
  assert.equal(r.timer.phase, 'done');
  // Terminado: no hay más que avanzar.
  const again = advanceFocus(r.timer, T0 + 4 * 60 * MIN);
  assert.deepEqual(again.ended, []);
  assert.equal(again.completed, null);
});

test('otro bloque: misma asignatura y título, id nuevo', () => {
  const done = advanceFocus(timer(), T0 + 60 * MIN).timer;
  const next = nextBlock(done, settings, T0 + 61 * MIN, '22222222-2222-4222-8222-222222222222');
  assert.equal(next.phase, 'study');
  assert.equal(next.subject, 'fisica');
  assert.equal(next.title, 'Repasar ondas');
  assert.equal(next.id, '22222222-2222-4222-8222-222222222222');
  assert.equal(focusRemaining(next, T0 + 61 * MIN), 25 * MIN);
});

test('lo guardado en el navegador se valida (si está roto, no hay temporizador)', () => {
  const t = timer();
  assert.deepEqual(parseStoredTimer(JSON.stringify(t)), t);
  assert.equal(parseStoredTimer(null), null);
  assert.equal(parseStoredTimer('{"phase":"study"}'), null);
  assert.equal(parseStoredTimer('roto'), null);
});

test('reloj: minutos y segundos, redondeando hacia arriba; nunca negativo', () => {
  assert.equal(clockText(25 * MIN), '25:00');
  assert.equal(clockText(4 * MIN + 5000), '4:05');
  assert.equal(clockText(4 * MIN + 4100), '4:05');
  assert.equal(clockText(0), '0:00');
  assert.equal(clockText(-3000), '0:00');
  assert.equal(clockText(90 * MIN), '90:00');
});

test('horas de la semana en texto corto', () => {
  assert.equal(hoursText(0), '0 min');
  assert.equal(hoursText(45), '45 min');
  assert.equal(hoursText(60), '1 h');
  assert.equal(hoursText(200), '3 h 20 min');
});

test('la semana empieza el lunes', () => {
  assert.equal(weekStart('2026-12-15'), '2026-12-14'); // martes
  assert.equal(weekStart('2026-12-14'), '2026-12-14'); // lunes
  assert.equal(weekStart('2026-12-20'), '2026-12-14'); // domingo
  assert.equal(weekStart('2027-01-01'), '2026-12-28'); // viernes, cambio de año
});
