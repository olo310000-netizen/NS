/**
 * Herramientas que puede usar la IA en el Profesor IA (function calling). Las ejecuta el servidor
 * con datos reales: la Biblioteca (web/pau-data) y, solo del alumno que pregunta, su
 * progreso (tabla progress) y sus notas. Solo leen: nunca cambian nada.
 *
 * Cada herramienta devuelve un JSON en texto para la IA y, si hay ejercicios, sus tarjetas
 * para el alumno (como mucho MAX_CARDS) y las imágenes del enunciado (abrir_ejercicio).
 * Sin dependencias de React ni de cloudflare:workers: se prueba con node:test.
 */
import * as z from '../zod-es.ts';
import { subjectScore } from '../grades-math.ts';
import { defaultSubjectConfig } from '../grades-schema.ts';
import { readGrades } from '../grades-store.ts';
import { pauTopicName, type PauExam, type PauExercise, type PauSubjectData } from '../pau-model.ts';
import { frequencyWarningText, pauFrequency, topicShare } from '../pau-frequency.ts';
import { withTypes } from '../pau-types.ts';
import { subjectTypes } from '../transcripts.ts';
import { subjectIds, subjects } from '../subjects.ts';
import { isOfficialSource, subjectData, type AssetFetcher } from './exercise.ts';
import type { AiTool } from './provider.ts';
import { MAX_CARDS, TOOL_NAMES, type ExerciseCard, type ToolName } from './shared.ts';

export type ToolContext = {
  db: D1Database;
  /** El alumno que pregunta: es el único cuyos datos se leen. */
  userId: string;
  assets: AssetFetcher;
  /** Ejercicios que ya salieron como tarjeta en esta conversación: si hay otros, no se repiten. */
  shown?: ReadonlySet<string>;
};

/** content: JSON en texto para la IA. images: rutas de web/ de imágenes del enunciado que se le mandan después. */
export type ToolOutput = { content: string; cards: ExerciseCard[]; images: string[] };

const PAU_SUBJECTS = subjectIds.filter(id => id !== 'general');

// ---------- Definiciones que ve la IA ----------

const subjectParam = { type: 'string', enum: PAU_SUBJECTS, description: 'Id de la asignatura.' };
const tool = (name: ToolName, description: string, properties: Record<string, unknown>, required: string[]): AiTool => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required } },
});

export const TOOL_DEFS: AiTool[] = [
  tool(
    'buscar_ejercicios',
    'Busca ejercicios reales de la PAU de Andalucía en la Biblioteca de la app. Devuelve como mucho 3: el alumno los ve como tarjetas.',
    {
      asignatura: subjectParam,
      tema: { type: 'string', description: 'Tema en pocas palabras, por ejemplo «integrales». Vacío: cualquier tema.' },
      anio: { type: 'integer', description: 'Año del examen.' },
      solo_no_hechos: { type: 'boolean', description: 'Solo los que el alumno no ha marcado como hechos.' },
      cantidad: { type: 'integer', description: 'Cuántos ejercicios, de 1 a 3. Si no se dice, 3.' },
    },
    ['asignatura'],
  ),
  tool('temas_frecuentes', 'Cuántas veces sale cada tema en los exámenes de la PAU de una asignatura, por año y convocatoria.', { asignatura: subjectParam }, ['asignatura']),
  tool(
    'mi_progreso',
    'Cómo lleva el alumno una asignatura: ejercicios hechos y por repetir, temas flojos, ejercicios recomendados para practicar y sus notas del curso.',
    { asignatura: subjectParam },
    ['asignatura'],
  ),
  tool(
    'abrir_ejercicio',
    'Enunciado, solución y estado de un ejercicio concreto, para comentarlo con el alumno.',
    { id: { type: 'string', description: 'Id del ejercicio, tal como lo dio otra herramienta.' } },
    ['id'],
  ),
];

// ---------- Argumentos ----------

const norm = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();

/** Id de la asignatura a partir de su id o de su nombre («Química», «matemáticas»…). */
function subjectOf(value: string): string | null {
  const text = norm(value);
  if (!text) return null;
  if ((PAU_SUBJECTS as string[]).includes(text)) return text;
  return PAU_SUBJECTS.find(id => norm(subjects[id]) === text) ?? PAU_SUBJECTS.find(id => norm(subjects[id]).startsWith(text)) ?? null;
}

