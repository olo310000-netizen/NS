import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_DISMISSED,
  addDismissed,
  defaultSubjectConfig,
  dismissedKeySchema,
  firstYearSchema,
  gradeItemSchema,
  isCustomSubject,
  newCustomSubjectId,
  parseStoredConfig,
  parseStoredGrades,
  subjectConfigSchema,
} from './grades-schema.ts';

const ENGLISH = /\b(Expected|Invalid|Required|must|received|String|Number|Array|characters?)\b/;

function firstMessage(result: { success: boolean; error?: { issues: { message: string }[] } }): string {
  assert.equal(result.success, false, 'se esperaba un error de validación');
  return result.error!.issues[0].message;
}

const validItem = {
  id: '3f1c2b9e-8a4d-4c1e-9f2a-1b2c3d4e5f60',
  subject: 'matematicas',
  kind: 'nota',
  term: 1,
  category: 'general',
  title: 'Examen tema 1',
  date: '2026-10-15',
  mark: 7.25,
  weight: 1,
};

describe('subjectConfigSchema', () => {
  test('rellena los valores por defecto', () => {
    const config = subjectConfigSchema.parse({ categories: [{ id: 'general', name: 'General', percent: 100 }] });
    assert.equal(config.mode, 'trimestres');
    assert.equal(config.retakePolicy, 'la_mas_alta');
    assert.deepEqual(config.termWeights, [1, 1, 1]);
    assert.equal(config.countsForMean, true);
    assert.equal(config.termTarget, null);
    assert.equal(config.courseTarget, null);
  });

  test('la plantilla por defecto es "General" al 100 % y es válida', () => {
    const config = defaultSubjectConfig();
    assert.deepEqual(config.categories, [{ id: 'general', name: 'General', percent: 100 }]);
    assert.equal(subjectConfigSchema.safeParse(config).success, true);
  });

  test('no deja guardar si los porcentajes no suman 100', () => {
    const message = firstMessage(subjectConfigSchema.safeParse({
      categories: [{ id: 'ex', name: 'Exámenes', percent: 70 }, { id: 'tr', name: 'Trabajos', percent: 20 }],
    }));
    assert.match(message, /suman 90 %/);
    assert.match(message, /100 %/);
  });

  test('no admite dos categorías con el mismo nombre', () => {
    const message = firstMessage(subjectConfigSchema.safeParse({
      categories: [{ id: 'a', name: 'Exámenes', percent: 50 }, { id: 'b', name: 'exámenes ', percent: 50 }],
    }));
    assert.match(message, /mismo nombre/);
  });

  test('al menos un trimestre tiene que tener peso', () => {
    const message = firstMessage(subjectConfigSchema.safeParse({
      ...defaultSubjectConfig(),
      termWeights: [0, 0, 0],
    }));
    assert.match(message, /trimestre/);
  });

  test('los objetivos van de 0 a 10', () => {
    assert.match(firstMessage(subjectConfigSchema.safeParse({ ...defaultSubjectConfig(), courseTarget: 11 })), /10/);
    assert.equal(subjectConfigSchema.safeParse({ ...defaultSubjectConfig(), termTarget: 6.5, courseTarget: null }).success, true);
  });
});

