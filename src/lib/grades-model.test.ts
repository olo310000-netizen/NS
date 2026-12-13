import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeGrades } from './grades-model.ts';
import { defaultSubjectConfig } from './grades-schema.ts';
import type { GradeItem, GradesData } from './grades-schema.ts';

const latin = 'propia-11111111-1111-4111-8111-111111111111';
const religion = 'propia-22222222-2222-4222-8222-222222222222';

let counter = 0;
const nota = (subject: string, term: number, mark: number): GradeItem => ({
  id: `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
  subject, kind: 'nota', term, category: 'general', title: 'Examen', date: '2026-10-01', mark, weight: 1, entryId: '',
});

const data: GradesData = {
  items: [nota('matematicas', 1, 8), nota('fisica', 1, 6), nota('quimica', 1, 2), nota(latin, 1, 9), nota(religion, 1, 3)],
  configs: {
    [latin]: defaultSubjectConfig('Latín II'),
    [religion]: { ...defaultSubjectConfig('Religión'), countsForMean: false },
  },
  firstYear: { mean: 7, subjects: 10 },
  dismissed: [],
};

test('muestra las asignaturas de la PAU elegidas y después las propias por orden alfabético', () => {
  const summary = summarizeGrades(data, ['matematicas', 'fisica']);
  assert.deepEqual(summary.subjects.map(subject => subject.name), ['Matemáticas II', 'Física', 'Latín II', 'Religión']);
  assert.deepEqual(summary.subjects.map(subject => subject.custom), [false, false, true, true]);
});

test('las asignaturas de la PAU sin configurar usan la plantilla "General" al 100 %', () => {
  const [maths] = summarizeGrades(data, ['matematicas']).subjects;
  assert.deepEqual(maths.config.categories, [{ id: 'general', name: 'General', percent: 100 }]);
  assert.equal(maths.score.final.value, 8);
});

test('la media de 2.º cuenta solo las asignaturas elegidas que cuentan para la media', () => {
  // Matemáticas 8, Física 6, Latín II 9. Química no está elegida y Religión no cuenta: (8 + 6 + 9) / 3
  const summary = summarizeGrades(data, ['matematicas', 'fisica']);
  assert.equal(summary.second.count, 3);
  assert.ok(Math.abs((summary.second.value ?? 0) - 23 / 3) < 1e-9);
});

test('calcula la media de Bachillerato con la media de 1.º', () => {
  // (7·10 + 23) / (10 + 3) = 93 / 13
  const summary = summarizeGrades(data, ['matematicas', 'fisica']);
  assert.ok(Math.abs((summary.bach.value ?? 0) - 93 / 13) < 1e-9);
  assert.equal(summary.bach.approximate, false);
});

test('cada asignatura propia tiene siempre el mismo color', () => {
  const first = summarizeGrades(data, []).subjects.find(subject => subject.id === latin);
  const again = summarizeGrades({ ...data, configs: { [latin]: defaultSubjectConfig('Latín II') } }, ['fisica']).subjects.find(subject => subject.id === latin);
  assert.match(first!.color, /^#[0-9a-f]{6}$/);
  assert.equal(first!.color, again!.color);
});
