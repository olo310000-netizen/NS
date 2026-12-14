import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandEvents, parseIcs } from './ical-parse.ts';

const WINDOW = { from: '2026-11-14', to: '2027-06-15' };
const cal = (...events: string[]) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Google Inc//Google Calendar 70.9054//EN', ...events, 'END:VCALENDAR'].join('\r\n');
const ev = (...lines: string[]) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n');
const entries = (text: string, window = WINDOW) => expandEvents(parseIcs(text), window);

test('evento con hora y TZID de Madrid', () => {
  const [entry] = entries(
    cal(ev('UID:a1@google.com', 'DTSTART;TZID=Europe/Madrid:20261217T090000', 'DTEND;TZID=Europe/Madrid:20261217T103000', 'SUMMARY:Dentista')),
  );
  assert.deepEqual(entry, { externalId: 'a1@google.com', title: 'Dentista', date: '2026-12-17', endDate: '', start: '09:00', end: '10:30', notes: '' });
});

test('evento en UTC (Z) y en otra zona: se pasan a hora de Madrid', () => {
  const list = entries(
    cal(
      ev('UID:u1', 'DTSTART:20261217T170000Z', 'DTEND:20261217T180000Z', 'SUMMARY:Clase de inglés'),
      ev('UID:u2', 'DTSTART;TZID=America/New_York:20261218T090000', 'DTEND;TZID=America/New_York:20261218T100000', 'SUMMARY:Llamada'),
    ),
  );
  assert.deepEqual(
    list.map(e => [e.date, e.start, e.end]),
    [
      ['2026-12-17', '18:00', '19:00'],
      ['2026-12-18', '15:00', '16:00'],
    ],
  );
});

test('eventos de día completo: de un día y de varios (DTEND no se incluye)', () => {
  const list = entries(
    cal(
      ev('UID:d1', 'DTSTART;VALUE=DATE:20261218', 'DTEND;VALUE=DATE:20261219', 'SUMMARY:Cumpleaños de Lucía'),
      ev('UID:d2', 'DTSTART;VALUE=DATE:20261221', 'DTEND;VALUE=DATE:20261224', 'SUMMARY:Viaje'),
    ),
  );
  assert.deepEqual(
    list.map(e => [e.title, e.date, e.endDate, e.start, e.end]),
    [
      ['Cumpleaños de Lucía', '2026-12-18', '', '', ''],
      ['Viaje', '2026-12-21', '2026-12-23', '', ''],
    ],
  );
});

test('líneas plegadas, texto escapado, alarmas y descripciones en HTML', () => {
  const text = cal(
    ev(
      'UID:t1',
      'DTSTART;TZID=Europe/Madrid:20261217T090000',
      'DTEND;TZID=Europe/Madrid:20261217T100000',
      'SUMMARY:Reunión\\, tutoría\\; y más',
      'DESCRIPTION:Primera línea<br>Segunda <b>línea</b> y un enlace <a href="https://e',
      ' xample.com">aquí</a>\\nTercera &amp; última',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Esto es la alarma',
      'END:VALARM',
    ),
  );
  const [entry] = entries(text);
  assert.equal(entry.title, 'Reunión, tutoría; y más');
  assert.equal(entry.notes, 'Primera línea\nSegunda línea y un enlace aquí\nTercera & última');
});

test('se saltan los cancelados y los que quedan fuera de la ventana', () => {
  const list = entries(
    cal(
      ev('UID:c1', 'STATUS:CANCELLED', 'DTSTART;TZID=Europe/Madrid:20261217T090000', 'SUMMARY:Cancelado'),
      ev('UID:o1', 'DTSTART;VALUE=DATE:20250101', 'SUMMARY:Muy antiguo'),
      ev('UID:o2', 'DTSTART;VALUE=DATE:20280101', 'SUMMARY:Muy lejano'),
      ev('UID:k1', 'DTSTART;VALUE=DATE:20261114', 'SUMMARY:Justo en el borde'),
    ),
  );
  assert.deepEqual(
    list.map(e => e.title),
    ['Justo en el borde'],
  );
});

test('evento sin hora de fin: dura lo que diga DURATION', () => {
  const [entry] = entries(cal(ev('UID:p1', 'DTSTART;TZID=Europe/Madrid:20261217T090000', 'DURATION:PT1H30M', 'SUMMARY:Con duración')));
  assert.equal(entry.end, '10:30');
});

