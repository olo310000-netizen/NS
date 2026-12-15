import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PauExam, PauExercise } from './pau-model.ts';
import { countsAsExam, FREQUENCY_RULES, isGenericTopic, pauFrequency, TOPICS_UNDER_REVIEW } from './pau-frequency.ts';

const exam = (id: string, year: number, extra: Partial<PauExam> = {}): PauExam => ({
  id,
  subject: 'quimica',
  year,
  session: 'Ordinaria',
  call: 'ordinaria',
  pdf: `/pau/${id}.pdf`,
  source: { page: 'https://example.org' },
  ...extra,
});

let next = 0;
const exercise = (examId: string, year: number, topics: string[], extra: Partial<PauExercise> = {}): PauExercise => ({
  id: `${examId}-${++next}`,
  examId,
  subject: 'quimica',
  year,
  session: 'Ordinaria',
  number: 'Ejercicio 1',
  topics,
  cut: 'ejercicio',
  original: `/pau/${examId}.pdf`,
  images: [],
  ...extra,
});

/** n exámenes de 2016 en adelante, cada uno con los temas que diga `topicsOf(i)`. */
function subject(n: number, topicsOf: (i: number) => string[][], extra: (i: number) => Partial<PauExercise> = () => ({})) {
  const exams = Array.from({ length: n }, (_, i) => exam(`e${i}`, 2016 + Math.floor(i / 2)));
  const exercises = exams.flatMap((x, i) => topicsOf(i).map(topics => exercise(x.id, x.year, topics, extra(i))));
  return { exams, exercises };
}

test('cuentan las convocatorias reales; no los modelos, ni los criterios, ni los exámenes sin ejercicios', () => {
  assert.equal(countsAsExam(exam('a', 2024)), true);
  assert.equal(countsAsExam(exam('b', 2024, { call: 'extraordinaria', variant: 'suplente' })), true);
  assert.equal(countsAsExam(exam('c', 2024, { call: undefined, variant: 'reserva', session: 'Reserva 2' })), true);
  assert.equal(countsAsExam(exam('d', 2024, { variant: 'incidencias' })), true);
  assert.equal(countsAsExam(exam('e', 2024, { call: undefined, session: 'Titular A' })), true);
  assert.equal(countsAsExam(exam('f', 2027, { call: undefined, variant: 'modelo', session: 'Modelo' })), false);
  assert.equal(countsAsExam(exam('g', 2025, { call: undefined, variant: 'suplente', session: 'Criterios Suplente1-A' })), false);

  const exams = [exam('a', 2024), exam('b', 2025), exam('sin', 2025), exam('m', 2027, { variant: 'modelo', call: undefined })];
  const exercises = [exercise('a', 2024, ['Ácidos']), exercise('b', 2025, ['Ácidos']), exercise('m', 2027, ['Ácidos', 'Redox'])];
  const result = pauFrequency('quimica', exams, exercises);
  assert.equal(result.exams, 2);
  assert.deepEqual(result.years, [2024, 2025]);
  // El modelo de 2027 no cuenta: ni sube «última vez» ni añade «Redox».
  assert.deepEqual(result.topics, [{ topic: 'Ácidos', exams: 2, last: 2025, recent: 1 }]);
});

test('un tema cuenta una vez por examen, con el último año en que salió', () => {
  const exams = [exam('a', 2023), exam('b', 2024), exam('c', 2025), exam('d', 2026)];
  const exercises = [
    exercise('a', 2023, ['Ácidos', 'Redox']),
    exercise('a', 2023, ['Ácidos']),
    exercise('b', 2024, ['Ácidos']),
    exercise('c', 2025, ['Redox']),
    exercise('d', 2026, ['Orgánica']),
    exercise('d', 2026, []),
  ];
  const { topics, exams: total } = pauFrequency('quimica', exams, exercises);
  assert.equal(total, 4);
  assert.deepEqual(topics, [
    { topic: 'Redox', exams: 2, last: 2025, recent: 1 },
    { topic: 'Ácidos', exams: 2, last: 2024, recent: 0 },
    { topic: 'Orgánica', exams: 1, last: 2026, recent: 1 },
  ]);
});

