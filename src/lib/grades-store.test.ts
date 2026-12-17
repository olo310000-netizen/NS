import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { migrate } from './migrations.ts';
import { schemaSql, testDb } from './test-d1.ts';
import { GradesError, gradesAction, readGrades } from './grades-store.ts';
import { saveTemplate, templateDataSchema } from './class-templates.ts';
import { TEMPLATE_2BA } from './class-template-2ba.ts';
import { defaultSubjectConfig } from './grades-schema.ts';

async function setup() {
  const db = testDb();
  await migrate(db, schemaSql());
  const act = (body: Record<string, unknown>, user = 'ana') => gradesAction(db, user, body) as Promise<any>;
  return { db, act };
}

let counter = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`;
const note = (subject: string, extra: Record<string, unknown> = {}) => ({
  id: uuid(),
  subject,
  kind: 'nota',
  term: 1,
  category: 'general',
  title: 'Examen',
  date: '2026-10-10',
  mark: 7,
  ...extra,
});

describe('notas con prueba y criterios', () => {
  test('se guardan y se leen la prueba y los criterios', async () => {
    const { db, act } = await setup();
    await act({ action: 'grades_save_subject', subject: 'lengua', config: { ...defaultSubjectConfig(), method: 'criterios', tests: [{ id: 'oral', name: 'Oral', term: 1, criteria: ['3.1'] }] } });
    await act({ action: 'grades_save_item', item: note('lengua', { test: 'oral', criteria: ['1.1', '1.1', ' 2.2 '] }) });
    const data = await readGrades(db, 'ana');
    assert.equal(data.items[0].test, 'oral');
    assert.deepEqual(data.items[0].criteria, ['1.1', '2.2']);
    assert.equal(data.configs.lengua.method, 'criterios');
  });

  test('una prueba que no existe en la asignatura no vale', async () => {
    const { act } = await setup();
    await assert.rejects(act({ action: 'grades_save_item', item: note('lengua', { test: 'nada' }) }), (error: unknown) => {
      assert.ok(error instanceof GradesError);
      assert.match(error.message, /prueba ya no existe/);
      return true;
    });
  });

  test('una subida sin temas no vale', async () => {
    const { act } = await setup();
    await act({
      action: 'grades_save_subject',
      subject: 'matematicas',
      config: { ...defaultSubjectConfig(), method: 'criterios', tests: [{ id: 'subida', name: 'Subida', special: 'subida' }] },
    });
    await assert.rejects(act({ action: 'grades_save_item', item: note('matematicas', { test: 'subida' }) }), /temas/);
    await act({ action: 'grades_save_item', item: note('matematicas', { test: 'subida', criteria: ['Tema 1'] }) });
  });

  test('al quitar una prueba de la configuración, sus notas se quedan sin prueba', async () => {
    const { db, act } = await setup();
    const config = { ...defaultSubjectConfig(), method: 'criterios', tests: [{ id: 'oral', name: 'Oral', criteria: ['3.1'] }] };
    await act({ action: 'grades_save_subject', subject: 'lengua', config });
    await act({ action: 'grades_save_item', item: note('lengua', { test: 'oral' }) });
    await act({ action: 'grades_save_subject', subject: 'lengua', config: { ...config, tests: [] } });
    const data = await readGrades(db, 'ana');
    assert.equal(data.items.length, 1);
    assert.equal(data.items[0].test, '');
  });
});

describe('plantillas de clase', () => {
  test('la vista previa dice qué hay en la plantilla', async () => {
    const { act } = await setup();
    const preview = await act({ action: 'grades_template_get', code: '2ba' });
    assert.equal(preview.code, '2BA');
    assert.equal(preview.version, 1);
    assert.equal(preview.subjects.length, 9);
    assert.match(preview.note, /media de los tres trimestres/);
    await assert.rejects(act({ action: 'grades_template_get', code: 'NADA' }), /ningún|ninguna/);
  });

  test('importar elige asignaturas, conserva objetivos y notas, y crea las propias', async () => {
    const { db, act } = await setup();
    await act({
      action: 'grades_save_subject',
      subject: 'fisica',
      config: { ...defaultSubjectConfig(), termTarget: 7, categories: [{ id: 'general', name: 'General', percent: 100 }] },
    });
    await act({ action: 'grades_save_item', item: note('fisica', { mark: 6 }) });
    // Física (5), Lengua (0) y Laboratorio de Química (7).
    const result = await act({ action: 'grades_apply_template', code: '2BA', subjects: [0, 5, 7] });
    assert.equal(result.applied, 3);
    const data = await readGrades(db, 'ana');
    assert.equal(data.configs.fisica.template?.code, '2BA');
    assert.equal(data.configs.fisica.termTarget, 7);
    assert.deepEqual(
      data.configs.fisica.categories.map(c => c.percent),
      [10, 10, 10, 10, 60],
    );
    // La nota de «General» pasa a la categoría que más pesa (Trimestral).
    assert.equal(data.items.length, 1);
    assert.equal(data.items[0].category, 'trimestral');
    assert.equal(data.configs.lengua.method, 'criterios');
    const lab = Object.entries(data.configs).find(([, config]) => config.name === 'Laboratorio de Química');
    assert.ok(lab && lab[0].startsWith('propia-'));
    assert.deepEqual(data.templates, { '2BA': { name: '2.º Bach A', version: 1 } });
  });

  test('si el administrador la cambia, se ve la versión nueva y se aplica a las ya importadas', async () => {
    const { db, act } = await setup();
    await act({ action: 'grades_apply_template', code: '2BA', subjects: [5, 7] });
    const changed = templateDataSchema.parse(TEMPLATE_2BA);
    changed.subjects[5].config.categories = [{ id: 'general', name: 'General', percent: 100 }];
    changed.subjects[5].config.tests = [];
    await saveTemplate(db, '2BA', changed);
    assert.equal((await readGrades(db, 'ana')).templates?.['2BA'].version, 2);
    // Sin lista de asignaturas: las que ya vienen de la plantilla, sin duplicar las propias.
    const result = await act({ action: 'grades_apply_template', code: '2BA' });
    assert.equal(result.applied, 2);
    const data = await readGrades(db, 'ana');
    assert.equal(data.configs.fisica.template?.version, 2);
    assert.equal(data.configs.fisica.categories.length, 1);
    assert.equal(Object.values(data.configs).filter(config => config.name === 'Laboratorio de Química').length, 1);
  });

  test('sin asignaturas elegidas no hace nada', async () => {
    const { act } = await setup();
    await assert.rejects(act({ action: 'grades_apply_template', code: '2BA' }), /Elige/);
    await assert.rejects(act({ action: 'grades_apply_template', code: '2BA', subjects: [99] }), GradesError);
  });
});

test('una configuración guardada con JSON roto no impide leer las notas', async () => {
  const { db } = await setup();
  await db.prepare("INSERT INTO subject_grading (user_id, subject, config, updated_at) VALUES ('ana', 'fisica', '{roto', '2026-12-01')").run();
  const data = await readGrades(db, 'ana');
  assert.deepEqual(data.configs, {});
  assert.deepEqual(data.templates, {});
});