/** La IA a veces manda null o "" en lo que no usa. */
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(value => (value === null || value === '' ? undefined : value), schema.optional());

const subjectArg = z.string({ error: issue => (issue.input === undefined ? 'Falta la asignatura.' : 'La asignatura tiene que ser un texto.') }).transform((value, ctx) => {
  const id = subjectOf(value.slice(0, 80));
  if (!id) {
    ctx.addIssue({ code: 'custom', message: `No conozco la asignatura «${value.slice(0, 40)}». Usa uno de estos ids: ${PAU_SUBJECTS.join(', ')}.` });
    return z.NEVER;
  }
  return id;
});

const ARGS = {
  buscar_ejercicios: z.object({
    asignatura: subjectArg,
    tema: optional(z.string().max(80, 'El tema es demasiado largo.')),
    anio: optional(z.coerce.number({ error: 'El año tiene que ser un número.' }).int().min(2000).max(2100)),
    solo_no_hechos: optional(z.union([z.boolean(), z.enum(['true', 'false']).transform(value => value === 'true')])),
    cantidad: optional(z.coerce.number().int().min(1).max(MAX_CARDS)),
  }),
  temas_frecuentes: z.object({ asignatura: subjectArg }),
  mi_progreso: z.object({ asignatura: subjectArg }),
  abrir_ejercicio: z.object({ id: z.string({ error: 'Falta el id del ejercicio.' }).min(1).max(200) }),
};

// ---------- Datos ----------

type Status = 'done' | 'review';
type Progress = Map<string, Status>;

const STATE: Record<string, string> = { done: 'hecho', review: 'a repetir' };
const stateOf = (progress: Progress, id: string) => STATE[progress.get(id) ?? ''] ?? 'sin hacer';

/** Progreso del alumno que pregunta (y de nadie más). */
async function progressOf(ctx: ToolContext): Promise<Progress> {
  const rows = await ctx.db.prepare('SELECT id, status FROM progress WHERE user_id = ?').bind(ctx.userId).all<{ id: string; status: string }>();
  const progress: Progress = new Map();
  for (const row of rows.results) if (row.status === 'done' || row.status === 'review') progress.set(row.id, row.status);
  return progress;
}

async function load(ctx: ToolContext, subject: string): Promise<PauSubjectData> {
  const data = await subjectData(ctx.assets, subject);
  if (!data) throw new Error('Sin datos de ' + subject);
  return data;
}

const RASTER = /\.(png|jpe?g|webp)$/i;
const clip = (text: string, max: number) => (text.length > max ? text.slice(0, max).replace(/\s+\S*$/, '') + '…' : text);

/** La tarjeta de un ejercicio. `prefer`: temas buscados, por orden; la tarjeta enseña el primero que tenga. */
export function cardOf(exercise: PauExercise, prefer: readonly string[] = []): ExerciseCard {
  const image = exercise.images.find(path => RASTER.test(path));
  const topic = prefer.find(item => exercise.topics.includes(item)) ?? exercise.topics[0] ?? '';
  return {
    subject: exercise.subject,
    id: exercise.id,
    year: exercise.year,
    session: exercise.session,
    number: exercise.number,
    topic: pauTopicName(topic),
    ...(image ? { image } : {}),
  };
}

function solutionKind(exercise: PauExercise): string {
  if (exercise.officialKey) return 'clave oficial';
  if (!exercise.solution) return 'no hay';
  return isOfficialSource(exercise.solution.source) ? 'oficial' : 'de referencia (no oficial)';
}

function statementOf(exercise: PauExercise, max: number): string {
  const { statement } = exercise;
  const context = exercise.context ? exercise.context + ' ' : '';
  if (statement && statement.origin !== 'automatica') return context + clip(statement.text.replace(/\s+/g, ' '), max);
  if (statement) return context + clip(statement.text.replace(/\s+/g, ' '), max) + ' [transcripción automática: puede tener fallos]';
  return context + 'Solo en imagen: el alumno lo ve en la tarjeta.';
}

