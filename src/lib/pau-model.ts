/**
 * Modelo único de los exámenes y ejercicios de la PAU de Andalucía.
 *
 * Los datos se generan con `npm run build:pau` (scripts/build-pau-data.ts) a partir de las
 * fuentes antiguas y se guardan en web/pau-data/:
 *   - index.json: resumen ligero de cada asignatura.
 *   - <asignatura>.json: sus exámenes y sus ejercicios.
 * `npm run check:pau` comprueba que cumplen este esquema y que están al día.
 *
 * Sin dependencias de React: lo usan la Biblioteca, los scripts y los tests.
 */
import * as z from 'zod';

export const PAU_DATA_VERSION = 1;
/** Carpeta pública de los datos (dentro de web/). */
export const PAU_DATA_PATH = '/pau-data';
export const pauSubjectFile = (subject: string) => `${PAU_DATA_PATH}/${subject}.json`;

/** Convocatoria, si el nombre del examen lo dice. */
export const PAU_CALLS = ['ordinaria', 'extraordinaria'] as const;
/** Tipo de examen dentro de la convocatoria. */
export const PAU_VARIANTS = ['titular', 'suplente', 'reserva', 'incidencias', 'incompatibilidad', 'modelo'] as const;
/** Inglés: examen de la fase de acceso o de la de admisión. */
export const PAU_PHASES = ['acceso', 'admision'] as const;
/** Qué contiene el recorte: un ejercicio suelto, un bloque con varias preguntas o una página entera. */
export const PAU_CUTS = ['ejercicio', 'bloque', 'pagina'] as const;
/**
 * De dónde sale el enunciado en texto:
 * literal (copiado del examen), resumen (redactado a partir del examen)
 * o automatica (extraído del PDF sin revisar: fórmulas y figuras pueden faltar).
 */
export const PAU_STATEMENT_ORIGINS = ['literal', 'resumen', 'automatica'] as const;
export const PAU_KEYS = ['reading', 'grammar'] as const;

/** Nombre de un tema para el alumno (los de Inglés están guardados como slug). */
const TOPIC_NAMES: Record<string, string> = { 'comprension-lectora': 'Comprensión lectora', gramatica: 'Gramática y uso del inglés', writing: 'Expresión escrita' };
export const pauTopicName = (topic: string) => TOPIC_NAMES[topic] ?? topic;

const text = z.string().min(1);
/** Archivo de web/ (empieza por /) o enlace externo. */
const fileRef = z.string().regex(/^(\/|https:\/\/)\S+$/, 'Ruta o enlace no válido');
const localFile = z.string().regex(/^\/\S+$/, 'Ruta local no válida');
const link = z.string().regex(/^https:\/\/\S+$/, 'Enlace no válido');
const id = z.string().regex(/^[^\s].{0,198}[^\s]$/, 'Id no válido'); // como la tabla progress: hasta 200

/** Claves oficiales de inglés (Reading o Use of English): número de pregunta → respuesta. */
export const pauAnswerKeySchema = z
  .object({
    answers: z.record(z.string(), text),
    url: fileRef,
  })
  .strict();

export const pauExamSchema = z
  .object({
    id,
    subject: text,
    year: z.number().int().min(2000).max(2100),
    /** Convocatoria tal como se publicó (es lo que ve el alumno). */
    session: text,
    call: z.enum(PAU_CALLS).optional(),
    variant: z.enum(PAU_VARIANTS).optional(),
    phase: z.enum(PAU_PHASES).optional(),
    /** PDF del examen completo. */
    pdf: fileRef,
    /** PDF de los criterios oficiales de corrección. */
    criteria: fileRef.optional(),
    /** Texto sacado del PDF del examen (.txt al lado del PDF). Lo usa la IA. */
    text: localFile.optional(),
    /** Texto sacado del PDF de los criterios. Lo usa la IA. */
    criteriaText: localFile.optional(),
    /** Procedencia: página donde se publica y, si se sabe, el archivo concreto. */
    source: z
      .object({
        page: link,
        file: link.optional(),
        member: text.optional(),
        verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      })
      .strict(),
    /** Temas del examen según el archivo oficial. */
    topics: z.array(text).optional(),
    keys: z
      .object({ reading: pauAnswerKeySchema.optional(), grammar: pauAnswerKeySchema.optional() })
      .strict()
      .optional(),
    /** Solucionario externo de la convocatoria. */
    solvedLink: link.optional(),
    /** Soluciones por ejercicio en EducaIA. */
    educaiaLink: link.optional(),
  })
  .strict();

