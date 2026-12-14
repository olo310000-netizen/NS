import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTimeZone, madridDayTime, zonedParts, zonedToUtc } from './tz.ts';

test('zonedToUtc: hora de Madrid en invierno (+1) y en verano (+2)', () => {
  assert.equal(new Date(zonedToUtc(2026, 12, 17, 9, 0, 0, 'Europe/Madrid')).toISOString(), '2026-12-17T08:00:00.000Z');
  assert.equal(new Date(zonedToUtc(2027, 6, 1, 9, 0, 0, 'Europe/Madrid')).toISOString(), '2027-06-01T07:00:00.000Z');
});

test('zonedToUtc: el día del cambio de hora', () => {
  // 28 de marzo de 2027: a las 2:00 pasan a ser las 3:00.
  assert.equal(new Date(zonedToUtc(2027, 3, 28, 12, 0, 0, 'Europe/Madrid')).toISOString(), '2027-03-28T10:00:00.000Z');
  assert.equal(new Date(zonedToUtc(2027, 3, 28, 1, 0, 0, 'Europe/Madrid')).toISOString(), '2027-03-28T00:00:00.000Z');
});

test('zonedToUtc y zonedParts con otra zona', () => {
  const utc = zonedToUtc(2026, 12, 17, 9, 30, 0, 'America/New_York');
  assert.equal(new Date(utc).toISOString(), '2026-12-17T14:30:00.000Z');
  assert.deepEqual(zonedParts(utc, 'Europe/Madrid'), { year: 2026, month: 12, day: 17, hour: 15, minute: 30, second: 0 });
});

test('madridDayTime: día y hora en Madrid', () => {
  assert.deepEqual(madridDayTime(Date.UTC(2026, 11, 31, 23, 30)), { day: '2027-01-01', time: '00:30' });
  assert.deepEqual(madridDayTime(Date.UTC(2027, 5, 1, 7, 0)), { day: '2027-06-01', time: '09:00' });
});

test('isTimeZone', () => {
  assert.equal(isTimeZone('Europe/Madrid'), true);
  assert.equal(isTimeZone('Romance Standard Time'), false);
});