/** Lo que ve la IA de un ejercicio en una lista. */
function brief(exercise: PauExercise, progress: Progress, statementChars = 300) {
  return {
    id: exercise.id,
    anio: exercise.year,
    convocatoria: exercise.session,
    numero: exercise.number,
    temas: exercise.topics.map(pauTopicName),
    ...(exercise.points ? { puntos: exercise.points } : {}),
    enunciado: statementOf(exercise, statementChars),
    solucion: solutionKind(exercise),
    estado: stateOf(progress, exercise.id),
  };
}

// ---------- Temas ----------

const STOP = new Set(['del', 'las', 'los', 'una', 'unos', 'unas', 'con', 'por', 'para', 'sobre', 'tema', 'temas', 'ejercicio', 'ejercicios', 'pau', 'examen', 'que']);
const words = (text: string) =>
  norm(text)
    .split(/[^a-z0-9ñ]+/)
    .filter(word => word.length >= 3 && !STOP.has(word));
/** «integral» e «integrales», «ácido» y «ácidos»… (mismo comienzo); las palabras cortas, iguales. */
function sameWord(a: string, b: string): boolean {
  const n = Math.min(a.length, b.length, 6);
  return n >= 4 ? a.slice(0, n) === b.slice(0, n) : a === b;
}
const matches = (query: string[], text: string[]) => query.filter(word => text.some(other => sameWord(word, other))).length;

/** Los temas de la asignatura que mejor encajan con lo que pide el alumno. */
function topicsFor(query: string, all: string[]): string[] {
  const asked = words(query);
  if (!asked.length) return [];
  const scored = all.map(topic => ({ topic, score: matches(asked, words(topic + ' ' + pauTopicName(topic))) }));
  const best = Math.max(0, ...scored.map(item => item.score));
  return best ? scored.filter(item => item.score === best).map(item => item.topic) : [];
}

const allTopics = (data: PauSubjectData) => [...new Set(data.exercises.flatMap(exercise => exercise.topics))];

/** Por tema: en qué exámenes sale. */
function examsByTopic(data: PauSubjectData): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>();
  for (const exercise of data.exercises) {
    for (const topic of exercise.topics) result.set(topic, (result.get(topic) ?? new Set()).add(exercise.examId));
  }
  return result;
}

/**
 * Orden para proponer: primero lo que no ha salido ya en la conversación y no está hecho;
 * después los revisados para la app, con solución, recortados de uno en uno y más recientes.
 */
function ranked(list: PauExercise[], progress: Progress, shown: ReadonlySet<string>): PauExercise[] {
  const key = (e: PauExercise) => [
    shown.has(e.id) ? 1 : 0,
    progress.get(e.id) === 'done' ? 1 : 0,
    e.featured ? 0 : 1,
    e.solution || e.officialKey ? 0 : 1,
    e.cut === 'ejercicio' ? 0 : 1,
    -e.year,
  ];
  return list
    .map((exercise, index) => ({ exercise, index, key: key(exercise) }))
    .sort((a, b) => {
      for (let i = 0; i < a.key.length; i++) if (a.key[i] !== b.key[i]) return a.key[i] - b.key[i];
      return a.index - b.index;
    })
    .map(item => item.exercise);
}

/** Los primeros `count`, mejor de exámenes distintos. */
function pick(list: PauExercise[], count: number): PauExercise[] {
  const chosen: PauExercise[] = [];
  const exams = new Set<string>();
  for (const exercise of list) {
    if (chosen.length >= count) break;
    if (!exams.has(exercise.examId)) {
      chosen.push(exercise);
      exams.add(exercise.examId);
    }
  }
  for (const exercise of list) {
    if (chosen.length >= count) break;
    if (!chosen.includes(exercise)) chosen.push(exercise);
  }
  return chosen;
}

// ---------- Herramientas ----------

type Args<T extends ToolName> = z.output<(typeof ARGS)[T]>;
const output = (data: unknown, exercises: PauExercise[] = [], images: string[] = [], topics: readonly string[] = []): ToolOutput => ({
  content: JSON.stringify(data),
  cards: exercises.slice(0, MAX_CARDS).map(exercise => cardOf(exercise, topics)),
  images,
});

