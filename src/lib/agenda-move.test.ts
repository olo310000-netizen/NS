import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canMove, dayDiff, movedDates, movedText, shiftDay } from './agenda-move.ts';

test('shiftDay suma días sin moverse por el cambio de hora', () => {
  assert.equal(shiftDay('2027-03-27', 1), '2027-03-28');
  assert.equal(shiftDay('2027-03-28', 1), '2027-03-29');
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDay('2027-03-01', -1), '2027-02-28');
});

test('dayDiff cuenta los días entre dos fechas', () => {
  assert.equal(dayDiff('2026-12-14', '2026-12-17'), 3);
  assert.equal(dayDiff('2026-12-17', '2026-12-14'), -3);
  assert.equal(dayDiff('2027-03-27', '2027-03-30'), 3);
});

test('movedDates mueve un bloque de un día', () => {
  assert.deepEqual(movedDates({ date: '2026-12-14', endDate: '' }, '2026-12-14', '2026-12-17'), { date: '2026-12-17', endDate: '' });
});

test('movedDates conserva la duración de un bloque de varios días', () => {
  // Se arrastra desde el segundo día del bloque (15) al 20: todo se mueve 5 días.
  assert.deepEqual(movedDates({ date: '2026-12-14', endDate: '2026-12-16' }, '2026-12-15', '2026-12-20'), {
    date: '2026-12-19',
    endDate: '2026-12-21',
  });
});

test('movedDates devuelve null si se suelta en el mismo día', () => {
  assert.equal(movedDates({ date: '2026-12-14', endDate: '' }, '2026-12-14', '2026-12-14'), null);
});

test('movedText dice el día de la semana y el número', () => {
  assert.equal(movedText('2026-12-17'), 'Movido al jueves 17');
  assert.equal(movedText('2026-12-20'), 'Movido al domingo 20');
  assert.equal(movedText('2027-01-04'), 'Movido al lunes 4');
});

test('canMove: los eventos de Google no se mueven', () => {
  assert.equal(canMove({ source: 'google' }), false);
  assert.equal(canMove({ source: 'web' }), true);
  assert.equal(canMove({ source: 'chatgpt' }), true);
  assert.equal(canMove({}), true);
});
