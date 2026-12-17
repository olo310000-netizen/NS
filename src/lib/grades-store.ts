// Acceso a D1 de la sección Notas: lectura del espacio del alumno y acciones
// POST /api/workspace con action "grades_*". Todo lo que llega se valida con
// los esquemas de grades-schema.ts.
import {
  CUSTOM_SUBJECT_PREFIX,
  DISMISSED_KEY,
  FIRST_YEAR_KEY,
  MAX_CUSTOM_SUBJECTS,
  MAX_GRADE_ITEMS,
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
import type { GradesData, SubjectConfig } from './grades-schema.ts';
import { MAX_TEMPLATE_SUBJECTS, appliedConfig, mainCategory, matchTarget, readTemplate, templateCodeSchema, templatePreview } from './class-templates.ts';
import * as z from './zod-es.ts';

/** Error con un mensaje pensado para enseñárselo al estudiante. */
export class GradesError extends Error {}

const GRADES_ACTIONS = [
  'grades_save_item',
  'grades_delete_item',
  'grades_save_subject',
  'grades_delete_subject',
  'grades_first_year',
  'grades_dismiss_alert',
  'grades_template_get',
  'grades_apply_template',
] as const;

export const isGradesAction = (action: unknown) => (GRADES_ACTIONS as readonly unknown[]).includes(action);

const uuidSchema = z.string({ error: 'Nota no válida.' }).regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Nota no válida.');
const subjectSchema = z
  .string({ error: 'Falta la asignatura.' })
  .min(1, 'Falta la asignatura.')
  .max(60, 'Asignatura no válida.');

function parseJson(text: unknown): unknown {
  if (typeof text !== 'string') return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Las notas guardan sus criterios en JSON. */
const withCriteria = (rows: Record<string, unknown>[]) => rows.map(row => ({ ...row, criteria: parseJson(row.criteria) ?? [] }));

export async function readGrades(db: D1Database, userId: string): Promise<GradesData> {
  const [items, configs, settings, templates] = await Promise.all([
    db
      .prepare(
        `SELECT id, subject, kind, term, category, title, date, mark, weight, test, criteria, entry_id AS entryId
         FROM grade_items WHERE user_id = ? ORDER BY date, updated_at`,
      )
      .bind(userId)
      .all(),
    db.prepare('SELECT subject, config FROM subject_grading WHERE user_id = ?').bind(userId).all(),
    db
      .prepare('SELECT key, value FROM settings WHERE user_id = ? AND key IN (?, ?)')
      .bind(userId, FIRST_YEAR_KEY, DISMISSED_KEY)
      .all<{ key: string; value: string }>(),
    // Versión actual de las plantillas de clase que usa (para avisar si han cambiado).
    db
      .prepare(
        `SELECT code, name, version FROM class_templates WHERE code IN
          (SELECT DISTINCT json_extract(config, '$.template.code') FROM subject_grading WHERE user_id = ? AND json_valid(config))`,
      )
      .bind(userId)
      .all<{ code: string; name: string; version: number }>(),
  ]);
  const setting = (key: string) => settings.results.find(row => row.key === key)?.value ?? null;
  const data = parseStoredGrades({
    items: withCriteria(items.results),
    configs: configs.results as { subject: unknown; config: unknown }[],
    firstYear: setting(FIRST_YEAR_KEY),
    dismissed: setting(DISMISSED_KEY),
  });
  return { ...data, templates: Object.fromEntries(templates.results.map(row => [row.code, { name: row.name, version: row.version }])) };
}

export async function gradesAction(db: D1Database, userId: string, body: Record<string, unknown>): Promise<unknown> {
  switch (body.action) {
    case 'grades_save_item':
      return saveItem(db, userId, body.item);
    case 'grades_delete_item':
      return deleteItem(db, userId, body.id);
    case 'grades_save_subject':
      return saveSubject(db, userId, body.subject, body.config);
    case 'grades_delete_subject':
      return deleteSubject(db, userId, body.subject);
    case 'grades_first_year':
      return saveFirstYear(db, userId, body.value);
    case 'grades_dismiss_alert':
      return dismissAlert(db, userId, body.key);
    case 'grades_template_get':
      return previewTemplate(db, userId, body.code);
    case 'grades_apply_template':
      return applyTemplate(db, userId, body.code, body.subjects);
    default:
      throw new GradesError('Acción no admitida.');
  }
}

/**
 * Configuración con la que se calculan las notas de una asignatura.
 * Las de la PAU sin configurar usan la plantilla por defecto; una asignatura
 * propia sin fila (o con datos incorrectos) no existe.
 */
async function loadConfig(db: D1Database, userId: string, subject: string): Promise<SubjectConfig | null> {
  const text = await db
    .prepare('SELECT config FROM subject_grading WHERE user_id = ? AND subject = ?')
    .bind(userId, subject)
    .first('config');
  const stored = text === null ? null : parseStoredConfig(subject, text);
  if (stored) return stored;
  return isCustomSubject(subject) ? null : defaultSubjectConfig();
}

async function saveItem(db: D1Database, userId: string, input: unknown) {
  const item = gradeItemSchema.parse(input);
  const config = await loadConfig(db, userId, item.subject);
  if (!config) throw new GradesError('Esa asignatura ya no está en tus notas.');
  if (item.kind === 'nota' && !config.categories.some(category => category.id === item.category)) {
    throw new GradesError('Esa categoría ya no existe en la asignatura. Elige otra.');
  }
  const test = item.test ? config.tests.find(candidate => candidate.id === item.test) : undefined;
  if (item.test && !test) throw new GradesError('Esa prueba ya no existe en la asignatura. Elige otra.');
  if (test?.special === 'subida' && !item.criteria.length && !test.criteria.length) {
    throw new GradesError('Elige qué temas sube esta prueba.');
  }

  const counts = await db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM grade_items WHERE user_id = ?1) AS total,
        (SELECT COUNT(*) FROM grade_items WHERE user_id = ?1 AND id = ?2) AS existing,
        (SELECT COUNT(*) FROM grade_items
          WHERE user_id = ?1 AND id <> ?2 AND subject = ?3 AND kind = ?4 AND term = ?5) AS twins,
        (SELECT COUNT(*) FROM entries WHERE user_id = ?1 AND id = ?6) AS entry,
        (SELECT COUNT(*) FROM grade_items WHERE user_id = ?1 AND id <> ?2 AND entry_id = ?6) AS entryGraded`,
    )
    .bind(userId, item.id, item.subject, item.kind, item.term, item.entryId)
    .first<{ total: number; existing: number; twins: number; entry: number; entryGraded: number }>();
  if (!counts?.existing && (counts?.total ?? 0) >= MAX_GRADE_ITEMS) {
    throw new GradesError(`Has llegado al máximo de ${MAX_GRADE_ITEMS} notas. Borra alguna para añadir más.`);
  }
  if (item.kind !== 'nota' && (counts?.twins ?? 0) > 0) {
    throw new GradesError('Ya tienes esa recuperación. Edítala en vez de añadir otra.');
  }
  if (item.entryId && !counts?.entry) {
    throw new GradesError('Ese examen ya no está en la Agenda.');
  }
  if (item.entryId && (counts?.entryGraded ?? 0) > 0) {
    throw new GradesError('Ese examen ya tiene nota. Edítala en Notas.');
  }

  await db
    .prepare(
      `INSERT INTO grade_items (user_id, id, subject, kind, term, category, title, date, mark, weight, test, criteria, entry_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, id) DO UPDATE SET
         subject = excluded.subject, kind = excluded.kind, term = excluded.term,
         category = excluded.category, title = excluded.title, date = excluded.date,
         mark = excluded.mark, weight = excluded.weight, test = excluded.test,
         criteria = excluded.criteria, entry_id = excluded.entry_id,
         updated_at = excluded.updated_at`,
    )
    .bind(
      userId, item.id, item.subject, item.kind, item.term, item.category, item.title,
      item.date, item.mark, item.weight, item.test, JSON.stringify(item.criteria), item.entryId, new Date().toISOString(),
    )
    .run();
  return { saved: true };
}

async function deleteItem(db: D1Database, userId: string, input: unknown) {
  const id = uuidSchema.parse(input);
  await db.prepare('DELETE FROM grade_items WHERE user_id = ? AND id = ?').bind(userId, id).run();
  return { deleted: true };
}

async function saveSubject(db: D1Database, userId: string, subjectInput: unknown, configInput: unknown) {
  const subject = subjectSchema.parse(subjectInput);
  const custom = isCustomSubject(subject);
  // Valida también que el id sea de la PAU o de una asignatura propia.
  const parsed = subjectConfigSchema.parse(configInput);
  const config: SubjectConfig = { ...parsed, name: custom ? parsed.name : '' };
  if (parseStoredConfig(subject, JSON.stringify(config)) === null) {
    throw new GradesError(custom ? 'Ponle nombre a la asignatura.' : 'Esa asignatura no existe.');
  }

  if (custom) {
    const counts = await db
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM subject_grading WHERE user_id = ?1 AND subject LIKE ?3) AS customs,
          (SELECT COUNT(*) FROM subject_grading WHERE user_id = ?1 AND subject = ?2) AS existing`,
      )
      .bind(userId, subject, CUSTOM_SUBJECT_PREFIX + '%')
      .first<{ customs: number; existing: number }>();
    if (!counts?.existing && (counts?.customs ?? 0) >= MAX_CUSTOM_SUBJECTS) {
      throw new GradesError(`Puedes tener como mucho ${MAX_CUSTOM_SUBJECTS} asignaturas propias.`);
    }
  }

  // No se puede quitar una categoría que tiene notas: se quedarían sin contar.
  const used = await db
    .prepare("SELECT DISTINCT category FROM grade_items WHERE user_id = ? AND subject = ? AND kind = 'nota'")
    .bind(userId, subject)
    .all<{ category: string }>();
  const kept = new Set(config.categories.map(category => category.id));
  if (used.results.some(row => !kept.has(row.category))) {
    throw new GradesError('No puedes quitar una categoría que ya tiene notas. Pásalas antes a otra categoría o bórralas.');
  }

  await db.batch([
    db
      .prepare(
        `INSERT INTO subject_grading (user_id, subject, config, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(user_id, subject) DO UPDATE SET config = excluded.config, updated_at = excluded.updated_at`,
      )
      .bind(userId, subject, JSON.stringify(config), new Date().toISOString()),
    // Las notas de una prueba que ya no está se quedan, sin prueba.
    unlinkTests(db, userId, subject, config),
  ]);
  return { saved: true };
}