describe('gradeItemSchema', () => {
  test('acepta una nota válida y pone peso 1 si no viene', () => {
    const { weight, ...withoutWeight } = validItem;
    assert.equal(weight, 1);
    assert.equal(gradeItemSchema.parse(withoutWeight).weight, 1);
  });

  test('la nota va de 0 a 10 con dos decimales como mucho', () => {
    assert.match(firstMessage(gradeItemSchema.safeParse({ ...validItem, mark: 10.5 })), /10/);
    assert.match(firstMessage(gradeItemSchema.safeParse({ ...validItem, mark: 7.125 })), /dos decimales/);
    assert.equal(gradeItemSchema.safeParse({ ...validItem, mark: 0 }).success, true);
  });

  test('una nota necesita categoría y trimestre del 1 al 3', () => {
    assert.match(firstMessage(gradeItemSchema.safeParse({ ...validItem, category: '' })), /categoría/);
    assert.match(firstMessage(gradeItemSchema.safeParse({ ...validItem, term: 0 })), /trimestre/);
  });

  test('la recuperación final no lleva trimestre y se guarda sin categoría ni peso', () => {
    const retake = gradeItemSchema.parse({ ...validItem, kind: 'recuperacion_final', term: 0, weight: 3 });
    assert.equal(retake.category, '');
    assert.equal(retake.weight, 1);
    assert.match(firstMessage(gradeItemSchema.safeParse({ ...validItem, kind: 'recuperacion_final', term: 2 })), /final/);
  });

  test('la recuperación de trimestre necesita un trimestre del 1 al 3', () => {
    assert.equal(gradeItemSchema.safeParse({ ...validItem, kind: 'recuperacion_trimestre', term: 2 }).success, true);
    assert.match(firstMessage(gradeItemSchema.safeParse({ ...validItem, kind: 'recuperacion_trimestre', term: 0 })), /trimestre/);
  });

  test('admite asignaturas propias y rechaza las que no existen', () => {
    assert.equal(gradeItemSchema.safeParse({ ...validItem, subject: newCustomSubjectId() }).success, true);
    assert.match(firstMessage(gradeItemSchema.safeParse({ ...validItem, subject: 'general' })), /asignatura/);
    assert.match(firstMessage(gradeItemSchema.safeParse({ ...validItem, subject: 'propia-x' })), /asignatura/);
  });
});

describe('firstYearSchema', () => {
  test('la media de 1.º y el número de asignaturas son opcionales', () => {
    assert.deepEqual(firstYearSchema.parse({}), { mean: null, subjects: null });
    assert.deepEqual(firstYearSchema.parse({ mean: 7.4, subjects: 11 }), { mean: 7.4, subjects: 11 });
  });

  test('el número de asignaturas es un entero positivo', () => {
    assert.match(firstMessage(firstYearSchema.safeParse({ mean: 7, subjects: 2.5 })), /entero/);
    assert.match(firstMessage(firstYearSchema.safeParse({ mean: 7, subjects: 0 })), /al menos 1 asignatura/);
  });
});

describe('todos los mensajes de error están en español', () => {
  const cases: [string, { safeParse(value: unknown): { success: boolean; error?: { issues: { message: string }[] } } }, unknown][] = [
    ['nota vacía', gradeItemSchema, {}],
    ['nota que no es un objeto', gradeItemSchema, 'hola'],
    ['nota con tipos raros', gradeItemSchema, { ...validItem, id: 5, mark: 'siete', date: 'mañana', kind: 'otra', term: 'uno' }],
    ['título demasiado largo', gradeItemSchema, { ...validItem, title: 'x'.repeat(200) }],
    ['fecha imposible', gradeItemSchema, { ...validItem, date: '2026-02-30' }],
    ['peso negativo', gradeItemSchema, { ...validItem, weight: -1 }],
    ['configuración vacía', subjectConfigSchema, {}],
    ['configuración con tipos raros', subjectConfigSchema, { categories: 'x', mode: 'otro', termWeights: [1], retakePolicy: 5, countsForMean: 'sí' }],
    ['categoría mal formada', subjectConfigSchema, { categories: [{ id: '', name: '', percent: 'mucho' }] }],
    ['demasiadas categorías', subjectConfigSchema, { categories: Array.from({ length: 11 }, (_, i) => ({ id: 'c' + i, name: 'C' + i, percent: 100 / 11 })) }],
    ['media de 1.º con tipos raros', firstYearSchema, { mean: 'ocho', subjects: 'diez' }],
  ];

  for (const [name, schema, value] of cases) {
    test(name, () => {
      const result = schema.safeParse(value);
      assert.equal(result.success, false);
      for (const issue of result.error!.issues) {
        assert.doesNotMatch(issue.message, ENGLISH, `mensaje en inglés: "${issue.message}"`);
      }
    });
  }
});

