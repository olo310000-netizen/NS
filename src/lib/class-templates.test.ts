import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { migrate } from './migrations.ts';
import { schemaSql, testDb } from './test-d1.ts';
import { TEMPLATE_2BA } from './class-template-2ba.ts';
import {
  deleteTemplate,
  listTemplates,
  readTemplate,
  saveTemplate,
  templateCodeSchema,
  templateDataSchema,
  templatePreview,
  type ClassTemplate,
} from './class-templates.ts';
import { defaultSubjectConfig, subjectConfigSchema } from './grades-schema.ts';
import { subjectScore } from './grades-math.ts';

async function setup() {
  const db = testDb();
  await migrate(db, schemaSql());
  return db;
}

describe('plantilla 2BA', () => {
  test('cumple el esquema y la migración la guarda con la versión 1', async () => {
    const parsed = templateDataSchema.parse(TEMPLATE_2BA);
    assert.equal(parsed.subjects.length, 9);
    const db = await setup();
    const template = await readTemplate(db, '2BA');
    assert.ok(template);
    assert.equal(template.version, 1);
    assert.equal(template.name, '2.º Bach A');
    assert.deepEqual(
      template.data.subjects.map(entry => entry.subject || entry.config.name),
      ['lengua', 'filosofia', 'tecnologia', 'matematicas', 'ingles', 'fisica', 'historia', 'Laboratorio de Química', 'Educación Física'],
    );
  });

  test('Lengua da 5,84 con el comentario (4,45) y la exposición (8,5)', () => {
    const lengua = templateDataSchema.parse(TEMPLATE_2BA).subjects[0].config;
    const note = (test: string, mark: number) => ({ kind: 'nota' as const, term: 1, category: 'general', mark, weight: 1, date: '2026-10-10', test });
    const score = subjectScore(lengua, [note('comentario-1', 4.45), note('exposicion-oral', 8.5)]);
    assert.equal(Math.round((score.terms[0].value as number) * 100) / 100, 5.84);
  });

  test('Tecnología: la recuperación hace media con su examen y el trabajo no cuenta', () => {
    const tecnologia = templateDataSchema.parse(TEMPLATE_2BA).subjects[2].config;
    const note = (test: string, mark: number) => ({ kind: 'nota' as const, term: 1, category: 'general', mark, weight: 1, date: '2026-10-10', test });
    // Examen 3 (4.3) 4 y su recuperación 6 → 4.3 = 5; trabajo 10 no cuenta.
    const score = subjectScore(tecnologia, [note('examen-3', 4), note('recuperacion-hidraulica', 6), note('trabajo', 10)]);
    assert.equal(score.terms[0].value, 5);
  });
});

