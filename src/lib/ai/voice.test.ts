import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanTranscript, parseModelJson, toDraft, voiceMessages, VOICE_MARKER, type VoiceSubject } from './voice.ts';

const TODAY = '2026-12-15'; // martes
const SUBJECTS: VoiceSubject[] = [
  { id: 'matematicas', name: 'Matemáticas II' },
  { id: 'biologia', name: 'Biología' },
  { id: 'ingles', name: 'Inglés' },
  { id: 'quimica', name: 'Química' },
];
const draft = (elementos: unknown[]) => toDraft({ elementos }, { today: TODAY, subjects: SUBJECTS });

test('la transcripción: sin espacios de más ni las frases que Whisper se inventa en el silencio', () => {
  assert.equal(cleanTranscript('  Mañana examen de química.  '), 'Mañana examen de química.');
  assert.equal(cleanTranscript('Subtítulos realizados por la comunidad de Amara.org'), '');
  assert.equal(cleanTranscript('¡Gracias por ver el video!'), '');
  assert.equal(cleanTranscript('Mañana examen de inglés. Subtítulos realizados por la comunidad de Amara.org'), 'Mañana examen de inglés.');
  assert.equal(cleanTranscript('...'), '');
  assert.equal(cleanTranscript(''), '');
});

test('el JSON del modelo, con o sin bloque de código', () => {
  assert.deepEqual(parseModelJson('{"elementos":[]}'), { elementos: [] });
  assert.deepEqual(parseModelJson('```json\n{"elementos":[{"tipo":"tarea"}]}\n```'), { elementos: [{ tipo: 'tarea' }] });
  assert.deepEqual(parseModelJson('Aquí tienes: {"elementos":[]} ¡Listo!'), { elementos: [] });
  assert.equal(parseModelJson('no es json'), null);
  assert.equal(parseModelJson('{"elementos": [}'), null);
});

test('borrador: el día dicho manda sobre el que calcula el modelo', () => {
  const [item] = draft([{ tipo: 'examen', titulo: 'Examen de Química', asignatura: 'quimica', cuando: 'el jueves', fecha: '2026-12-18', hora: null }]);
  assert.deepEqual(item, { kind: 'exam', title: 'Examen de Química', subject: 'quimica', date: '2026-12-17', time: '', dateSure: true });
});

test('borrador: si el día no se entiende, vale la fecha del modelo; si tampoco, hoy y hay que revisarla', () => {
  const [a, b, c] = draft([
    { tipo: 'tarea', titulo: 'Entregar el trabajo', asignatura: null, cuando: 'la semana que viene', fecha: '2026-12-21', hora: null },
    { tipo: 'tarea', titulo: 'Leer el tema 5', asignatura: null, cuando: null, fecha: null, hora: null },
    { tipo: 'tarea', titulo: 'Repasar', asignatura: null, cuando: null, fecha: '1999-01-01', hora: null },
  ]);
  assert.equal(a.date, '2026-12-21');
  assert.equal(a.dateSure, true);
  assert.equal(b.date, TODAY);
  assert.equal(b.dateSure, false);
  assert.equal(c.date, TODAY, 'una fecha absurda no vale');
  assert.equal(c.dateSure, false);
});

test('borrador: asignatura por id o por nombre; si no es del alumno, General', () => {
  const items = draft([
    { tipo: 'examen', titulo: 'Examen', asignatura: 'biologia', cuando: 'mañana' },
    { tipo: 'examen', titulo: 'Examen', asignatura: 'Matemáticas II', cuando: 'mañana' },
    { tipo: 'examen', titulo: 'Examen', asignatura: 'ingles ', cuando: 'mañana' },
    { tipo: 'examen', titulo: 'Examen', asignatura: 'historia', cuando: 'mañana' },
    { tipo: 'examen', titulo: 'Examen', asignatura: null, cuando: 'mañana' },
  ]);
  assert.deepEqual(
    items.map(item => item.subject),
    ['biologia', 'matematicas', 'ingles', 'general', 'general'],
  );
});

test('borrador: hora del modelo o la que se dice; las horas imposibles no valen', () => {
  const [a, b, c] = draft([
    { tipo: 'examen', titulo: 'Examen', asignatura: null, cuando: 'mañana', hora: '9:00' },
    { tipo: 'examen', titulo: 'Examen', asignatura: null, cuando: 'mañana a las nueve y media', hora: null },
    { tipo: 'examen', titulo: 'Examen', asignatura: null, cuando: 'mañana', hora: '27:00' },
  ]);
  assert.equal(a.time, '09:00');
  assert.equal(b.time, '09:30');
  assert.equal(c.time, '');
});

test('borrador: títulos limpios, sin vacíos, tipos raros como tarea y como mucho 10', () => {
  const items = draft([
    { tipo: 'examen', titulo: '  examen de inglés  ', cuando: 'mañana' },
    { tipo: 'tarea', titulo: '   ', cuando: 'mañana' },
    { tipo: 'recordatorio', titulo: 'Comprar el libro', cuando: 'mañana' },
    { titulo: 'x'.repeat(300), cuando: 'mañana' },
    'no es un objeto',
  ]);
  assert.equal(items.length, 3);
  assert.equal(items[0].title, 'Examen de inglés');
  assert.equal(items[1].kind, 'task');
  assert.equal(items[2].title.length, 120);
  assert.equal(draft(Array.from({ length: 14 }, (_, i) => ({ tipo: 'tarea', titulo: 'Tarea ' + i, cuando: 'mañana' }))).length, 10);
});

test('borrador: lo que no tiene forma de lista no da nada', () => {
  assert.deepEqual(toDraft(null, { today: TODAY, subjects: SUBJECTS }), []);
  assert.deepEqual(toDraft({ elementos: 'nada' }, { today: TODAY, subjects: SUBJECTS }), []);
  assert.deepEqual(toDraft({}, { today: TODAY, subjects: SUBJECTS }), []);
});

test('instrucciones: el día de hoy en Madrid, las asignaturas del alumno y lo dicho aparte', () => {
  const messages = voiceMessages('Mañana examen de química', { today: TODAY, subjects: SUBJECTS });
  assert.equal(messages.length, 2);
  const system = messages[0].content as string;
  assert.ok(system.includes(VOICE_MARKER));
  assert.match(system, /Hoy es martes, 15 de diciembre de 2026/);
  assert.match(system, /- quimica: Química/);
  assert.equal(messages[1].role, 'user');
  assert.match(messages[1].content as string, /«Mañana examen de química»/);
});
