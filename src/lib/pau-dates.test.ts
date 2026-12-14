import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAU_DATES, countdownText, pauCountdown } from './pau-dates.ts';

test('fechas de 2027 del BOJA', () => {
  const course = PAU_DATES.find(item => item.course === '2026-2027');
  assert.deepEqual(course?.ordinary, ['2027-06-01', '2027-06-02', '2027-06-03']);
  assert.deepEqual(course?.extraordinary, ['2027-06-29', '2027-06-30', '2027-07-01']);
});

test('antes de la ordinaria, cuenta los días hasta su primer día', () => {
  assert.deepEqual(pauCountdown('2026-12-14'), { phase: 'ordinaria', days: 169 });
  assert.deepEqual(pauCountdown('2027-05-31'), { phase: 'ordinaria', days: 1 });
});

test('durante la ordinaria, días = 0', () => {
  assert.deepEqual(pauCountdown('2027-06-01'), { phase: 'ordinaria', days: 0 });
  assert.deepEqual(pauCountdown('2027-06-03'), { phase: 'ordinaria', days: 0 });
});

test('pasada la ordinaria, cuenta hacia la extraordinaria', () => {
  assert.deepEqual(pauCountdown('2027-06-04'), { phase: 'extraordinaria', days: 25 });
  assert.deepEqual(pauCountdown('2027-06-30'), { phase: 'extraordinaria', days: 0 });
});

test('después de la extraordinaria se oculta', () => {
  assert.equal(pauCountdown('2027-07-02'), null);
  assert.equal(pauCountdown('2028-01-10'), null);
});

test('el cambio de hora no descuadra los días', () => {
  // Del 1 de marzo al 1 de abril de 2027 hay un cambio de hora (28 de marzo).
  assert.equal(pauCountdown('2027-03-01')!.days, 92);
  assert.equal(pauCountdown('2027-04-01')!.days, 61);
});

test('texto corto', () => {
  assert.equal(countdownText({ phase: 'ordinaria', days: 169 }), '169 días para la PAU');
  assert.equal(countdownText({ phase: 'ordinaria', days: 1 }), 'Mañana empieza la PAU');
  assert.equal(countdownText({ phase: 'ordinaria', days: 0 }), 'PAU en curso');
  assert.equal(countdownText({ phase: 'extraordinaria', days: 25 }), '25 días para la PAU extraordinaria');
  assert.equal(countdownText({ phase: 'extraordinaria', days: 0 }), 'PAU extraordinaria en curso');
});
