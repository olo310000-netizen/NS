import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstYearSubjects, parseCourse, selectedFirstYear, suggestedFirstYear } from './bach-track.ts';
import { firstYearSubjectIds, subjects } from './subjects.ts';

test('cada asignatura de 1.º tiene nombre', () => {
  for (const id of firstYearSubjectIds) assert.ok(subjects[id], id);
  assert.equal(subjects['matematicas-1'], 'Matemáticas I');
});

test('asignaturas de 1.º sugeridas según la modalidad', () => {
  assert.deepEqual(suggestedFirstYear('ciencias').slice(0, 3), ['matematicas-1', 'fisica-quimica-1', 'biologia-1']);
  assert.ok(suggestedFirstYear('sociales').includes('mates-sociales-1'));
  assert.ok(suggestedFirstYear('humanistico').includes('latin-1'));
  for (const track of ['ciencias', 'tecnologico', 'sociales', 'humanistico']) {
    for (const common of ['lengua-1', 'ingles-1', 'filosofia-1', 'educacion-fisica-1']) assert.ok(suggestedFirstYear(track).includes(common), track + ' ' + common);
  }
  assert.deepEqual(suggestedFirstYear('skipped'), firstYearSubjects);
});

test('las de 1.º guardadas mandan; si no hay o están mal, las sugeridas', () => {
  assert.deepEqual(selectedFirstYear('ciencias', JSON.stringify(['latin-1', 'matematicas', 'nada'])), ['latin-1']);
  assert.deepEqual(selectedFirstYear('ciencias', undefined), suggestedFirstYear('ciencias'));
  assert.deepEqual(selectedFirstYear('ciencias', '{roto'), suggestedFirstYear('ciencias'));
});

test('el curso: 1 o 2; si no está guardado, 2 (los alumnos de antes son de 2.º)', () => {
  assert.equal(parseCourse('1'), 1);
  assert.equal(parseCourse('2'), 2);
  assert.equal(parseCourse(undefined), 2);
  assert.equal(parseCourse('3'), 2);
});