/** Quita la prueba a las notas cuya prueba ya no está en la configuración. */
const unlinkTests = (db: D1Database, userId: string, subject: string, config: SubjectConfig) =>
  db
    .prepare(
      `UPDATE grade_items SET test = '' WHERE user_id = ? AND subject = ? AND test <> ''
        AND test NOT IN (SELECT value FROM json_each(?))`,
    )
    .bind(userId, subject, JSON.stringify(config.tests.map(test => test.id)));

async function userConfigs(db: D1Database, userId: string): Promise<Record<string, SubjectConfig>> {
  const rows = await db.prepare('SELECT subject, config FROM subject_grading WHERE user_id = ?').bind(userId).all<{ subject: string; config: string }>();
  const configs: Record<string, SubjectConfig> = {};
  for (const row of rows.results) {
    const config = parseStoredConfig(row.subject, row.config);
    if (config) configs[row.subject] = config;
  }
  return configs;
}

async function loadTemplate(db: D1Database, input: unknown) {
  const code = templateCodeSchema.parse(input);
  const template = await readTemplate(db, code);
  if (!template) throw new GradesError('No hay ninguna plantilla con ese código. Revísalo con quien te lo ha dado.');
  return template;
}

/** Plantilla de clase: lo que tiene y qué pasaría al importar cada asignatura. */
async function previewTemplate(db: D1Database, userId: string, codeInput: unknown) {
  const [template, configs, notes] = await Promise.all([
    loadTemplate(db, codeInput),
    userConfigs(db, userId),
    db
      .prepare('SELECT subject, kind, category, test, criteria FROM grade_items WHERE user_id = ?')
      .bind(userId)
      .all<{ subject: string; kind: string; category: string; test: string; criteria: string }>(),
  ]);
  const rows = notes.results.map(row => ({ ...row, criteria: (parseJson(row.criteria) as string[] | undefined) ?? [] }));
  return {
    code: template.code,
    name: template.name,
    note: template.data.note,
    version: template.version,
    subjects: templatePreview(template, configs, rows),
  };
}

