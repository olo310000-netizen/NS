/**
 * Plantillas de clase de Notas: el administrador las crea en /admin con un código (2BA…) y
 * cualquiera las importa en Notas. Solo llevan la configuración de cada asignatura (categorías,
 * criterios y pruebas), nunca notas. Tabla class_templates: no son datos de ningún alumno.
 * Quien la importa guarda en su configuración el código y la versión (template), y si el
 * administrador la cambia (sube la versión), Notas le avisa para aplicarla con un toque.
 */
import * as z from './zod-es.ts';
import { TEMPLATE_CODE, isCustomSubject, isFirstYearSubject, isPauSubject, subjectConfigSchema } from './grades-schema.ts';
import type { SubjectConfig } from './grades-schema.ts';
import { subjects as subjectNames } from './subjects.ts';

export const MAX_TEMPLATE_SUBJECTS = 20;
/** Tamaño máximo del JSON de una plantilla (cabe en una petición de 30 KB). */
export const MAX_TEMPLATE_CHARS = 28_000;

const es = (message: string) => ({ error: message });

export const templateCodeSchema = z
  .string(es('Escribe el código de la plantilla.'))
  .trim()
  .toUpperCase()
  .regex(TEMPLATE_CODE, 'El código tiene de 2 a 16 letras o números, sin espacios (por ejemplo, 2BA).');

const templateSubjectSchema = z
  .object(
    {
      /** Id de la asignatura (de la PAU o de 1.º); vacío en las asignaturas propias (van por nombre). */
      subject: z.string(es('Asignatura no válida.')).max(60, 'Asignatura no válida.').default(''),
      config: subjectConfigSchema,
    },
    es('Revisa las asignaturas de la plantilla.'),
  )
  .superRefine((value, ctx) => {
    if (value.subject && !isPauSubject(value.subject) && !isFirstYearSubject(value.subject)) {
      ctx.addIssue({ code: 'custom', path: ['subject'], message: `La asignatura «${value.subject}» no existe.` });
    }
    if (!value.subject && !value.config.name) {
      ctx.addIssue({ code: 'custom', path: ['config', 'name'], message: 'Ponle nombre a cada asignatura propia.' });
    }
  })
  // La plantilla no lleva objetivos ni la marca de otra plantilla.
  .transform(value => ({
    subject: value.subject,
    config: { ...value.config, name: value.subject ? '' : value.config.name, termTarget: null, courseTarget: null, template: null },
  }));

export const templateDataSchema = z
  .object(
    {
      name: z.string(es('Ponle nombre a la plantilla.')).trim().min(1, 'Ponle nombre a la plantilla.').max(80, 'El nombre puede tener como mucho 80 letras.'),
      note: z.string(es('Nota no válida.')).trim().max(300, 'La nota puede tener como mucho 300 letras.').default(''),
      subjects: z
        .array(templateSubjectSchema, es('Revisa las asignaturas de la plantilla.'))
        .min(1, 'Añade al menos una asignatura.')
        .max(MAX_TEMPLATE_SUBJECTS, `Como mucho ${MAX_TEMPLATE_SUBJECTS} asignaturas.`),
    },
    es('Faltan los datos de la plantilla.'),
  )
  .superRefine((data, ctx) => {
    const keys = data.subjects.map(entry => entry.subject || `propia:${entry.config.course}:${norm(entry.config.name)}`);
    if (new Set(keys).size !== keys.length) ctx.addIssue({ code: 'custom', path: ['subjects'], message: 'Hay una asignatura repetida.' });
  });

export type TemplateData = z.output<typeof templateDataSchema>;
export type TemplateSubject = TemplateData['subjects'][number];

export interface ClassTemplate {
  code: string;
  name: string;
  version: number;
  updatedAt: string;
  data: TemplateData;
}

const norm = (text: string) => text.trim().toLocaleLowerCase('es-ES');

export const templateSubjectName = (entry: TemplateSubject) => (entry.subject ? (subjectNames[entry.subject] ?? entry.subject) : entry.config.name);

