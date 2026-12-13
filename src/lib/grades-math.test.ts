import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRetake,
  bachilleratoMean,
  percentTotal,
  percentsAddUp,
  secondYearMean,
  subjectScore,
  termScore,
  weightedMean,
} from './grades-math.ts';
import type { GradingRules, MarkEntry, Score } from './grades-math.ts';

// Las cifras esperadas están calculadas a mano en el comentario de cada caso.

function near(actual: number | null, expected: number) {
  assert.notEqual(actual, null, `se esperaba ${expected} y salió null`);
  assert.ok(Math.abs((actual as number) - expected) < 1e-9, `se esperaba ${expected} y salió ${actual}`);
}

const seventyThirty = (extra: Partial<GradingRules> = {}): GradingRules => ({
  categories: [
    { id: 'ex', name: 'Exámenes', percent: 70 },
    { id: 'tr', name: 'Trabajos', percent: 30 },
  ],
  mode: 'trimestres',
  termWeights: [1, 1, 1],
  retakePolicy: 'la_mas_alta',
  ...extra,
});

const singleCategory = (extra: Partial<GradingRules> = {}): GradingRules => ({
  ...seventyThirty(extra),
  categories: [{ id: 'general', name: 'General', percent: 100 }],
});

const nota = (term: number, category: string, mark: number, weight = 1): MarkEntry => ({
  kind: 'nota', term, category, mark, weight, date: '2026-10-01',
});
const termRetake = (term: number, mark: number, date = '2026-12-20'): MarkEntry => ({
  kind: 'recuperacion_trimestre', term, category: '', mark, weight: 1, date,
});
const finalRetake = (mark: number, date = '2027-06-20'): MarkEntry => ({
  kind: 'recuperacion_final', term: 0, category: '', mark, weight: 1, date,
});

describe('weightedMean', () => {
  test('sin notas no hay media', () => {
    assert.equal(weightedMean([]), null);
  });

  test('con pesos iguales es la media aritmética', () => {
    near(weightedMean([{ mark: 8, weight: 1 }, { mark: 6, weight: 1 }]), 7);
  });

  test('una nota con peso 2 cuenta el doble', () => {
    // (8·2 + 5·1) / 3 = 7
    near(weightedMean([{ mark: 8, weight: 2 }, { mark: 5, weight: 1 }]), 7);
  });

  test('no redondea por dentro', () => {
    // (7 + 8 + 8) / 3 = 7,666…
    near(weightedMean([{ mark: 7, weight: 1 }, { mark: 8, weight: 1 }, { mark: 8, weight: 1 }]), 23 / 3);
  });
});

describe('porcentajes de categorías', () => {
  test('70 + 30 suman 100', () => {
    const { categories } = seventyThirty();
    assert.equal(percentTotal(categories), 100);
    assert.equal(percentsAddUp(categories), true);
  });

  test('70 + 20 no suman 100', () => {
    const categories = [{ id: 'a', name: 'A', percent: 70 }, { id: 'b', name: 'B', percent: 20 }];
    assert.equal(percentTotal(categories), 90);
    assert.equal(percentsAddUp(categories), false);
  });

  test('admite decimales que suman 100 exactos', () => {
    const categories = [33.33, 33.33, 33.34].map((percent, i) => ({ id: String(i), name: String(i), percent }));
    assert.equal(percentsAddUp(categories), true);
    const short = [33.33, 33.33, 33.33].map((percent, i) => ({ id: String(i), name: String(i), percent }));
    assert.equal(percentsAddUp(short), false);
  });
});