export const pauSolutionSchema = z
  .object({
    /** Resultado. Puede estar vacío si solo hay pasos. */
    text: z.string(),
    steps: z.array(text),
    images: z.array(z.object({ src: localFile, alt: text }).strict()).optional(),
    /** PDF con la figura resuelta (Dibujo). */
    pdf: fileRef.optional(),
    /** Quién la ha hecho: «IA», «Clave oficial de Andalucía», una academia… */
    source: text,
    review: z.string(),
    /** Solución original completa. */
    link: fileRef.optional(),
  })
  .strict();

export const pauExerciseSchema = z
  .object({
    /** Id estable: la tabla progress guarda el avance con él. */
    id,
    examId: id,
    subject: text,
    year: z.number().int().min(2000).max(2100),
    session: text,
    /** Número tal como sale en el examen: «Ejercicio 3», «A.1», «Bloque B», «Página 2»… */
    number: text,
    /** Bloque u opción, si el número lo indica («A», «B», «I»…). */
    block: text.optional(),
    topics: z.array(text),
    /** Tipo de ejercicio dentro del tema («Optimización», «Áreas entre curvas»…): segundo nivel de «Qué cae más». */
    types: z.array(z.object({ topic: text, type: text }).strict()).optional(),
    /** Los temas se pusieron buscando palabras del enunciado: conviene revisarlos. */
    topicsAuto: z.literal(true).optional(),
    cut: z.enum(PAU_CUTS),
    page: z.number().int().positive().optional(),
    /** Enlace al original (PDF, normalmente con #page=N). */
    original: fileRef,
    /** Recortes del enunciado. */
    images: z.array(localFile),
    /** Enunciado en PDF (láminas de Dibujo). */
    pdf: fileRef.optional(),
    /** Aviso para consultar un texto o mapa que está en el original. */
    context: text.optional(),
    statement: z.object({ text, origin: z.enum(PAU_STATEMENT_ORIGINS) }).strict().optional(),
    /** Puntuación máxima, si se sabe. */
    points: z.number().positive().max(10).optional(),
    solution: pauSolutionSchema.optional(),
    /** Recortes de los criterios oficiales de corrección de este ejercicio. */
    criteriaImages: z.array(localFile).optional(),
    /** Este ejercicio se corrige con la clave oficial de inglés de su examen. */
    officialKey: z.enum(PAU_KEYS).optional(),
    /** Solución externa de este ejercicio. */
    solvedLink: link.optional(),
    /** Solución revisada para la app: sale primero en las listas por tema. */
    featured: z.literal(true).optional(),
  })
  .strict();

/**
 * Por qué no se enseñan porcentajes en «Qué cae más»:
 * pocos-examenes (no hay bastantes), temas-automaticos (muchos temas puestos por palabras clave),
 * en-revision (temas con errores conocidos), sin-temas (casi todo en temas genéricos)
 * o partes-del-examen (los «temas» son las partes fijas del examen).
 */
export const PAU_FREQUENCY_WARNINGS = ['pocos-examenes', 'en-revision', 'temas-automaticos', 'sin-temas', 'partes-del-examen'] as const;
const year = z.number().int().min(2000).max(2100);