async function searchExercises(args: Args<'buscar_ejercicios'>, ctx: ToolContext): Promise<ToolOutput> {
  const [data, progress] = await Promise.all([load(ctx, args.asignatura), progressOf(ctx)]);
  const shown = ctx.shown ?? new Set<string>();
  const topics = allTopics(data);
  let list = data.exercises;
  let note: string | undefined;
  let found: string[] = [];
  if (args.tema?.trim()) {
    found = topicsFor(args.tema, topics);
    if (found.length) list = list.filter(exercise => exercise.topics.some(topic => found.includes(topic)));
    else {
      // Sin un tema con ese nombre: ejercicios cuyo enunciado en texto lo menciona.
      const asked = words(args.tema);
      list = asked.length ? list.filter(exercise => exercise.statement && matches(asked, words(exercise.statement.text)) === asked.length) : [];
      note = list.length ? 'No hay un tema con ese nombre: son ejercicios cuyo enunciado lo menciona.' : undefined;
    }
  }
  if (args.anio) list = list.filter(exercise => exercise.year === args.anio);
  if (args.solo_no_hechos) list = list.filter(exercise => progress.get(exercise.id) !== 'done');
  const total = list.length;
  const fresh = list.filter(exercise => !shown.has(exercise.id));
  const chosen = pick(ranked(fresh.length ? fresh : list, progress, shown), args.cantidad ?? MAX_CARDS);
  const result: Record<string, unknown> = {
    asignatura: subjects[args.asignatura],
    ...(found.length ? { temas_encontrados: found.map(pauTopicName) } : {}),
    total,
    ejercicios: chosen.map(exercise => brief(exercise, progress)),
  };
  if (note) result.aviso = note;
  if (!chosen.length) {
    result.aviso = args.tema?.trim() ? `No hay ejercicios de «${args.tema.trim()}» con esos filtros en ${subjects[args.asignatura]}.` : 'No hay ejercicios con esos filtros.';
    result.temas_disponibles = topics.map(pauTopicName);
  }
  return output(result, chosen, [], found);
}

const callOf = (exam: PauExam | undefined) => exam?.call ?? exam?.variant ?? 'otras';

function topicCounts(data: PauSubjectData) {
  const exams = new Map(data.exams.map(exam => [exam.id, exam]));
  const byTopic = examsByTopic(data);
  return [...byTopic.keys()]
    .map(topic => {
      const perYear: Record<string, Record<string, number>> = {};
      let count = 0;
      for (const exercise of data.exercises) {
        if (!exercise.topics.includes(topic)) continue;
        count++;
        const call = callOf(exams.get(exercise.examId));
        const year = (perYear[exercise.year] ??= {});
        year[call] = (year[call] ?? 0) + 1;
      }
      return { tema: pauTopicName(topic), id: topic, examenes: byTopic.get(topic)!.size, ejercicios: count, por_anio: perYear };
    })
    .sort((a, b) => b.examenes - a.examenes || b.ejercicios - a.ejercicios);
}

async function frequentTopics(args: Args<'temas_frecuentes'>, ctx: ToolContext): Promise<ToolOutput> {
  const data = await load(ctx, args.asignatura);
  // Con los tipos de la clasificación (si los hay), se vuelve a contar como en la Biblioteca.
  const types = await subjectTypes(ctx.db, data.subject);
  const exercises = types.size ? data.exercises.map(exercise => withTypes(exercise, types.get(exercise.id))) : data.exercises;
  const frequency = types.size || !data.frequency ? pauFrequency(data.subject, data.exams, exercises) : data.frequency;
  const counts = new Map(topicCounts(data).map(row => [row.id, row]));
  const reliable = !frequency.warning;
  const rows = [...frequency.topics.filter(topic => !topic.generic), ...frequency.topics.filter(topic => topic.generic)].map(topic => ({
    tema: pauTopicName(topic.topic),
    ...(reliable ? { examenes: topic.exams, porcentaje: `${topicShare(topic.exams, frequency.exams)} %` } : {}),
    ...(reliable && frequency.recent?.exams && topic.recent != null
      ? { modelo_nuevo: `${topic.recent} de ${frequency.recent.exams} (${topicShare(topic.recent, frequency.recent.exams)} %)` }
      : {}),
    ultima_vez: topic.last,
    ...(topic.generic ? { generico: true } : {}),
    ...(topic.group ? { grupo: topic.group } : {}),
    ...(topic.outOfSyllabus ? { fuera_del_temario: true } : {}),
    ...(topic.types?.length ? { tipos: topic.types.map(t => `${t.type}: ${t.exams}`) } : {}),
    ejercicios: counts.get(topic.topic)?.ejercicios ?? 0,
    por_anio: counts.get(topic.topic)?.por_anio ?? {},
  }));
  return output({
    asignatura: subjects[args.asignatura],
    examenes: frequency.exams,
    anios: frequency.years ? `${frequency.years[0]}–${frequency.years[1]}` : '',
    explicacion:
      'examenes: exámenes reales de la PAU de Andalucía en la Biblioteca (ordinaria y extraordinaria, con suplentes, reservas e incidencias; sin modelos). Por tema, en cuántos ha salido (aunque fuera en una de las opciones), qué porcentaje es y la última vez. Es un dato histórico: no quiere decir que vaya a caer. modelo_nuevo: lo mismo solo con los exámenes del modelo actual (desde 2025). generico: agrupa preguntas de varios temas. grupo: grupo del temario actual. fuera_del_temario: ya no entra en la PAU (no lo recomiendes para estudiar). tipos: tipos de ejercicio del tema. por_anio: ejercicios del tema cada año, por convocatoria.',
    ...(frequency.warning ? { aviso: frequencyWarningText(frequency.warning, subjects[args.asignatura]) } : {}),
    temas: rows,
  });
}

