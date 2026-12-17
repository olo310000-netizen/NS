// Esquemas zod de la sección Notas. Los usa el servidor para validar lo que llega
// y lo que se lee de D1. Todos los mensajes están en español porque pueden
// llegar al estudiante.
import * as z from './zod-es.ts';
import { firstYearSubjectIds, subjectIds } from './subjects.ts';
import { percentTotal, percentsAddUp } from './grades-math.ts';
import type { FirstYear } from './grades-math.ts';

export const CUSTOM_SUBJECT_PREFIX = 'propia-';
export const MAX_GRADE_ITEMS = 500;
export const MAX_CUSTOM_SUBJECTS = 30;
export const MAX_CATEGORIES = 10;
export const MAX_TESTS = 60;
export const MAX_CRITERIA = 40;
/** Código de una plantilla de clase: letras y números en mayúsculas (2BA, 1BC-2026…). */
export const TEMPLATE_CODE = /^[A-Z0-9][A-Z0-9-]{1,15}$/;
/** Clave de la tabla settings donde se guarda la media de 1.º. */
export const FIRST_YEAR_KEY = 'grades_first_year';
/** Clave de la tabla settings con los avisos de Notas que el alumno ha descartado. */
export const DISMISSED_KEY = 'grades_dismissed';
export const MAX_DISMISSED = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pauSubjects: readonly string[] = subjectIds.filter(id => id !== 'general');

export const isPauSubject = (id: string) => pauSubjects.includes(id);
/** Asignatura de 1.º de Bachillerato (src/lib/subjects.ts). */
export const isFirstYearSubject = (id: string) => (firstYearSubjectIds as readonly string[]).includes(id);
export const isCustomSubject = (id: string) =>
  id.startsWith(CUSTOM_SUBJECT_PREFIX) && UUID.test(id.slice(CUSTOM_SUBJECT_PREFIX.length));
export const newCustomSubjectId = () => CUSTOM_SUBJECT_PREFIX + crypto.randomUUID();

/** Mensaje propio para cualquier error del propio campo (tipo incorrecto, falta, etc.). */
const es = (message: string) => ({ error: message });

const hasTwoDecimals = (value: number) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