describe('termScore', () => {
  test('un trimestre sin notas no tiene nota ni es provisional', () => {
    const score = termScore(seventyThirty(), [], 1);
    assert.equal(score.value, null);
    assert.equal(score.provisional, false);
    assert.deepEqual(score.categories.map(c => c.mean), [null, null]);
  });

  test('si falta una categoría, cuenta solo la que tiene notas y es provisional', () => {
    // Solo Exámenes: (6 + 8) / 2 = 7. Trabajos vacía.
    const score = termScore(seventyThirty(), [nota(1, 'ex', 6), nota(1, 'ex', 8)], 1);
    near(score.value, 7);
    assert.equal(score.provisional, true);
    assert.equal(score.categories[0].count, 2);
    near(score.categories[0].mean, 7);
    assert.equal(score.categories[1].mean, null);
    assert.equal(score.categories[1].count, 0);
  });

  test('aplica pesos dentro de la categoría y porcentajes entre categorías', () => {
    // Exámenes: (6·1 + 9·2) / 3 = 8. Trabajos: 5. Trimestre: 0,7·8 + 0,3·5 = 7,1
    const score = termScore(seventyThirty(), [nota(1, 'ex', 6), nota(1, 'ex', 9, 2), nota(1, 'tr', 5)], 1);
    near(score.value, 7.1);
    assert.equal(score.provisional, false);
  });

  test('ignora notas de otros trimestres y de categorías que no existen', () => {
    // 0,7·6 + 0,3·8 = 6,6
    const entries = [nota(1, 'ex', 6), nota(1, 'tr', 8), nota(2, 'ex', 10), nota(1, 'borrada', 0)];
    near(termScore(seventyThirty(), entries, 1).value, 6.6);
  });

  test('la recuperación del trimestre se aplica y deja de ser provisional', () => {
    // Antes: solo Exámenes 4,4 (provisional). Recuperación 6 con "la más alta": 6
    const score = termScore(seventyThirty(), [nota(1, 'ex', 4.4), termRetake(1, 6)], 1);
    near(score.beforeRetake, 4.4);
    near(score.retake, 6);
    near(score.value, 6);
    assert.equal(score.provisional, false);
  });

  test('si hay dos recuperaciones del mismo trimestre, cuenta la más reciente', () => {
    const entries = [nota(1, 'general', 4), termRetake(1, 9, '2026-12-01'), termRetake(1, 5, '2026-12-20')];
    near(termScore(singleCategory({ retakePolicy: 'sustituye' }), entries, 1).value, 5);
  });
});

describe('applyRetake: las tres políticas', () => {
  test('"sustituye": cuenta la recuperación aunque sea más baja', () => {
    assert.equal(applyRetake('sustituye', 7, 5), 5);
    assert.equal(applyRetake('sustituye', 4, 8), 8);
  });

  test('"la_mas_alta": se queda la mejor de las dos', () => {
    assert.equal(applyRetake('la_mas_alta', 7, 5), 7);
    assert.equal(applyRetake('la_mas_alta', 4, 8), 8);
  });

  test('"maximo_5": la recuperación vale como mucho un 5', () => {
    assert.equal(applyRetake('maximo_5', 3, 8), 5);
    assert.equal(applyRetake('maximo_5', 3, 4), 4);
  });

  test('"maximo_5": nunca baja la nota que ya tenías', () => {
    assert.equal(applyRetake('maximo_5', 6, 8), 6);
    assert.equal(applyRetake('maximo_5', 6, 3), 6);
  });

  test('sin nota previa, cuenta la recuperación según la política', () => {
    assert.equal(applyRetake('sustituye', null, 6), 6);
    assert.equal(applyRetake('la_mas_alta', null, 6), 6);
    assert.equal(applyRetake('maximo_5', null, 8), 5);
  });
});