/**
 * Importa asignaturas de una plantilla de clase (sin lista: las que ya venían de ella). Solo
 * cambia la configuración: las notas se quedan; las de una categoría que desaparece pasan a la
 * que más pesa y las de una prueba que desaparece se quedan sin prueba. Todo en un batch.
 */
async function applyTemplate(db: D1Database, userId: string, codeInput: unknown, subjectsInput: unknown) {
  const chosen = z
    .array(z.number({ error: 'Asignatura no válida.' }).int('Asignatura no válida.').min(0, 'Asignatura no válida.'), { error: 'Elige las asignaturas.' })
    .max(MAX_TEMPLATE_SUBJECTS, 'Asignatura no válida.')
    .optional()
    .parse(subjectsInput);
  const [template, configs] = await Promise.all([loadTemplate(db, codeInput), userConfigs(db, userId)]);
  const entries = template.data.subjects;
  const indices = [
    ...new Set(chosen ?? entries.flatMap((entry, index) => (configs[matchTarget(entry, configs)]?.template?.code === template.code ? [index] : []))),
  ];
  if (!indices.length) throw new GradesError('Elige al menos una asignatura.');
  if (indices.some(index => index >= entries.length)) throw new GradesError('Esa asignatura ya no está en la plantilla. Vuelve a abrirla.');

  const customs = Object.keys(configs).filter(isCustomSubject).length;
  const created = indices.filter(index => !matchTarget(entries[index], configs)).length;
  if (created && customs + created > MAX_CUSTOM_SUBJECTS) {
    throw new GradesError(`Puedes tener como mucho ${MAX_CUSTOM_SUBJECTS} asignaturas propias.`);
  }

  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];
  const targets: string[] = [];
  for (const index of indices) {
    const entry = entries[index];
    const target = matchTarget(entry, configs) || newCustomSubjectId();
    const config = appliedConfig(template, entry, configs[target]);
    targets.push(target);
    statements.push(
      db
        .prepare(
          `INSERT INTO subject_grading (user_id, subject, config, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(user_id, subject) DO UPDATE SET config = excluded.config, updated_at = excluded.updated_at`,
        )
        .bind(userId, target, JSON.stringify(config), now),
      db
        .prepare(
          `UPDATE grade_items SET
             category = CASE WHEN kind = 'nota' AND category NOT IN (SELECT value FROM json_each(?1)) THEN ?2 ELSE category END,
             test = CASE WHEN test <> '' AND test NOT IN (SELECT value FROM json_each(?3)) THEN '' ELSE test END
           WHERE user_id = ?4 AND subject = ?5`,
        )
        .bind(
          JSON.stringify(config.categories.map(category => category.id)),
          mainCategory(config),
          JSON.stringify(config.tests.map(test => test.id)),
          userId,
          target,
        ),
    );
  }
  await db.batch(statements);
  return { applied: indices.length, subjects: targets, version: template.version };
}