describe('guardar, listar y borrar', () => {
  const data = (name = 'Prueba') =>
    templateDataSchema.parse({ name, subjects: [{ subject: 'fisica', config: defaultSubjectConfig() }] });

  test('la versión sube solo cuando cambian los datos', async () => {
    const db = await setup();
    assert.deepEqual(await saveTemplate(db, 'X1', data()), { code: 'X1', version: 1 });
    assert.deepEqual(await saveTemplate(db, 'X1', data()), { code: 'X1', version: 1 });
    assert.deepEqual(await saveTemplate(db, 'X1', data('Otra')), { code: 'X1', version: 2 });
    const list = await listTemplates(db);
    assert.deepEqual(
      list.map(t => [t.code, t.version, t.users]),
      [
        ['2BA', 1, 0],
        ['X1', 2, 0],
      ],
    );
    assert.equal(await deleteTemplate(db, 'X1'), true);
    assert.equal(await readTemplate(db, 'X1'), null);
  });

  test('cuenta quién la usa', async () => {
    const db = await setup();
    const config = { ...defaultSubjectConfig(), template: { code: '2BA', version: 1 } };
    for (const user of ['ana', 'luis']) {
      await db
        .prepare("INSERT INTO subject_grading (user_id, subject, config, updated_at) VALUES (?, 'fisica', ?, '2026-12-01')")
        .bind(user, JSON.stringify(config))
        .run();
    }
    assert.equal((await listTemplates(db))[0].users, 2);
  });

  test('el código va en mayúsculas y sin espacios', () => {
    assert.equal(templateCodeSchema.parse(' 2ba '), '2BA');
    assert.equal(templateCodeSchema.safeParse('2 BA').success, false);
    assert.equal(templateCodeSchema.safeParse('A').success, false);
  });

  test('asignaturas que no existen, propias sin nombre o repetidas no valen', () => {
    const fails = (subjects: unknown[], message: RegExp) => {
      const result = templateDataSchema.safeParse({ name: 'P', subjects });
      assert.equal(result.success, false);
      assert.match(result.error!.issues.map(issue => issue.message).join(' '), message);
    };
    fails([{ subject: 'astrologia', config: defaultSubjectConfig() }], /no existe/);
    fails([{ subject: '', config: defaultSubjectConfig() }], /nombre/);
    fails(
      [
        { subject: 'fisica', config: defaultSubjectConfig() },
        { subject: 'fisica', config: defaultSubjectConfig() },
      ],
      /repetida/,
    );
  });

  test('la plantilla no lleva objetivos ni la marca de otra plantilla', () => {
    const config = { ...defaultSubjectConfig(), termTarget: 7, template: { code: 'OTRA', version: 3 } };
    const parsed = templateDataSchema.parse({ name: 'P', subjects: [{ subject: 'fisica', config }] });
    assert.equal(parsed.subjects[0].config.termTarget, null);
    assert.equal(parsed.subjects[0].config.template, null);
  });
});

describe('vista previa', () => {
  const template: ClassTemplate = {
    code: '2BA',
    name: '2.º Bach A',
    version: 2,
    updatedAt: '',
    data: templateDataSchema.parse(TEMPLATE_2BA),
  };

  test('dice qué notas cambian de categoría, cuáles pierden su prueba y cuáles no cuentan', () => {
    const fisica = subjectConfigSchema.parse({
      ...defaultSubjectConfig(),
      categories: [
        { id: 'examenes', name: 'Exámenes', percent: 80 },
        { id: 'tareas', name: 'Tareas', percent: 20 },
      ],
      tests: [{ id: 'viejo', name: 'Viejo', criteria: [] }],
      template: { code: '2BA', version: 1 },
    });
    const notes = [
      { subject: 'fisica', kind: 'nota', category: 'examenes', test: 'viejo', criteria: [] },
      { subject: 'fisica', kind: 'nota', category: 'tareas', test: '', criteria: [] },
      { subject: 'lengua', kind: 'nota', category: 'general', test: '', criteria: [] },
      { subject: 'lengua', kind: 'nota', category: 'general', test: '', criteria: ['1.1'] },
    ];
    const preview = templatePreview(template, { fisica }, notes);
    const byName = (name: string) => preview.find(row => row.name === name)!;
    const physics = byName('Física');
    assert.equal(physics.exists, true);
    assert.equal(physics.linked, true);
    assert.equal(physics.upToDate, false);
    assert.equal(physics.notes, 2);
    assert.equal(physics.moved, 1); // «examenes» no está en la plantilla; «tareas», sí
    assert.equal(physics.unlinked, 1);
    const lengua = byName('Lengua Castellana y Literatura II');
    assert.equal(lengua.exists, false);
    assert.equal(lengua.method, 'criterios');
    assert.equal(lengua.withoutTest, 1);
    const lab = byName('Laboratorio de Química');
    assert.equal(lab.custom, true);
    assert.equal(lab.target, '');
  });
});

test('una configuración con JSON roto no impide listar las plantillas', async () => {
  const db = await setup();
  await db.prepare("INSERT INTO subject_grading (user_id, subject, config, updated_at) VALUES ('ana', 'fisica', '{roto', '2026-12-01')").run();
  assert.equal((await listTemplates(db))[0].users, 0);
});
