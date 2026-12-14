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
  parseStoredConfig,
  parseStoredGrades,
  subjectConfigSchema,
} from './grades-schema.ts';
import type { GradesData, SubjectConfig } from './grades-schema.ts';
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
] as const;

export const isGradesAction = (action: unknown) => (GRADES_ACTIONS as readonly unknown[]).includes(action);

const uuidSchema = z.string({ error: 'Nota no válida.' }).regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Nota no válida.');
const subjectSchema = z
  .string({ error: 'Falta la asignatura.' })
  .min(1, 'Falta la asignatura.')
  .max(60, 'Asignatura no válida.');

export async function readGrades(db: D1Database, userId: string): Promise<GradesData> {
  const [items, configs, settings] = await Promise.all([
    db
      .prepare(
        `SELECT id, subject, kind, term, category, title, date, mark, weight, entry_id AS entryId
         FROM grade_items WHERE user_id = ? ORDER BY date, updated_at`,
      )
      .bind(userId)
      .all(),
    db.prepare('SELECT subject, config FROM subject_grading WHERE user_id = ?').bind(userId).all(),
    db
      .prepare('SELECT key, value FROM settings WHERE user_id = ? AND key IN (?, ?)')
      .bind(userId, FIRST_YEAR_KEY, DISMISSED_KEY)
      .all<{ key: string; value: string }>(),
  ]);
  const setting = (key: string) => settings.results.find(row => row.key === key)?.value ?? null;
  return parseStoredGrades({
    items: items.results,
    configs: configs.results as { subject: unknown; config: unknown }[],
    firstYear: setting(FIRST_YEAR_KEY),
    dismissed: setting(DISMISSED_KEY),
  });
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
      `INSERT INTO grade_items (user_id, id, subject, kind, term, category, title, date, mark, weight, entry_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, id) DO UPDATE SET
         subject = excluded.subject, kind = excluded.kind, term = excluded.term,
         category = excluded.category, title = excluded.title, date = excluded.date,
         mark = excluded.mark, weight = excluded.weight, entry_id = excluded.entry_id,
         updated_at = excluded.updated_at`,
    )
    .bind(
      userId, item.id, item.subject, item.kind, item.term, item.category, item.title,
      item.date, item.mark, item.weight, item.entryId, new Date().toISOString(),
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

  await db
    .prepare(
      `INSERT INTO subject_grading (user_id, subject, config, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, subject) DO UPDATE SET config = excluded.config, updated_at = excluded.updated_at`,
    )
    .bind(userId, subject, JSON.stringify(config), new Date().toISOString())
    .run();
  return { saved: true };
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
