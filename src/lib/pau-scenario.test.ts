import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coursesMean, emptyScenario, scenarioSchema, scenarioWithOfficialMean } from './pau-scenario.ts';

test('sin escenario guardado, crea uno con la media de Bachillerato como media oficial', () => {
  for (const saved of [null, '']) {
    const scenario = scenarioWithOfficialMean(saved, 7.3363);
    assert.equal(scenario.official, '7.34');
    assert.equal(scenario.mode, 'official');
    assert.deepEqual(scenario.grades, emptyScenario.grades);
    assert.equal(scenarioSchema.safeParse(scenario).success, true);
  }
});

test('conserva lo demás del escenario guardado', () => {
  const saved = JSON.stringify({ ...emptyScenario, first: '7', second: '8', mode: 'courses', grades: ['6', '7', '8', '9'], target: '12.5' });
  const scenario = scenarioWithOfficialMean(saved, 8.1);
  assert.equal(scenario.official, '8.10');
  assert.equal(scenario.mode, 'official');
  assert.deepEqual(scenario.grades, ['6', '7', '8', '9']);
  assert.equal(scenario.target, '12.5');
  assert.equal(scenario.first, '7');
});

test('si el escenario guardado está roto, empieza de cero', () => {
  const scenario = scenarioWithOfficialMean('{roto', 6);
  assert.equal(scenario.official, '6.00');
  assert.equal(scenario.target, '');
});

test('por cursos: media de todas las asignaturas de los dos cursos, como en Notas', () => {
  assert.deepEqual(coursesMean({ first: '8', second: '6', firstCount: '10', secondCount: '10' }), { value: 7, approximate: false });
  // 12 asignaturas de 1.º con 8 y 8 de 2.º con 6: (96 + 48) / 20.
  const mean = coursesMean({ first: '8', second: '6', firstCount: '12', secondCount: '8' });
  assert.equal(mean.approximate, false);
  assert.ok(Math.abs(mean.value! - 7.2) < 1e-9);
});

test('por cursos sin el número de asignaturas: media simple, marcada como aproximada', () => {
  assert.deepEqual(coursesMean({ first: '8', second: '6', firstCount: '', secondCount: '10' }), { value: 7, approximate: true });
  assert.deepEqual(coursesMean({ first: '', second: '6', firstCount: '10', secondCount: '10' }), { value: null, approximate: false });
});

test('un escenario guardado antes, sin número de asignaturas, sigue valiendo', () => {
  const { firstCount: _a, secondCount: _b, ...old } = scenarioSchema.parse(emptyScenario);
  const parsed = scenarioSchema.parse({ ...old, first: '7' });
  assert.equal(parsed.firstCount, '');
  assert.equal(parsed.secondCount, '');
});