describe('subjectScore en modo "trimestres"', () => {
  test('sin notas no hay nota final', () => {
    const score = subjectScore(singleCategory(), []);
    assert.equal(score.final.value, null);
    assert.equal(score.final.provisional, false);
    assert.equal(score.hasMarks, false);
  });

  test('si falta un trimestre, media de los que hay y provisional', () => {
    // T1: (6 + 8) / 2 = 7. T2: 5. T3 vacío. Final: (7 + 5) / 2 = 6
    const score = subjectScore(singleCategory(), [nota(1, 'general', 6), nota(1, 'general', 8), nota(2, 'general', 5)]);
    near(score.terms[0].value, 7);
    near(score.terms[1].value, 5);
    assert.equal(score.terms[2].value, null);
    near(score.final.value, 6);
    assert.equal(score.final.provisional, true);
    assert.equal(score.hasMarks, true);
  });

  test('con los tres trimestres y pesos iguales', () => {
    // (7 + 5 + 9) / 3 = 7
    const score = subjectScore(singleCategory(), [nota(1, 'general', 7), nota(2, 'general', 5), nota(3, 'general', 9)]);
    near(score.final.value, 7);
    assert.equal(score.final.provisional, false);
  });

  test('con pesos de trimestre editados', () => {
    // Pesos 1, 1, 2: (7 + 5 + 9·2) / 4 = 7,5
    const rules = singleCategory({ termWeights: [1, 1, 2] });
    const score = subjectScore(rules, [nota(1, 'general', 7), nota(2, 'general', 5), nota(3, 'general', 9)]);
    near(score.final.value, 7.5);
  });

  test('un trimestre con peso 0 no cuenta ni hace provisional la nota', () => {
    // Pesos 0, 0, 1: solo cuenta el 3.º (9). El 1.º (2) se ignora y el 2.º no hace falta.
    const rules = singleCategory({ termWeights: [0, 0, 1] });
    const score = subjectScore(rules, [nota(1, 'general', 2), nota(3, 'general', 9)]);
    near(score.final.value, 9);
    assert.equal(score.final.provisional, false);
  });

  test('un trimestre provisional hace provisional la nota final', () => {
    // T1 solo con Exámenes → provisional aunque estén los tres trimestres
    const entries = [nota(1, 'ex', 7), nota(2, 'ex', 7), nota(2, 'tr', 7), nota(3, 'ex', 7), nota(3, 'tr', 7)];
    const score = subjectScore(seventyThirty(), entries);
    near(score.final.value, 7);
    assert.equal(score.final.provisional, true);
  });

  test('la recuperación de un trimestre cambia la nota final', () => {
    // T1: 4 → recuperación 6 ("la más alta") = 6. T2: 5. T3: 7. Final: (6 + 5 + 7) / 3 = 6
    const entries = [nota(1, 'general', 4), termRetake(1, 6), nota(2, 'general', 5), nota(3, 'general', 7)];
    near(subjectScore(singleCategory(), entries).final.value, 6);
  });
});

describe('subjectScore en modo "continua"', () => {
  // Mismas notas en los dos modos para ver que dan resultados distintos:
  // Exámenes: T1 6, T2 8, T3 10. Trabajos: T1 5, T3 6.
  const entries = [nota(1, 'ex', 6), nota(2, 'ex', 8), nota(3, 'ex', 10), nota(1, 'tr', 5), nota(3, 'tr', 6)];

  test('junta todas las notas del curso y aplica los porcentajes', () => {
    // Exámenes: (6 + 8 + 10) / 3 = 8. Trabajos: (5 + 6) / 2 = 5,5. Final: 0,7·8 + 0,3·5,5 = 7,25
    const score = subjectScore(seventyThirty({ mode: 'continua' }), entries);
    near(score.final.value, 7.25);
    assert.equal(score.final.provisional, false);
    near(score.courseCategories[0].mean, 8);
    near(score.courseCategories[1].mean, 5.5);
  });

  test('las mismas notas en modo "trimestres" dan otra nota', () => {
    // T1: 0,7·6 + 0,3·5 = 5,7. T2: 8 (solo Exámenes). T3: 0,7·10 + 0,3·6 = 8,8. Final: 22,5 / 3 = 7,5
    const score = subjectScore(seventyThirty(), entries);
    near(score.final.value, 7.5);
    assert.equal(score.final.provisional, true);
  });

  test('si falta un trimestre, es provisional', () => {
    const score = subjectScore(singleCategory({ mode: 'continua' }), [nota(1, 'general', 6), nota(2, 'general', 8)]);
    near(score.final.value, 7);
    assert.equal(score.final.provisional, true);
  });

  test('si falta una categoría en todo el curso, es provisional', () => {
    const only = [nota(1, 'ex', 6), nota(2, 'ex', 8), nota(3, 'ex', 7)];
    const score = subjectScore(seventyThirty({ mode: 'continua' }), only);
    near(score.final.value, 7);
    assert.equal(score.final.provisional, true);
  });

  test('la recuperación de un trimestre cambia ese trimestre, pero no la nota final', () => {
    // Final: (3 + 5 + 4) / 3 = 4. El T1 pasa de 3 a 9, pero la final sigue en 4.
    const withRetake = [nota(1, 'general', 3), nota(2, 'general', 5), nota(3, 'general', 4), termRetake(1, 9)];
    const score = subjectScore(singleCategory({ mode: 'continua' }), withRetake);
    near(score.terms[0].value, 9);
    near(score.final.value, 4);
  });
});