async function deleteSubject(db: D1Database, userId: string, input: unknown) {
  const subject = subjectSchema.parse(input);
  if (!isCustomSubject(subject)) {
    throw new GradesError('Las asignaturas de la PAU se quitan desde Ajustes.');
  }
  await db.batch([
    db.prepare('DELETE FROM grade_items WHERE user_id = ? AND subject = ?').bind(userId, subject),
    db.prepare('DELETE FROM subject_grading WHERE user_id = ? AND subject = ?').bind(userId, subject),
  ]);
  return { deleted: true };
}

async function saveFirstYear(db: D1Database, userId: string, input: unknown) {
  const value = firstYearSchema.parse(input);
  if (value.mean === null && value.subjects === null) {
    await db.prepare('DELETE FROM settings WHERE user_id = ? AND key = ?').bind(userId, FIRST_YEAR_KEY).run();
  } else {
    await db
      .prepare('INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value')
      .bind(userId, FIRST_YEAR_KEY, JSON.stringify(value))
      .run();
  }
  return { saved: true };
}

/** Descarta un aviso de Notas para que no vuelva a salir. */
async function dismissAlert(db: D1Database, userId: string, input: unknown) {
  const key = dismissedKeySchema.parse(input);
  const stored = await db.prepare('SELECT value FROM settings WHERE user_id = ? AND key = ?').bind(userId, DISMISSED_KEY).first('value');
  const current = parseStoredGrades({ items: [], configs: [], firstYear: null, dismissed: stored }).dismissed;
  await db
    .prepare('INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value')
    .bind(userId, DISMISSED_KEY, JSON.stringify(addDismissed(current, key)))
    .run();
  return { saved: true };
}