async function myProgress(args: Args<'mi_progreso'>, ctx: ToolContext): Promise<ToolOutput> {
  const subject = args.asignatura;
  const [data, progress, grades] = await Promise.all([
    load(ctx, subject),
    progressOf(ctx),
    readGrades(ctx.db, ctx.userId).catch(error => {
      console.error('mi_progreso: no se pudieron leer las notas', error);
      return null;
    }),
  ]);
  const shown = ctx.shown ?? new Set<string>();
  const mine = data.exercises.filter(exercise => progress.has(exercise.id));
  const done = mine.filter(exercise => progress.get(exercise.id) === 'done');
  const review = mine.filter(exercise => progress.get(exercise.id) === 'review');
  const frequency = topicCounts(data);

  const perTopic = frequency.map(row => ({
    tema: row.tema,
    id: row.id,
    examenes: row.examenes,
    hechos: done.filter(exercise => exercise.topics.includes(row.id)).length,
    a_repetir: review.filter(exercise => exercise.topics.includes(row.id)).length,
  }));
  // Flojos: los que tiene que repetir y, después, los que más caen y no ha tocado.
  const weak = [
    ...perTopic.filter(row => row.a_repetir > 0).sort((a, b) => b.a_repetir - a.a_repetir || b.examenes - a.examenes),
    ...perTopic.filter(row => row.a_repetir === 0 && row.hechos === 0),
  ].slice(0, 4);

  // Para practicar: lo que tiene que repetir y, después, ejercicios sin hacer de sus temas flojos (uno de cada).
  const practice: PauExercise[] = review.filter(exercise => !shown.has(exercise.id)).slice(0, MAX_CARDS);
  const order = [...weak, ...[...perTopic].sort((a, b) => a.hechos / a.examenes - b.hechos / b.examenes)];
  const queues = order.map(row =>
    ranked(
      data.exercises.filter(exercise => exercise.topics.includes(row.id) && !progress.has(exercise.id) && !shown.has(exercise.id)),
      progress,
      shown,
    ),
  );
  for (let round = 0; practice.length < MAX_CARDS && round < 3; round++) {
    for (const queue of queues) {
      if (practice.length >= MAX_CARDS) break;
      const next = queue.find(exercise => !practice.includes(exercise));
      if (next) practice.push(next);
    }
  }

  let notes: Record<string, unknown> = { error: 'No se han podido leer las notas ahora mismo.' };
  if (grades) {
    const items = grades.items.filter(item => item.subject === subject);
    const config = grades.configs[subject] ?? defaultSubjectConfig();
    const score = subjectScore(config, items);
    const value = score.final.value;
    notes = {
      media: value === null ? null : Math.round(value * 100) / 100,
      provisional: score.final.provisional,
      objetivo: config.courseTarget,
      notas: items.slice(-8).map(item => ({ titulo: item.title, nota: item.mark, fecha: item.date, trimestre: item.term, tipo: item.kind })),
    };
  }

  return output(
    {
      asignatura: subjects[subject],
      ejercicios_en_biblioteca: data.exercises.length,
      hechos: done.length,
      a_repetir: review.length,
      ...(mine.length ? {} : { aviso: 'Todavía no ha marcado ningún ejercicio de esta asignatura como hecho o para repetir.' }),
      temas_flojos: weak.map(row => ({
        tema: row.tema,
        motivo: row.a_repetir ? `tiene ${row.a_repetir} para repetir` : `sale en ${row.examenes} exámenes y no ha hecho ninguno`,
      })),
      por_tema: perTopic.filter(row => row.hechos || row.a_repetir).map(({ id: _, ...row }) => row),
      para_practicar: practice.map(exercise => brief(exercise, progress)),
      notas: notes,
    },
    practice,
    [],
    order.map(row => row.id),
  );
}