test('semanal con BYDAY y COUNT, una fecha quitada (EXDATE) y una cambiada (RECURRENCE-ID)', () => {
  const text = cal(
    ev(
      'UID:w1',
      'DTSTART;TZID=Europe/Madrid:20261214T170000',
      'DTEND;TZID=Europe/Madrid:20261214T180000',
      'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=6',
      'EXDATE;TZID=Europe/Madrid:20261216T170000',
      'SUMMARY:Academia',
    ),
    ev(
      'UID:w1',
      'RECURRENCE-ID;TZID=Europe/Madrid:20261221T170000',
      'DTSTART;TZID=Europe/Madrid:20261221T190000',
      'DTEND;TZID=Europe/Madrid:20261221T200000',
      'SUMMARY:Academia (cambiada)',
    ),
    ev('UID:w1', 'RECURRENCE-ID;TZID=Europe/Madrid:20261228T170000', 'STATUS:CANCELLED', 'DTSTART;TZID=Europe/Madrid:20261228T170000', 'SUMMARY:Academia'),
  );
  const list = entries(text);
  assert.deepEqual(
    list.map(e => `${e.date} ${e.start} ${e.title}`),
    ['2026-12-14 17:00 Academia', '2026-12-21 19:00 Academia (cambiada)', '2026-12-23 17:00 Academia', '2026-12-30 17:00 Academia'],
  );
  // Cada repetición tiene su propio id externo (UID y el inicio original).
  assert.deepEqual(
    list.map(e => e.externalId),
    ['w1/20261214T170000', 'w1/20261221T170000', 'w1/20261223T170000', 'w1/20261230T170000'],
  );
});

test('semanal: mantiene la hora de Madrid al cambiar la hora (marzo)', () => {
  const list = entries(
    cal(ev('UID:dst', 'DTSTART;TZID=Europe/Madrid:20270322T170000', 'DTEND;TZID=Europe/Madrid:20270322T180000', 'RRULE:FREQ=WEEKLY;COUNT=2', 'SUMMARY:Clase')),
  );
  assert.deepEqual(
    list.map(e => `${e.date} ${e.start}`),
    ['2027-03-22 17:00', '2027-03-29 17:00'],
  );
});

test('diario con UNTIL e INTERVAL', () => {
  const list = entries(cal(ev('UID:dl', 'DTSTART;TZID=Europe/Madrid:20261214T080000', 'RRULE:FREQ=DAILY;INTERVAL=2;UNTIL=20261220T225959Z', 'SUMMARY:Correr')));
  assert.deepEqual(
    list.map(e => e.date),
    ['2026-12-14', '2026-12-16', '2026-12-18', '2026-12-20'],
  );
});

test('diario que empezó hace años: solo lo que cae en la ventana', () => {
  const list = entries(cal(ev('UID:old', 'DTSTART;TZID=Europe/Madrid:20200101T080000', 'RRULE:FREQ=DAILY', 'SUMMARY:Desayuno')), {
    from: '2026-12-14',
    to: '2026-12-16',
  });
  assert.deepEqual(
    list.map(e => e.date),
    ['2026-12-14', '2026-12-15', '2026-12-16'],
  );
});

test('anual de día completo (cumpleaños) y mensual el último viernes', () => {
  const list = entries(
    cal(
      ev('UID:bd', 'DTSTART;VALUE=DATE:20100105', 'DTEND;VALUE=DATE:20100106', 'RRULE:FREQ=YEARLY', 'SUMMARY:Cumple de Pablo'),
      ev('UID:mf', 'DTSTART;TZID=Europe/Madrid:20261127T160000', 'RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=3', 'SUMMARY:Reunión mensual'),
    ),
  );
  assert.deepEqual(
    list.map(e => `${e.date} ${e.title}`),
    ['2026-11-27 Reunión mensual', '2026-12-25 Reunión mensual', '2027-01-05 Cumple de Pablo', '2027-01-29 Reunión mensual'],
  );
});

test('mensual el día 31: se salta los meses que no lo tienen', () => {
  const list = entries(cal(ev('UID:m31', 'DTSTART;VALUE=DATE:20261231', 'RRULE:FREQ=MONTHLY;COUNT=3', 'SUMMARY:Fin de mes')));
  assert.deepEqual(
    list.map(e => e.date),
    ['2026-12-31', '2027-01-31', '2027-03-31'],
  );
});

test('regla que no se entiende (BYSETPOS): solo la primera fecha', () => {
  const list = entries(cal(ev('UID:sp', 'DTSTART;TZID=Europe/Madrid:20261201T100000', 'RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1', 'SUMMARY:Raro')));
  assert.deepEqual(
    list.map(e => e.date),
    ['2026-12-01'],
  );
});

test('título vacío, textos largos y límite de eventos', () => {
  const many = Array.from({ length: 30 }, (_, n) =>
    ev(`UID:n${n}`, `DTSTART;VALUE=DATE:202612${String(n + 1).padStart(2, '0')}`, 'SUMMARY:' + 'x'.repeat(300)),
  );
  const list = expandEvents(parseIcs(cal(...many, ev('UID:empty', 'DTSTART;VALUE=DATE:20261201'))), WINDOW, 10);
  assert.equal(list.length, 10);
  assert.equal(list.find(e => e.title !== '(Sin título)')!.title.length, 180);
  assert.ok(list.some(e => e.title === '(Sin título)'));
});

test('un archivo que no es un calendario no da eventos', () => {
  assert.deepEqual(parseIcs('<html>hola</html>'), []);
});