function parseJson(text: unknown): unknown {
  if (typeof text !== 'string') return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

type Row = { code: string; name: string; data: string; version: number; updated_at: string };

function toTemplate(row: Row): ClassTemplate | null {
  const parsed = templateDataSchema.safeParse(parseJson(row.data));
  if (!parsed.success) {
    console.warn(`Plantillas: la plantilla ${row.code} tiene datos incorrectos.`);
    return null;
  }
  return { code: row.code, name: row.name, version: row.version, updatedAt: row.updated_at, data: parsed.data };
}

export async function readTemplate(db: D1Database, code: string): Promise<ClassTemplate | null> {
  const row = await db.prepare('SELECT code, name, data, version, updated_at FROM class_templates WHERE code = ?').bind(code).first<Row>();
  return row ? toTemplate(row) : null;
}

/** Todas las plantillas (para /admin), con cuántos alumnos tienen alguna asignatura de cada una. */
export async function listTemplates(db: D1Database): Promise<(ClassTemplate & { users: number })[]> {
  const rows = await db
    .prepare(
      `SELECT code, name, data, version, updated_at,
        (SELECT COUNT(DISTINCT user_id) FROM subject_grading
          WHERE json_valid(config) AND json_extract(config, '$.template.code') = class_templates.code) AS users
       FROM class_templates ORDER BY code`,
    )
    .all<Row & { users: number }>();
  return rows.results.flatMap(row => {
    const template = toTemplate(row);
    return template ? [{ ...template, users: row.users }] : [];
  });
}

/**
 * Crea o cambia una plantilla. La versión sube solo si cambian los datos: así, quien la
 * importó ve el aviso de que hay cambios.
 */
export async function saveTemplate(db: D1Database, code: string, data: TemplateData, now = new Date()): Promise<{ code: string; version: number }> {
  const text = JSON.stringify(data);
  if (text.length > MAX_TEMPLATE_CHARS) throw new RangeError('La plantilla es demasiado grande.');
  const row = await db
    .prepare(
      `INSERT INTO class_templates (code, name, data, version, updated_at) VALUES (?, ?, ?, 1, ?)
       ON CONFLICT(code) DO UPDATE SET name = excluded.name, data = excluded.data,
         version = class_templates.version + (class_templates.data <> excluded.data),
         updated_at = excluded.updated_at
       RETURNING version`,
    )
    .bind(code, data.name, text, now.toISOString())
    .first<{ version: number }>();
  return { code, version: row?.version ?? 1 };
}

export async function deleteTemplate(db: D1Database, code: string): Promise<boolean> {
  const result = await db.prepare('DELETE FROM class_templates WHERE code = ?').bind(code).run();
  return (result.meta.changes ?? 0) > 0;
}

/**
 * Asignatura del alumno donde va una de la plantilla: la misma de la PAU o de 1.º; las propias,
 * la que tenga el mismo nombre y curso (vacío: hay que crearla).
 */
export function matchTarget(entry: TemplateSubject, configs: Record<string, SubjectConfig>): string {
  if (entry.subject) return entry.subject;
  const name = norm(entry.config.name);
  const found = Object.entries(configs).find(([id, config]) => isCustomSubject(id) && config.course === entry.config.course && norm(config.name) === name);
  return found?.[0] ?? '';
}

/** La categoría a la que pasan las notas de una categoría que desaparece: la que más pesa. */
export function mainCategory(config: SubjectConfig): string {
  return [...config.categories].sort((a, b) => b.percent - a.percent)[0].id;
}

export interface TemplateNote {
  subject: string;
  kind: string;
  category: string;
  test: string;
  criteria: readonly string[];
}

export interface PreviewSubject {
  index: number;
  /** Asignatura del alumno donde va ('' si es una propia que se crea). */
  target: string;
  name: string;
  custom: boolean;
  course: 1 | 2;
  method: SubjectConfig['method'];
  categories: { name: string; percent: number }[];
  tests: number;
  /** Ya la tienes configurada en Notas. */
  exists: boolean;
  /** Ya la importaste de esta plantilla (y si está al día). */
  linked: boolean;
  upToDate: boolean;
  /** Tus notas en ella. */
  notes: number;
  /** Notas que pasan a otra categoría porque la suya desaparece. */
  moved: number;
  /** Notas que pierden su prueba porque desaparece. */
  unlinked: number;
  /** Por criterios: notas que no contarán hasta que les elijas su prueba. */
  withoutTest: number;
}

/** Qué pasaría al importar cada asignatura de la plantilla (sin guardar nada). */
export function templatePreview(template: ClassTemplate, configs: Record<string, SubjectConfig>, notes: readonly TemplateNote[]): PreviewSubject[] {
  return template.data.subjects.map((entry, index) => {
    const target = matchTarget(entry, configs);
    const current = target ? configs[target] : undefined;
    const config = entry.config;
    const categoryIds = new Set(config.categories.map(category => category.id));
    const testIds = new Set(config.tests.map(test => test.id));
    const mine = target ? notes.filter(note => note.subject === target) : [];
    const graded = mine.filter(note => note.kind === 'nota');
    const unlinked = mine.filter(note => note.test && !testIds.has(note.test)).length;
    return {
      index,
      target,
      name: templateSubjectName(entry),
      custom: !entry.subject,
      course: config.course,
      method: config.method,
      categories: config.categories.map(category => ({ name: category.name, percent: category.percent })),
      tests: config.tests.length,
      exists: !!current,
      linked: current?.template?.code === template.code,
      upToDate: current?.template?.code === template.code && current.template.version >= template.version,
      notes: graded.length,
      moved: graded.filter(note => !categoryIds.has(note.category)).length,
      unlinked,
      withoutTest:
        config.method === 'criterios'
          ? graded.filter(note => (!note.test || !testIds.has(note.test)) && !note.criteria.length).length
          : 0,
    };
  });
}

/** La configuración que queda al importar: la de la plantilla, con tus objetivos y su marca. */
export function appliedConfig(template: ClassTemplate, entry: TemplateSubject, current: SubjectConfig | undefined): SubjectConfig {
  return {
    ...entry.config,
    name: entry.subject ? '' : entry.config.name,
    termTarget: current?.termTarget ?? null,
    courseTarget: current?.courseTarget ?? null,
    template: { code: template.code, version: template.version },
  };
}