const isRealDate = (value: string) => {
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

function gradeNumber(label: string) {
  return z
    .number(es(`${label}: escribe un número del 0 al 10.`))
    .min(0, `${label}: el mínimo es 0.`)
    .max(10, `${label}: el máximo es 10.`)
    .refine(hasTwoDecimals, `${label}: usa como mucho dos decimales.`);
}

const subjectIdSchema = z
  .string(es('Falta la asignatura.'))
  .refine(id => isPauSubject(id) || isFirstYearSubject(id) || isCustomSubject(id), 'Esa asignatura no existe.');

export const categorySchema = z.object(
  {
    id: z.string(es('Categoría no válida.')).regex(/^[\w-]{1,40}$/, 'Categoría no válida.'),
    name: z
      .string(es('Ponle nombre a cada categoría.'))
      .trim()
      .min(1, 'Ponle nombre a cada categoría.')
      .max(40, 'El nombre de una categoría puede tener como mucho 40 letras.'),
    percent: z
      .number(es('Escribe el porcentaje de cada categoría.'))
      .gt(0, 'Cada categoría tiene que valer más del 0 %.')
      .max(100, 'Una categoría no puede valer más del 100 %.')
      .refine(hasTwoDecimals, 'Los porcentajes pueden tener como mucho dos decimales.'),
  },
  es('Revisa las categorías.'),
);

const criterionSchema = z
  .string(es('Criterio no válido.'))
  .trim()
  .min(1, 'Hay un criterio vacío.')
  .max(20, 'Cada criterio puede tener como mucho 20 letras.');

/** Lista de criterios sin repetir (un criterio repetido en una prueba cuenta una vez). */
const criteriaList = z
  .array(criterionSchema, es('Revisa los criterios.'))
  .max(MAX_CRITERIA, `Una prueba puede tener como mucho ${MAX_CRITERIA} criterios.`)
  .default([])
  .transform(list => [...new Set(list)]);

export const testSchema = z.object(
  {
    id: z.string(es('Prueba no válida.')).regex(/^[\w-]{1,40}$/, 'Prueba no válida.'),
    name: z
      .string(es('Ponle nombre a cada prueba.'))
      .trim()
      .min(1, 'Ponle nombre a cada prueba.')
      .max(80, 'El nombre de una prueba puede tener como mucho 80 letras.'),
    term: z.number(es('Trimestre no válido.')).int('Trimestre no válido.').min(0, 'Trimestre no válido.').max(3, 'Trimestre no válido.').default(0),
    category: z.string(es('Categoría no válida.')).max(40, 'Categoría no válida.').default(''),
    criteria: criteriaList,
    special: z.enum(['', 'subida', 'lectura', 'no_cuenta'], es('Tipo de prueba no válido.')).default(''),
    averageWith: z.string(es('Prueba no válida.')).max(40, 'Prueba no válida.').default(''),
  },
  es('Revisa las pruebas.'),
);

export const templateRefSchema = z.object(
  {
    code: z.string(es('Plantilla no válida.')).regex(TEMPLATE_CODE, 'Plantilla no válida.'),
    version: z.number(es('Plantilla no válida.')).int('Plantilla no válida.').min(1, 'Plantilla no válida.'),
  },
  es('Plantilla no válida.'),
);

const termWeight = z
  .number(es('Escribe el peso de cada trimestre.'))
  .min(0, 'El peso de un trimestre no puede ser negativo.')
  .max(100, 'El peso de un trimestre puede ser como mucho 100.')
  .refine(hasTwoDecimals, 'Los pesos pueden tener como mucho dos decimales.');

export const subjectConfigSchema = z
  .object(
    {
      /** Solo en las asignaturas propias; en las de la PAU el nombre sale de subjects.ts. */
      name: z.string(es('Escribe el nombre de la asignatura.')).trim().max(60, 'El nombre puede tener como mucho 60 letras.').default(''),
      countsForMean: z.boolean(es('Indica si la asignatura cuenta para la media.')).default(true),
      categories: z
        .array(categorySchema, es('Revisa las categorías.'))
        .min(1, 'Añade al menos una categoría.')
        .max(MAX_CATEGORIES, `Puedes tener como mucho ${MAX_CATEGORIES} categorías.`),
      mode: z.enum(['trimestres', 'continua'], es('Elige cómo se calcula la nota final.')).default('trimestres'),
      termWeights: z
        .tuple([termWeight, termWeight, termWeight], es('Faltan los pesos de los trimestres.'))
        .default([1, 1, 1]),
      retakePolicy: z
        .enum(['sustituye', 'la_mas_alta', 'maximo_5'], es('Elige cómo cuentan las recuperaciones.'))
        .default('la_mas_alta'),
      /** Solo en las asignaturas propias: de qué curso son (las de antes, de 2.º). */
      course: z.union([z.literal(1), z.literal(2)], es('Elige el curso de la asignatura.')).default(2),
      termTarget: gradeNumber('Objetivo del trimestre').nullable().default(null),
      courseTarget: gradeNumber('Objetivo del curso').nullable().default(null),
      /** Por categorías (porcentajes) o por criterios de evaluación. */
      method: z.enum(['categorias', 'criterios'], es('Elige cómo te evalúan.')).default('categorias'),
      /** Pruebas de la asignatura (con sus criterios); las notas pueden ir de una de ellas. */
      tests: z
        .array(testSchema, es('Revisa las pruebas.'))
        .max(MAX_TESTS, `Puedes tener como mucho ${MAX_TESTS} pruebas.`)
        .default([]),
      /** Plantilla de clase de la que viene (para avisar si cambia). */
      template: templateRefSchema.nullable().default(null),
    },
    es('Faltan los datos de la asignatura.'),
  )
  .superRefine((config, ctx) => {
    if (!percentsAddUp(config.categories)) {
      const total = percentTotal(config.categories).toLocaleString('es-ES', { maximumFractionDigits: 2 });
      ctx.addIssue({ code: 'custom', path: ['categories'], message: `Los porcentajes suman ${total} % y tienen que sumar 100 %.` });
    }
    const names = config.categories.map(category => category.name.toLocaleLowerCase('es-ES'));
    if (new Set(names).size !== names.length) {
      ctx.addIssue({ code: 'custom', path: ['categories'], message: 'Hay dos categorías con el mismo nombre.' });
    }
    const ids = config.categories.map(category => category.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: ['categories'], message: 'Categoría repetida.' });
    }
    if (!config.termWeights.some(weight => weight > 0)) {
      ctx.addIssue({ code: 'custom', path: ['termWeights'], message: 'Al menos un trimestre tiene que tener peso.' });
    }
    const testIds = config.tests.map(test => test.id);
    if (new Set(testIds).size !== testIds.length) {
      ctx.addIssue({ code: 'custom', path: ['tests'], message: 'Prueba repetida.' });
    }
    for (const test of config.tests) {
      if (test.averageWith && (test.averageWith === test.id || !testIds.includes(test.averageWith))) {
        ctx.addIssue({ code: 'custom', path: ['tests'], message: `«${test.name}» hace media con una prueba que no existe.` });
      }
      if (test.category && !ids.includes(test.category)) {
        ctx.addIssue({ code: 'custom', path: ['tests'], message: `«${test.name}» es de una categoría que no existe.` });
      }
    }
  });

