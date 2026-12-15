import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSpokenDate, parseSpokenTime, spokenNumber } from './spoken-dates.ts';

// 15 de diciembre de 2026 es martes.
const TODAY = '2026-12-15';
const when = (text: string, today = TODAY) => resolveSpokenDate(text, today);

test('hoy, mañana y pasado mañana', () => {
  assert.equal(when('hoy'), '2026-12-15');
  assert.equal(when('mañana'), '2026-12-16');
  assert.equal(when('Mañana por la tarde'), '2026-12-16');
  assert.equal(when('pasado mañana'), '2026-12-17');
  assert.equal(when('para pasado mañana'), '2026-12-17');
});

test('días de la semana: el siguiente que llega', () => {
  assert.equal(when('el jueves'), '2026-12-17');
  assert.equal(when('este viernes'), '2026-12-18');
  assert.equal(when('el lunes'), '2026-12-21');
  // Hoy es martes: «el martes» es el de la semana que viene.
  assert.equal(when('el martes'), '2026-12-22');
  assert.equal(when('el próximo miércoles'), '2026-12-16');
  assert.equal(when('el sábado que viene'), '2026-12-19');
  assert.equal(when('el miercoles'), '2026-12-16');
  assert.equal(when('sabado'), '2026-12-19');
});

test('día de la semana de la semana que viene', () => {
  assert.equal(when('el jueves de la semana que viene'), '2026-12-24');
  assert.equal(when('el lunes de la próxima semana'), '2026-12-21');
  assert.equal(when('el martes de la semana que viene'), '2026-12-22');
});

test('día del mes: el siguiente que llega', () => {
  assert.equal(when('el 20'), '2026-12-20');
  assert.equal(when('el día 15'), '2026-12-15');
  assert.equal(when('el 10'), '2027-01-10');
  assert.equal(when('el veinte'), '2026-12-20');
  assert.equal(when('el veintiuno'), '2026-12-21');
  // Febrero no tiene 31: el siguiente mes que lo tiene.
  assert.equal(when('el 31', '2027-02-10'), '2027-03-31');
  assert.equal(when('el lunes 21'), '2026-12-21');
});

test('día y mes', () => {
  assert.equal(when('el 20 de enero'), '2027-01-20');
  assert.equal(when('20 de diciembre'), '2026-12-20');
  // Ya ha pasado este año: el del año que viene.
  assert.equal(when('el 3 de diciembre'), '2027-12-03');
  assert.equal(when('el veintiuno de enero'), '2027-01-21');
  assert.equal(when('el primero de marzo'), '2027-03-01');
  assert.equal(when('el 1 de setiembre'), '2027-09-01');
  assert.equal(when('el 20/1'), '2027-01-20');
  assert.equal(when('el 30 de febrero'), null);
});

test('dentro de unos días o semanas', () => {
  assert.equal(when('dentro de 3 días'), '2026-12-18');
  assert.equal(when('en una semana'), '2026-12-22');
  assert.equal(when('dentro de dos semanas'), '2026-12-29');
  assert.equal(when('en un día'), '2026-12-16');
});

test('cambio de año y de hora', () => {
  assert.equal(when('mañana', '2026-12-31'), '2027-01-01');
  assert.equal(when('el lunes', '2026-12-31'), '2027-01-04');
  // 28 de marzo de 2027: se adelanta la hora en Madrid. Los días se cuentan igual.
  assert.equal(when('mañana', '2027-03-27'), '2027-03-28');
  assert.equal(when('el lunes', '2027-03-27'), '2027-03-29');
  assert.equal(when('pasado mañana', '2027-10-30'), '2027-11-01');
});

test('«de la mañana» es una hora, no mañana', () => {
  assert.equal(when('el jueves a las 8 de la mañana'), '2026-12-17');
  assert.equal(when('mañana por la mañana'), '2026-12-16');
  assert.equal(when('el 20 por la mañana'), '2026-12-20');
  assert.equal(when('el próximo lunes 28'), '2026-12-28');
});

test('lo que no es una fecha concreta', () => {
  assert.equal(when(''), null);
  assert.equal(when('la semana que viene'), null);
  assert.equal(when('pronto'), null);
  assert.equal(when('el 45'), null);
  assert.equal(when('el 0'), null);
});

test('horas dichas', () => {
  assert.equal(parseSpokenTime('a las 9'), '09:00');
  assert.equal(parseSpokenTime('a las nueve y media'), '09:30');
  assert.equal(parseSpokenTime('a las 16:30'), '16:30');
  assert.equal(parseSpokenTime('a las 5 de la tarde'), '17:00');
  assert.equal(parseSpokenTime('a las ocho y cuarto de la mañana'), '08:15');
  assert.equal(parseSpokenTime('a las diez menos cuarto'), '09:45');
  assert.equal(parseSpokenTime('a la una'), '13:00');
  assert.equal(parseSpokenTime('a las 12 del mediodía'), '12:00');
  assert.equal(parseSpokenTime('a las 9 de la noche'), '21:00');
  assert.equal(parseSpokenTime('mañana'), null);
  assert.equal(parseSpokenTime('a las 25'), null);
});

test('números dichos con palabras', () => {
  assert.equal(spokenNumber('veintitrés'), 23);
  assert.equal(spokenNumber('treinta y uno'), 31);
  assert.equal(spokenNumber('12'), 12);
  assert.equal(spokenNumber('primero'), 1);
  assert.equal(spokenNumber('cosa'), null);
});