describe('parseStoredGrades', () => {
  test('se salta lo que tiene datos incorrectos, avisa y no rompe la carga', () => {
    const warnings: string[] = [];
    const customId = newCustomSubjectId();
    const data = parseStoredGrades(
      {
        items: [validItem, { ...validItem, id: '00000000-0000-4000-8000-000000000000', mark: 15 }],
        configs: [
          { subject: 'fisica', config: JSON.stringify(defaultSubjectConfig()) },
          { subject: 'quimica', config: '{esto no es json' },
          { subject: customId, config: JSON.stringify({ ...defaultSubjectConfig(), name: 'Latín II' }) },
          { subject: newCustomSubjectId(), config: JSON.stringify(defaultSubjectConfig()) },
          { subject: 'inventada', config: JSON.stringify(defaultSubjectConfig()) },
        ],
        firstYear: '{roto',
      },
      message => warnings.push(message),
    );
    assert.deepEqual(data.items.map(item => item.id), [validItem.id]);
    assert.deepEqual(Object.keys(data.configs).sort(), [customId, 'fisica'].sort());
    assert.equal(data.configs[customId].name, 'Latín II');
    assert.deepEqual(data.firstYear, { mean: null, subjects: null });
    assert.equal(warnings.length, 5);
  });

  test('lee la media de 1.º guardada', () => {
    const data = parseStoredGrades({ items: [], configs: [], firstYear: JSON.stringify({ mean: 7.8, subjects: 10 }) });
    assert.deepEqual(data.firstYear, { mean: 7.8, subjects: 10 });
  });

  test('lee los avisos descartados y, si están rotos, empieza sin ninguno', () => {
    const ok = parseStoredGrades({ items: [], configs: [], firstYear: null, dismissed: JSON.stringify(['examen:abc']) });
    assert.deepEqual(ok.dismissed, ['examen:abc']);
    const warnings: string[] = [];
    const broken = parseStoredGrades({ items: [], configs: [], firstYear: null, dismissed: '{roto' }, message => warnings.push(message));
    assert.deepEqual(broken.dismissed, []);
    assert.equal(warnings.length, 1);
    assert.deepEqual(parseStoredGrades({ items: [], configs: [], firstYear: null }).dismissed, []);
  });

  test('las notas antiguas sin examen enlazado se leen con entryId vacío', () => {
    const data = parseStoredGrades({ items: [{ ...validItem, entryId: null }], configs: [], firstYear: null });
    assert.equal(data.items[0].entryId, '');
  });
});

describe('enlace con la Agenda', () => {
  test('una nota puede llevar el id del examen de la Agenda', () => {
    assert.equal(gradeItemSchema.parse({ ...validItem, entryId: 'plan-abc-1' }).entryId, 'plan-abc-1');
    assert.equal(gradeItemSchema.parse(validItem).entryId, '');
  });

  test('el id del examen tiene un tamaño máximo', () => {
    assert.equal(gradeItemSchema.safeParse({ ...validItem, entryId: 'x'.repeat(181) }).success, false);
  });
});

describe('avisos descartados', () => {
  test('añade la clave al final y no la repite', () => {
    assert.deepEqual(addDismissed(['a', 'b'], 'c'), ['a', 'b', 'c']);
    assert.deepEqual(addDismissed(['a', 'b'], 'a'), ['b', 'a']);
  });

  test(`guarda como mucho ${MAX_DISMISSED}: se olvidan los más antiguos`, () => {
    const many = Array.from({ length: MAX_DISMISSED }, (_, index) => 'k' + index);
    const result = addDismissed(many, 'nuevo');
    assert.equal(result.length, MAX_DISMISSED);
    assert.equal(result[0], 'k1');
    assert.equal(result.at(-1), 'nuevo');
  });

  test('la clave no puede estar vacía ni ser enorme', () => {
    assert.equal(dismissedKeySchema.safeParse('').success, false);
    assert.equal(dismissedKeySchema.safeParse('x'.repeat(201)).success, false);
    assert.doesNotMatch(firstMessage(dismissedKeySchema.safeParse(3)), ENGLISH);
  });
});

test('isCustomSubject reconoce los ids de asignaturas propias', () => {
  assert.equal(isCustomSubject(newCustomSubjectId()), true);
  assert.equal(isCustomSubject('matematicas'), false);
  assert.equal(isCustomSubject('propia-'), false);
});