test('orden: más exámenes primero; a igualdad, el más reciente y después por nombre', () => {
  const exams = [exam('a', 2024), exam('b', 2025)];
  const exercises = [exercise('a', 2024, ['Zinc', 'Ácidos', 'Boro']), exercise('b', 2025, ['Ácidos', 'Carbono'])];
  assert.deepEqual(
    pauFrequency('quimica', exams, exercises).topics.map(t => t.topic),
    ['Ácidos', 'Carbono', 'Boro', 'Zinc'],
  );
});

test('los temas genéricos se marcan y no cuentan como temas de verdad', () => {
  for (const topic of ['Cuestiones de química', 'Cuestiones breves', 'Problemas de examen', 'Problemas', 'Láminas de examen', 'Desarrollo de temas'])
    assert.equal(isGenericTopic(topic), true, topic);
  assert.equal(isGenericTopic('Historia del Arte', 'Historia del Arte'), true);
  for (const topic of ['Ácidos y bases', 'Comentario de texto', 'Probabilidad', 'Arte clásico'])
    assert.equal(isGenericTopic(topic, 'Historia del Arte'), false, topic);

  const data = subject(12, i => [['Cuestiones de química'], [i % 2 ? 'Ácidos' : 'Redox'], ['Orgánica']]);
  const result = pauFrequency('quimica', data.exams, data.exercises);
  assert.equal(result.warning, undefined);
  assert.deepEqual(result.topics[0], { topic: 'Cuestiones de química', exams: 12, last: 2021, generic: true });
  assert.deepEqual(
    result.topics.filter(t => !t.generic).map(t => t.topic),
    ['Orgánica', 'Ácidos', 'Redox'],
  );
});

test('una asignatura limpia, con bastantes exámenes, no lleva aviso', () => {
  const data = subject(FREQUENCY_RULES.minExams, i => [['Ácidos'], [i % 3 ? 'Redox' : 'Orgánica'], ['Equilibrio']]);
  assert.equal(pauFrequency('quimica', data.exams, data.exercises).warning, undefined);
});

test('aviso: pocos exámenes', () => {
  const data = subject(FREQUENCY_RULES.minExams - 1, i => [['Ácidos'], [i % 3 ? 'Redox' : 'Orgánica'], ['Equilibrio']]);
  assert.equal(pauFrequency('quimica', data.exams, data.exercises).warning, 'pocos-examenes');
  const empty = pauFrequency('quimica', [exam('m', 2027, { variant: 'modelo' })], [exercise('m', 2027, ['Ácidos'])]);
  assert.deepEqual(empty, { exams: 0, warning: 'pocos-examenes', topics: [] });
});

test('aviso: temas puestos por palabras clave', () => {
  // 1 de cada 3 entradas con topicsAuto: por encima del límite.
  const auto = subject(12, i => [['Ácidos'], [i % 3 ? 'Redox' : 'Orgánica'], ['Equilibrio']]);
  auto.exercises.forEach((e, i) => i % 3 === 0 && (e.topicsAuto = true));
  assert.equal(pauFrequency('fisica', auto.exams, auto.exercises).warning, 'temas-automaticos');
  // Unas pocas no bastan.
  const few = subject(12, i => [['Ácidos'], [i % 3 ? 'Redox' : 'Orgánica'], ['Equilibrio']]);
  few.exercises[0].topicsAuto = true;
  assert.equal(pauFrequency('fisica', few.exams, few.exercises).warning, undefined);
});

test('aviso: casi todo en temas genéricos', () => {
  const data = subject(12, i => [['Láminas de examen'], ['Láminas de examen'], ...(i === 0 ? [['Tangencias'], ['Eje radical']] : [])]);
  assert.equal(pauFrequency('dibujo', data.exams, data.exercises).warning, 'sin-temas');
});

