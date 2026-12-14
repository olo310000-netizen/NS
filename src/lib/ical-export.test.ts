import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIcs, type FeedEntry } from './ical-export.ts';
import { expandEvents, parseIcs } from './ical-parse.ts';

const NOW = new Date('2026-12-14T10:00:00Z');
const base: FeedEntry = {
  id: 'e1',
  title: 'Examen Física',
  date: '2026-12-17',
  endDate: '',
  start: '09:00',
  end: '10:00',
  notes: '',
  kind: 'exam',
  subject: 'Física',
  updatedAt: '2026-12-10T08:00:00.000Z',
};

test('calendario con zona de Madrid y un examen con hora', () => {
  const ics = buildIcs([base], NOW);
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.match(ics, /BEGIN:VTIMEZONE\r\nTZID:Europe\/Madrid/);
  assert.match(ics, /\r\nUID:e1@norte-student\r\n/);
  assert.match(ics, /\r\nDTSTART;TZID=Europe\/Madrid:20261217T090000\r\n/);
  assert.match(ics, /\r\nDTEND;TZID=Europe\/Madrid:20261217T100000\r\n/);
  assert.match(ics, /\r\nDTSTAMP:20261214T100000Z\r\n/);
  assert.match(ics, /\r\nDESCRIPTION:Examen · Física\r\n/);
});

test('día completo: DTEND es el día siguiente al último', () => {
  const ics = buildIcs([{ ...base, start: '', end: '', endDate: '2026-12-19', kind: 'task', title: 'Trabajo' }], NOW);
  assert.match(ics, /\r\nDTSTART;VALUE=DATE:20261217\r\n/);
  assert.match(ics, /\r\nDTEND;VALUE=DATE:20261220\r\n/);
});

test('sin hora de fin (o fin antes que el inicio): dura una hora', () => {
  assert.match(buildIcs([{ ...base, end: '' }], NOW), /\r\nDURATION:PT1H\r\n/);
  assert.match(buildIcs([{ ...base, start: '18:00', end: '17:00' }], NOW), /\r\nDURATION:PT1H\r\n/);
});

test('escapa el texto y pliega las líneas largas (máx. 75 bytes)', () => {
  const notes = 'Temas: 1, 2; y 3\nTraer calculadora. ' + 'ñ'.repeat(80);
  const ics = buildIcs([{ ...base, title: 'Examen, parcial; tema 4', notes }], NOW);
  assert.match(ics, /\r\nSUMMARY:Examen\\, parcial\\; tema 4\r\n/);
  for (const line of ics.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75, line);
});

test('lo exportado se vuelve a leer igual', () => {
  const entries: FeedEntry[] = [
    { ...base, notes: 'Temas 1, 2 y 3\nCalculadora' },
    { ...base, id: 'e2', title: 'Entrega', kind: 'task', start: '', end: '', date: '2026-12-21', endDate: '2026-12-22' },
  ];
  const back = expandEvents(parseIcs(buildIcs(entries, NOW)), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(
    back.map(e => [e.externalId, e.title, e.date, e.endDate, e.start, e.end]),
    [
      ['e1@norte-student', 'Examen Física', '2026-12-17', '', '09:00', '10:00'],
      ['e2@norte-student', 'Entrega', '2026-12-21', '2026-12-22', '', ''],
    ],
  );
  assert.equal(back[0].notes, 'Examen · Física\n\nTemas 1, 2 y 3\nCalculadora');
});