test('1.º: se pueden poner notas y configurar las asignaturas de 1.º', () => {
  const item = gradeItemSchema.safeParse({ id: '00000000-0000-4000-8000-000000000101', subject: 'fisica-quimica-1', kind: 'nota', term: 1, category: 'general', title: 'Examen', date: '2026-10-01', mark: 7 });
  assert.equal(item.success, true);
  assert.ok(parseStoredConfig('matematicas-1', JSON.stringify(defaultSubjectConfig())));
  assert.equal(gradeItemSchema.safeParse({ id: '00000000-0000-4000-8000-000000000102', subject: 'inventada-1', kind: 'nota', term: 1, category: 'general', title: 'x', date: '2026-10-01', mark: 7 }).success, false);
});

test('las asignaturas propias guardan su curso; las de antes son de 2.º', () => {
  const old = { ...defaultSubjectConfig('Latín II') } as Record<string, unknown>;
  delete old.course;
  assert.equal(subjectConfigSchema.parse(old).course, 2);
  assert.equal(subjectConfigSchema.parse({ ...defaultSubjectConfig('Cultura Clásica'), course: 1 }).course, 1);
  assert.equal(subjectConfigSchema.safeParse({ ...defaultSubjectConfig('x'), course: 3 }).success, false);
  assert.equal(defaultSubjectConfig('Psicología', 1).course, 1);
});

describe('por criterios y pruebas', () => {
  const general = [{ id: 'general', name: 'General', percent: 100 }];
  const test1 = { id: 'ex1', name: 'Examen 1', term: 1, criteria: ['2.1', ' 3.1 ', '2.1'] };

  test('método por criterios con sus pruebas; los criterios, sin espacios ni repetidos', () => {
    const config = subjectConfigSchema.parse({ categories: general, method: 'criterios', tests: [test1, { id: 'rec1', name: 'Recuperación', averageWith: 'ex1', criteria: ['2.1'] }] });
    assert.equal(config.method, 'criterios');
    assert.deepEqual(config.tests[0], { id: 'ex1', name: 'Examen 1', term: 1, category: '', criteria: ['2.1', '3.1'], special: '', averageWith: '' });
    assert.equal(config.tests[1].term, 0);
    assert.equal(config.template, null);
    // Lo de antes (sin método ni pruebas) sigue valiendo: por categorías, sin pruebas.
    const old = subjectConfigSchema.parse({ categories: general });
    assert.equal(old.method, 'categorias');
    assert.deepEqual(old.tests, []);
  });

  test('las pruebas: ids sin repetir, «hace media con» una prueba que existe y categorías que existen', () => {
    assert.match(firstMessage(subjectConfigSchema.safeParse({ categories: general, tests: [test1, test1] })), /prueba repetida/i);
    assert.match(
      firstMessage(subjectConfigSchema.safeParse({ categories: general, tests: [{ ...test1, averageWith: 'nada' }] })),
      /hace media con una prueba que no existe/,
    );
    assert.match(firstMessage(subjectConfigSchema.safeParse({ categories: general, tests: [{ ...test1, category: 'otra' }] })), /categoría que no existe/);
    assert.equal(subjectConfigSchema.safeParse({ categories: general, tests: [{ ...test1, special: 'magia' }] }).success, false);
  });

  test('una nota puede llevar su prueba y sus criterios (la subida, los temas que sube)', () => {
    const item = gradeItemSchema.parse({ ...validItem, test: 'subida', criteria: ['Tema 1', 'Tema 2'] });
    assert.equal(item.test, 'subida');
    assert.deepEqual(item.criteria, ['Tema 1', 'Tema 2']);
    const plain = gradeItemSchema.parse(validItem);
    assert.equal(plain.test, '');
    assert.deepEqual(plain.criteria, []);
  });

  test('de dónde viene la configuración (plantilla de clase)', () => {
    const config = subjectConfigSchema.parse({ categories: general, template: { code: '2BA', version: 3 } });
    assert.deepEqual(config.template, { code: '2BA', version: 3 });
    assert.equal(subjectConfigSchema.safeParse({ categories: general, template: { code: 'no vale', version: 1 } }).success, false);
  });
});