export const gradeItemSchema = z
  .object(
    {
      id: z.string(es('Falta el identificador de la nota.')).regex(UUID, 'Identificador de nota no válido.'),
      subject: subjectIdSchema,
      kind: z.enum(['nota', 'recuperacion_trimestre', 'recuperacion_final'], es('Tipo de nota no válido.')),
      term: z.number(es('Elige un trimestre.')).int('Elige un trimestre.').min(0, 'Elige un trimestre.').max(3, 'Elige un trimestre.'),
      category: z.string(es('Elige una categoría.')).max(40, 'Categoría no válida.').default(''),
      title: z
        .string(es('Ponle un título.'))
        .trim()
        .min(1, 'Ponle un título.')
        .max(120, 'El título puede tener como mucho 120 letras.'),
      date: z
        .string(es('Escribe la fecha.'))
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Escribe una fecha válida.')
        .refine(isRealDate, 'Escribe una fecha válida.'),
      mark: gradeNumber('La nota'),
      weight: z
        .number(es('El peso tiene que ser un número.'))
        .gt(0, 'El peso tiene que ser mayor que 0.')
        .max(100, 'El peso puede ser como mucho 100.')
        .refine(hasTwoDecimals, 'El peso puede tener como mucho dos decimales.')
        .default(1),
      /** Prueba de la configuración de la asignatura (vacío: ninguna). */
      test: z.string(es('Prueba no válida.')).max(40, 'Prueba no válida.').default(''),
      /** Criterios propios de la nota (la subida por tema: los temas que sube). Si no, los de su prueba. */
      criteria: criteriaList,
      /** Examen de la Agenda al que pertenece la nota. Vacío: no está enlazada. */
      entryId: z
        .string(es('Examen de la Agenda no válido.'))
        .max(180, 'Examen de la Agenda no válido.')
        .nullable()
        .default('')
        .transform(value => value ?? ''),
    },
    es('Faltan los datos de la nota.'),
  )
  .superRefine((item, ctx) => {
    if (item.kind === 'recuperacion_final' && item.term !== 0) {
      ctx.addIssue({ code: 'custom', path: ['term'], message: 'La recuperación final no va en ningún trimestre.' });
    }
    if (item.kind !== 'recuperacion_final' && item.term < 1) {
      ctx.addIssue({ code: 'custom', path: ['term'], message: 'Elige un trimestre del 1 al 3.' });
    }
    if (item.kind === 'nota' && !item.category) {
      ctx.addIssue({ code: 'custom', path: ['category'], message: 'Elige una categoría.' });
    }
  })
  // Las recuperaciones no tienen categoría, peso, prueba ni criterios.
  .transform(item => (item.kind === 'nota' ? item : { ...item, category: '', weight: 1, test: '', criteria: [] }));

export const firstYearSchema = z.object(
  {
    mean: gradeNumber('La media de 1.º').nullable().default(null),
    subjects: z
      .number(es('Escribe cuántas asignaturas tuviste en 1.º.'))
      .int('El número de asignaturas tiene que ser un número entero.')
      .min(1, 'Pon al menos 1 asignatura en 1.º.')
      .max(30, 'Como mucho 30 asignaturas en 1.º.')
      .nullable()
      .default(null),
  },
  es('Faltan los datos de 1.º.'),
);

