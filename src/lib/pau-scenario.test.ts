import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyScenario, scenarioSchema, scenarioWithOfficialMean } from './pau-scenario.ts';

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