/** «Qué cae más»: en cuántos exámenes reales ha salido cada tema (lo calcula build:pau, ver src/lib/pau-frequency.ts). */
export const pauFrequencySchema = z
  .object({
    /** Exámenes que cuentan. */
    exams: z.number().int().nonnegative(),
    /** Primer y último año de esos exámenes. */
    years: z.tuple([year, year]).optional(),
    warning: z.enum(PAU_FREQUENCY_WARNINGS).optional(),
    /** Ordenados de más a menos exámenes. */
    topics: z.array(
      z
        .object({
          topic: text,
          exams: z.number().int().positive(),
          last: year,
          /** En cuántos exámenes del modelo nuevo (desde `recent.from`) ha salido. */
          recent: z.number().int().nonnegative().optional(),
          /** Agrupa preguntas de varios temas («Cuestiones de química»): no se ordena. */
          generic: z.literal(true).optional(),
          /** Grupo del temario actual (autores de Filosofía). */
          group: text.optional(),
          /** Ya no entra en la PAU: sale al final y no cuenta en el modelo nuevo. */
          outOfSyllabus: z.literal(true).optional(),
          /** Segundo nivel: tipos de ejercicio de este tema, de más a menos exámenes (se rellena en la fase de datos). */
          types: z
            .array(z.object({ type: text, exams: z.number().int().positive(), last: year, recent: z.number().int().nonnegative().optional() }).strict())
            .optional(),
        })
        .strict(),
    ),
    /** Exámenes del modelo nuevo que cuentan (desde el año `from`). */
    recent: z.object({ from: year, exams: z.number().int().nonnegative(), years: z.tuple([year, year]).optional() }).strict().optional(),
  })
  .strict();

export const pauSubjectDataSchema = z
  .object({
    version: z.literal(PAU_DATA_VERSION),
    subject: text,
    exams: z.array(pauExamSchema),
    exercises: z.array(pauExerciseSchema),
    frequency: pauFrequencySchema.optional(),
  })
  .strict();

export const pauSubjectSummarySchema = z
  .object({
    subject: text,
    file: z.string().regex(/^\/pau-data\/[\w-]+\.json$/),
    exams: z.number().int().nonnegative(),
    exercises: z.number().int().nonnegative(),
    years: z.tuple([z.number().int(), z.number().int()]),
    topics: z.array(text),
  })
  .strict();

export const pauIndexSchema = z
  .object({
    version: z.literal(PAU_DATA_VERSION),
    subjects: z.array(pauSubjectSummarySchema),
  })
  .strict();

export type PauAnswerKey = z.infer<typeof pauAnswerKeySchema>;
export type PauExam = z.infer<typeof pauExamSchema>;
export type PauSolution = z.infer<typeof pauSolutionSchema>;
export type PauExercise = z.infer<typeof pauExerciseSchema>;
export type PauSubjectData = z.infer<typeof pauSubjectDataSchema>;
export type PauFrequency = z.infer<typeof pauFrequencySchema>;
export type PauFrequencyWarning = (typeof PAU_FREQUENCY_WARNINGS)[number];
export type PauSubjectSummary = z.infer<typeof pauSubjectSummarySchema>;
export type PauIndex = z.infer<typeof pauIndexSchema>;
export type PauCut = (typeof PAU_CUTS)[number];

/** Orden de las convocatorias dentro de un año, de la más nueva a la más vieja (el modelo se publica antes del curso). */
const CALL_ORDER: Record<string, number> = { extraordinaria: 0, ordinaria: 1 };
const VARIANT_ORDER: Record<string, number> = { titular: 0, suplente: 1, reserva: 2, incidencias: 3, incompatibilidad: 4 };

/** Exámenes del más nuevo al más viejo: año, convocatoria (la extraordinaria es después), titular antes que suplente… y el modelo al final de su año. */
export function compareExams(a: PauExam, b: PauExam): number {
  const modelo = (exam: PauExam) => Number(exam.variant === 'modelo');
  return (
    b.year - a.year ||
    modelo(a) - modelo(b) ||
    (CALL_ORDER[a.call ?? ''] ?? 2) - (CALL_ORDER[b.call ?? ''] ?? 2) ||
    (VARIANT_ORDER[a.variant ?? ''] ?? 5) - (VARIANT_ORDER[b.variant ?? ''] ?? 5) ||
    a.session.localeCompare(b.session, 'es', { numeric: true })
  );
}