export const dismissedKeySchema = z
  .string(es('Aviso no válido.'))
  .min(1, 'Aviso no válido.')
  .max(200, 'Aviso no válido.');

const dismissedSchema = z.array(dismissedKeySchema).max(MAX_DISMISSED);

/** Lista de avisos descartados con uno más. Si hay demasiados, se olvidan los más antiguos. */
export function addDismissed(list: readonly string[], key: string): string[] {
  return [...list.filter(item => item !== key), key].slice(-MAX_DISMISSED);
}

export type SubjectConfig = z.output<typeof subjectConfigSchema>;
export type GradeItem = z.output<typeof gradeItemSchema>;
export type GradeCategory = z.output<typeof categorySchema>;

export interface GradesData {
  items: GradeItem[];
  /** Configuración guardada por asignatura (las de la PAU sin configurar no aparecen). */
  configs: Record<string, SubjectConfig>;
  firstYear: FirstYear;
  /** Claves de los avisos que el alumno ha descartado. */
  dismissed: string[];
  /** Versión actual de las plantillas de clase que usa (código → nombre y versión). */
  templates?: Record<string, { name: string; version: number }>;
}

export function defaultSubjectConfig(name = '', course: 1 | 2 = 2): SubjectConfig {
  return {
    name,
    course,
    countsForMean: true,
    categories: [{ id: 'general', name: 'General', percent: 100 }],
    mode: 'trimestres',
    termWeights: [1, 1, 1],
    retakePolicy: 'la_mas_alta',
    termTarget: null,
    courseTarget: null,
    method: 'categorias',
    tests: [],
    template: null,
  };
}

function parseJson(text: unknown): unknown {
  if (typeof text !== 'string') return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Configuración de una asignatura guardada en D1, o null si tiene datos incorrectos. */
export function parseStoredConfig(subject: string, text: unknown): SubjectConfig | null {
  if (!isPauSubject(subject) && !isFirstYearSubject(subject) && !isCustomSubject(subject)) return null;
  const result = subjectConfigSchema.safeParse(parseJson(text));
  if (!result.success) return null;
  if (isCustomSubject(subject) && !result.data.name) return null;
  return result.data;
}

/**
 * Convierte las filas leídas de D1 en datos de Notas. Lo que tenga datos
 * incorrectos se salta con un aviso, para que una fila mala no rompa la carga.
 */
export function parseStoredGrades(
  rows: { items: unknown[]; configs: { subject: unknown; config: unknown }[]; firstYear: unknown; dismissed?: unknown },
  warn: (message: string) => void = console.warn,
): GradesData {
  const items: GradeItem[] = [];
  for (const row of rows.items) {
    const result = gradeItemSchema.safeParse(row);
    if (result.success) items.push(result.data);
    else warn(`Notas: se ignora una nota con datos incorrectos (${describeRow(row)}).`);
  }

  const configs: Record<string, SubjectConfig> = {};
  for (const row of rows.configs) {
    const subject = typeof row.subject === 'string' ? row.subject : '';
    const config = parseStoredConfig(subject, row.config);
    if (config) configs[subject] = config;
    else warn(`Notas: se ignora la configuración de "${subject}" porque tiene datos incorrectos.`);
  }

  let firstYear: FirstYear = { mean: null, subjects: null };
  if (rows.firstYear !== null && rows.firstYear !== undefined) {
    const result = firstYearSchema.safeParse(parseJson(rows.firstYear));
    if (result.success) firstYear = result.data;
    else warn('Notas: se ignora la media de 1.º guardada porque tiene datos incorrectos.');
  }

  let dismissed: string[] = [];
  if (rows.dismissed !== null && rows.dismissed !== undefined) {
    const result = dismissedSchema.safeParse(parseJson(rows.dismissed));
    if (result.success) dismissed = result.data;
    else warn('Notas: se ignoran los avisos descartados guardados porque tienen datos incorrectos.');
  }

  return { items, configs, firstYear, dismissed };
}

function describeRow(row: unknown): string {
  const id = row && typeof row === 'object' && 'id' in row ? String((row as { id: unknown }).id) : '';
  return id ? 'id ' + id : 'sin id';
}