describe('recuperación final (extraordinaria)', () => {
  const failed = [nota(1, 'general', 4), nota(2, 'general', 4), nota(3, 'general', 4)];

  test('"la_mas_alta": sube a la nota de la recuperación', () => {
    const score = subjectScore(singleCategory(), [...failed, finalRetake(6)]);
    near(score.final.beforeRetake, 4);
    near(score.final.retake, 6);
    near(score.final.value, 6);
  });

  test('"maximo_5": un 9 en la recuperación deja un 5', () => {
    near(subjectScore(singleCategory({ retakePolicy: 'maximo_5' }), [...failed, finalRetake(9)]).final.value, 5);
  });

  test('"maximo_5": una recuperación peor no baja la nota', () => {
    const entries = [nota(1, 'general', 4.5), nota(2, 'general', 4.5), nota(3, 'general', 4.5), finalRetake(3)];
    near(subjectScore(singleCategory({ retakePolicy: 'maximo_5' }), entries).final.value, 4.5);
  });

  test('"sustituye": cuenta la recuperación aunque sea más baja', () => {
    near(subjectScore(singleCategory({ retakePolicy: 'sustituye' }), [...failed, finalRetake(3)]).final.value, 3);
  });

  test('con recuperación final la nota deja de ser provisional', () => {
    const score = subjectScore(singleCategory(), [nota(1, 'general', 4), finalRetake(5)]);
    near(score.final.value, 5);
    assert.equal(score.final.provisional, false);
  });
});

describe('secondYearMean (media de 2.º)', () => {
  const subject = (value: number | null, provisional = false, countsForMean = true) => ({
    score: { value, provisional } as Score,
    countsForMean,
  });

  test('media aritmética de las asignaturas con nota que cuentan', () => {
    // (8 + 7,5) / 2 = 7,75. La de 3 no cuenta para la media; la vacía no entra.
    const mean = secondYearMean([subject(8), subject(7.5), subject(null), subject(3, false, false)]);
    near(mean.value, 7.75);
    assert.equal(mean.count, 2);
    near(mean.total, 15.5);
  });

  test('es provisional si alguna asignatura que cuenta aún no tiene notas', () => {
    assert.equal(secondYearMean([subject(8), subject(null)]).provisional, true);
  });

  test('es provisional si alguna asignatura es provisional', () => {
    assert.equal(secondYearMean([subject(8), subject(6, true)]).provisional, true);
  });

  test('es definitiva si todas las que cuentan están completas', () => {
    const mean = secondYearMean([subject(8), subject(6), subject(null, false, false)]);
    near(mean.value, 7);
    assert.equal(mean.provisional, false);
  });

  test('sin asignaturas con notas no hay media', () => {
    const mean = secondYearMean([subject(null)]);
    assert.equal(mean.value, null);
    assert.equal(mean.count, 0);
  });
});

describe('bachilleratoMean (media de Bachillerato)', () => {
  const second = { value: 8, count: 6, total: 48, provisional: false };

  test('con el número de asignaturas de 1.º, pondera por asignaturas', () => {
    // (7·10 + 48) / (10 + 6) = 118 / 16 = 7,375
    const mean = bachilleratoMean({ mean: 7, subjects: 10 }, second);
    near(mean.value, 7.375);
    assert.equal(mean.approximate, false);
    assert.equal(mean.provisional, false);
  });

  test('sin el número de asignaturas de 1.º, media simple y aproximada', () => {
    // (7 + 8) / 2 = 7,5
    const mean = bachilleratoMean({ mean: 7, subjects: null }, second);
    near(mean.value, 7.5);
    assert.equal(mean.approximate, true);
  });

  test('sin media de 1.º no hay media de Bachillerato', () => {
    assert.equal(bachilleratoMean({ mean: null, subjects: 10 }, second).value, null);
  });

  test('sin media de 2.º no hay media de Bachillerato', () => {
    const empty = { value: null, count: 0, total: 0, provisional: false };
    assert.equal(bachilleratoMean({ mean: 7, subjects: 10 }, empty).value, null);
  });

  test('si la media de 2.º es provisional, también lo es la de Bachillerato', () => {
    assert.equal(bachilleratoMean({ mean: 7, subjects: 10 }, { ...second, provisional: true }).provisional, true);
  });
});