test('aviso: los temas son las partes fijas del examen', () => {
  const data = subject(12, () => [['comprension-lectora'], ['gramatica'], ['writing']]);
  assert.equal(pauFrequency('ingles', data.exams, data.exercises).warning, 'partes-del-examen');
  // Si alguna parte no sale siempre, sí son temas (Lengua: Lengua y discurso solo a veces).
  const lengua = subject(12, i => [['Sintaxis'], ['Literatura'], ['Comentario de texto'], ...(i < 3 ? [['Lengua y discurso']] : [])]);
  assert.equal(pauFrequency('lengua', lengua.exams, lengua.exercises).warning, undefined);
});

test('aviso: temas en revisión para las asignaturas con errores conocidos', () => {
  const [reviewed] = Object.keys(TOPICS_UNDER_REVIEW);
  assert.ok(reviewed, 'hay al menos una asignatura en revisión');
  const data = subject(12, i => [['Ácidos'], [i % 3 ? 'Redox' : 'Orgánica'], ['Equilibrio']]);
  assert.equal(pauFrequency(reviewed, data.exams, data.exercises).warning, 'en-revision');
});

// ---------- Desde siempre y modelo nuevo; tipos; grupos y fuera del temario ----------
import { NEW_MODEL_FROM, isOutOfSyllabus, topicGroup } from './pau-syllabus.ts';

test('dos datos por tema: desde siempre y modelo nuevo (2025 en adelante)', () => {
  assert.equal(NEW_MODEL_FROM, 2025);
  const exams = [exam('a', 2023), exam('b', 2024), exam('c', 2025), exam('d', 2026), exam('m', 2026, { variant: 'modelo' })];
  const exercises = [
    exercise('a', 2023, ['Ácidos']),
    exercise('b', 2024, ['Ácidos', 'Redox']),
    exercise('c', 2025, ['Redox'], { types: [{ topic: 'Redox', type: 'Ajuste' }] }),
    exercise('d', 2026, ['Redox', 'Ácidos'], { types: [{ topic: 'Redox', type: 'Ajuste' }, { topic: 'Redox', type: 'Pila' }] }),
    exercise('m', 2026, ['Ácidos']),
  ];
  const result = pauFrequency('quimica', exams, exercises);
  assert.deepEqual(result.recent, { from: 2025, exams: 2, years: [2025, 2026] });
  assert.deepEqual(result.topics, [
    {
      topic: 'Redox',
      exams: 3,
      last: 2026,
      recent: 2,
      types: [
        { type: 'Ajuste', exams: 2, last: 2026, recent: 2 },
        { type: 'Pila', exams: 1, last: 2026, recent: 1 },
      ],
    },
    { topic: 'Ácidos', exams: 3, last: 2026, recent: 1 },
  ]);
});

test('Filosofía 2026-27: grupos de autores y Tomás de Aquino fuera del temario', () => {
  assert.equal(topicGroup('filosofia', 'Platón'), 'Grupo 1');
  assert.equal(topicGroup('filosofia', 'Ortega y Gasset'), 'Grupo 1');
  assert.equal(topicGroup('filosofia', 'Hannah Arendt'), 'Grupo 2');
  assert.equal(topicGroup('filosofia', 'Kant'), 'Grupo 2');
  assert.equal(topicGroup('filosofia', 'Disertación'), undefined);
  assert.equal(topicGroup('quimica', 'Platón'), undefined);
  assert.equal(isOutOfSyllabus('filosofia', 'Tomás de Aquino'), true);
  assert.equal(isOutOfSyllabus('filosofia', 'Platón'), false);

  const exams = [exam('a', 2024, { subject: 'filosofia' }), exam('b', 2025, { subject: 'filosofia' })];
  const exercises = [
    exercise('a', 2024, ['Tomás de Aquino'], { subject: 'filosofia' }),
    exercise('a', 2024, ['Platón'], { subject: 'filosofia' }),
    exercise('b', 2025, ['Platón'], { subject: 'filosofia' }),
  ];
  const result = pauFrequency('filosofia', exams, exercises);
  // Fuera del temario: sale en «desde siempre», al final, y no cuenta en el modelo nuevo.
  assert.deepEqual(result.topics, [
    { topic: 'Platón', exams: 2, last: 2025, recent: 1, group: 'Grupo 1' },
    { topic: 'Tomás de Aquino', exams: 1, last: 2024, outOfSyllabus: true },
  ]);
});