async function openExercise(args: Args<'abrir_ejercicio'>, ctx: ToolContext): Promise<ToolOutput> {
  const id = args.id.trim();
  const subject = [...PAU_SUBJECTS].sort((a, b) => b.length - a.length).find(candidate => id.startsWith(candidate + '-'));
  const data = subject ? await load(ctx, subject) : null;
  const exercise = data?.exercises.find(e => e.id === id);
  if (!data || !exercise) return output({ error: `No existe ningún ejercicio con el id «${clip(id, 80)}».` });
  const progress = await progressOf(ctx);
  const exam = data.exams.find(e => e.id === exercise.examId);
  const images = exercise.images.filter(path => RASTER.test(path)).slice(0, 2);
  const solution = exercise.solution;
  return output(
    {
      asignatura: subjects[exercise.subject],
      ...brief(exercise, progress, 1500),
      ...(images.length && !exercise.statement ? { enunciado: (exercise.context ? exercise.context + ' ' : '') + 'En la imagen.' } : {}),
      ...(images.length ? { imagenes: `Te mando ${images.length === 1 ? 'la imagen' : 'las imágenes'} del enunciado a continuación.` } : {}),
      solucion: solutionKind(exercise),
      ...(solution
        ? { resolucion: { texto: clip(solution.text, 1200), pasos: solution.steps.slice(0, 8).map(step => clip(step, 300)), fuente: solution.source } }
        : {}),
      ...(exam?.criteria ? { criterios: 'Hay criterios oficiales de corrección (PDF) en la Biblioteca.' } : {}),
    },
    [exercise],
    images,
  );
}

const RUN: { [T in ToolName]: (args: Args<T>, ctx: ToolContext) => Promise<ToolOutput> } = {
  buscar_ejercicios: searchExercises,
  temas_frecuentes: frequentTopics,
  mi_progreso: myProgress,
  abrir_ejercicio: openExercise,
};

/** La tarjeta de un ejercicio de la Biblioteca, o null si no existe. */
export async function exerciseCard(assets: AssetFetcher, subject: string, id: string): Promise<ExerciseCard | null> {
  if (!(PAU_SUBJECTS as string[]).includes(subject)) return null;
  const data = await subjectData(assets, subject).catch(() => null);
  const exercise = data?.exercises.find(e => e.id === id);
  return exercise ? cardOf(exercise) : null;
}

export const isToolName = (name: string): name is ToolName => (TOOL_NAMES as readonly string[]).includes(name);

/** Ejecuta una herramienta. Nunca falla: si algo va mal, la IA recibe un error que puede contar. */
export async function runTool(name: string, rawArgs: string, ctx: ToolContext): Promise<ToolOutput> {
  const fail = (error: string): ToolOutput => ({ content: JSON.stringify({ error }), cards: [], images: [] });
  if (!isToolName(name)) return fail(`No existe la herramienta «${clip(name, 40)}».`);
  let args: unknown;
  try {
    args = rawArgs.trim() ? JSON.parse(rawArgs) : {};
  } catch {
    return fail('Los argumentos no son un JSON válido.');
  }
  const parsed = ARGS[name].safeParse(args);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Argumentos no válidos.');
  try {
    return await (RUN[name] as (args: unknown, ctx: ToolContext) => Promise<ToolOutput>)(parsed.data, ctx);
  } catch (error) {
    console.error(`Herramienta ${name}: ha fallado`, error);
    return fail('No se han podido leer los datos ahora mismo.');
  }
}
