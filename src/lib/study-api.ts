/**
 * API del Plan de estudio: GET y POST /api/plan.
 *
 * GET                    → planes (con sus sesiones de la Agenda), historial de simulacros, preguntas que quedan y costes.
 * GET ?simulacro=<id>    → un simulacro entero (las soluciones de los generados, solo cuando está corregido).
 * POST, campo "action":
 *   propose          la IA propone las sesiones (o las rehace con los cambios que pide el alumno). No guarda nada.
 *   save             guarda el plan y sus sesiones en la Agenda (lo que el alumno ha revisado).
 *   replan           «Reorganizar»: lo que queda, desde hoy (sin IA).
 *   delete           borra el plan y sus sesiones sin hacer.
 *   simulacro        crea un simulacro: con ejercicios reales (sin IA) o generados por la IA.
 *   correct          la IA corrige un ejercicio (respuesta escrita o foto; la foto no se guarda).
 *   correct_sheet    la IA corrige de una vez lo que falta con 1 o 2 fotos de la hoja entera (no se guardan).
 *   finish           cierra el simulacro con la nota sobre 10.
 *   delete_simulacro borra un simulacro del historial.
 * Lo que gasta cada acción de IA está en AI_LIMITS.study (config.ts). Si la IA falla, no gasta.
 * Sin dependencias de React ni de cloudflare:workers: se prueba con node:test.
 */
import * as z from './zod-es.ts';
import { readBody } from './http.ts';
import { agendaSubjectIds, subjects } from './subjects.ts';
import { madridDayTime } from './tz.ts';
import { adaptStructure, examStructure } from './exam-structure.ts';
import { numbered, pickExercises, SIMULACRO_MAX_EXERCISES, totalScore } from './simulacro.ts';
import { typesFromNotes, withTypes } from './pau-types.ts';
import { exerciseOutOfSyllabus } from './pau-syllabus.ts';
import { subjectTypes } from './transcripts.ts';
import { activityDay, activityStatement } from './streak.ts';
import {
  PLAN_LIMITS,
  planDays,
  planRequestSchema,
  planSessionSchema,
  normalizeAdjustments,
  normalizePlan,
  fallbackPlan,
  PLAN_CHANGES_SCHEMA,
  PLAN_SCHEMA,
  replan,
  type PlanRequest,
} from './study-plan.ts';
import {
  applyMoves,
  countPlans,
  countSimulacros,
  deletePlan,
  deleteSimulacro,
  doneExercises,
  finishSimulacro,
  insertPlan,
  insertSimulacro,
  listPlans,
  listSimulacros,
  readPlan,
  readSimulacro,
  saveResult,
  savedSessions,
  usedExercises,
  type SimExercise,
  type SimResult,
  type Simulacro,
} from './study-store.ts';
import { AI_LIMITS, AI_MODELS, type AiModel } from './ai/config.ts';
import { loadExerciseContext, subjectData, type AssetFetcher } from './ai/exercise.ts';
import { estimateNeurons, readLimits, readUsage, refund, reserve, settle, type Limits, type Reservation } from './ai/limits.ts';
import { isJpegDataUrl } from './ai/photo.ts';
import type { AiMessage, AiProvider, AiRequest, AiUsage } from './ai/provider.ts';
import { LIMIT_MESSAGES } from './ai/shared.ts';
import {
  correctMessages,
  CORRECT_SCHEMA,
  generateMessages,
  GENERATE_SCHEMA,
  normalizeCorrection,
  normalizeGenerated,
  normalizeSheet,
  planMessages,
  SHEET_SCHEMA,
  sheetMessages,
  type CorrectTarget,
  type GeneratePart,
  type SheetItem,
} from './ai/study.ts';
import { parseModelJson } from './ai/voice.ts';

export type StudyDeps = {
  db: D1Database;
  /** null si la IA no está configurada. */
  provider: AiProvider | null;
  assets: AssetFetcher;
  now?: () => Date;
};

const MAX_BODY = 30_000;
const STUDY = AI_LIMITS.study;

const TEXT = {
  invalid: 'Petición no válida.',
  server: 'Algo ha fallado. Inténtalo otra vez en un momento.',
  noProvider: 'La IA no está disponible ahora mismo. Inténtalo más tarde.',
  failed: 'La IA no ha podido responder. Inténtalo otra vez: esta vez no cuenta.',
  subject: 'Elige una asignatura.',
  examPast: 'La fecha del examen tiene que ser a partir de mañana.',
  noDays: 'No quedan días para estudiar antes del examen con los días de descanso que has puesto.',
  sessionDates: 'Las sesiones tienen que ser entre hoy y la víspera del examen.',
  tooManyPlans: `Tienes ${STUDY.plansPerStudent} planes. Borra alguno para crear otro.`,
  noPlan: 'Ese plan ya no existe.',
  nothingToMove: 'No hay nada que reorganizar.',
  tooManySimulacros: `Tienes ${STUDY.simulacrosPerStudent} simulacros guardados. Borra alguno del historial para hacer otro.`,
  noReal: 'Para esta asignatura no hay exámenes de la PAU: prueba con «Generados por IA».',
  noExercises: 'No hay ejercicios de esos temas. Prueba con otros o con todos.',
  noTypes: 'No hay ejercicios reales de lo que pides. Prueba sin especificar o con «Generados por IA».',
  noSimulacro: 'Ese simulacro ya no existe.',
  closed: 'Este simulacro ya está corregido.',
  noIndex: 'Ese ejercicio no está en el simulacro.',
  answerLong: `La respuesta es demasiado larga (máximo ${STUDY.answerChars} caracteres).`,
  photoBig: 'La foto es demasiado grande.',
  photoInvalid: 'No se ha podido leer la foto. Prueba con otra.',
  generateFailed: 'La IA no ha podido preparar el simulacro. Inténtalo otra vez: esta vez no cuenta.',
  sheetPhotos: `Sube 1 o ${STUDY.sheetPhotos} fotos de tu hoja.`,
  sheetEmpty: 'No he encontrado tus respuestas en las fotos. Prueba con una foto más nítida y con la hoja entera: esta vez no cuenta.',
};
const USER_MESSAGES = new Set(Object.values(TEXT));

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

const uuid = z.string().uuid();
const subject = z.enum(agendaSubjectIds.filter(id => id !== 'general') as [string, ...string[]], { error: TEXT.subject });
const shortList = z.array(z.string().trim().min(1).max(80)).max(PLAN_LIMITS.maxTopics).default([]);

const bodySchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('propose'),
      request: planRequestSchema,
      changes: z.string().trim().max(500).optional(),
      previous: z
        .array(z.object({ date: z.string().max(10), title: z.string().max(PLAN_LIMITS.titleChars) }).strict())
        .max(PLAN_LIMITS.maxDays * PLAN_LIMITS.perDay)
        .optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal('save'),
      request: planRequestSchema,
      sessions: z
        .array(planSessionSchema)
        .min(1)
        .max(PLAN_LIMITS.maxDays * PLAN_LIMITS.perDay),
    })
    .strict(),
  z.object({ action: z.literal('replan'), id: uuid }).strict(),
  z.object({ action: z.literal('delete'), id: uuid }).strict(),
  z
    .object({
      action: z.literal('simulacro'),
      subject,
      topics: shortList,
      origin: z.enum(['real', 'ia']),
      count: z.number().int().min(1).max(SIMULACRO_MAX_EXERCISES),
      minutes: z.number().int().min(10).max(240),
      level: z.number().int().min(1).max(10).default(8),
      /** Lo que especifica el alumno («solo por partes y cambio de variable»). */
      notes: z.string().trim().max(300).default(''),
      planId: uuid.optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal('correct'),
      id: uuid,
      index: z
        .number()
        .int()
        .min(0)
        .max(SIMULACRO_MAX_EXERCISES - 1),
      answer: z.string().max(STUDY.answerChars, TEXT.answerLong).default(''),
      photo: z.string().max(AI_LIMITS.photo.maxChars, TEXT.photoBig).refine(isJpegDataUrl, TEXT.photoInvalid).optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal('correct_sheet'),
      id: uuid,
      photos: z
        .array(z.string().max(AI_LIMITS.photo.maxChars, TEXT.photoBig).refine(isJpegDataUrl, TEXT.photoInvalid))
        .min(1, TEXT.sheetPhotos)
        .max(STUDY.sheetPhotos, TEXT.sheetPhotos),
    })
    .strict(),
  z
    .object({
      action: z.literal('finish'),
      id: uuid,
      seconds: z
        .number()
        .int()
        .min(0)
        .max(6 * 3600),
    })
    .strict(),
  z.object({ action: z.literal('delete_simulacro'), id: uuid }).strict(),
]);
type Body = z.infer<typeof bodySchema>;
type BodyOf<A extends Body['action']> = Extract<Body, { action: A }>;

/** Error con un mensaje para el alumno. */
class StudyError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Lo que cuesta cada acción (para enseñarlo antes de pulsar). */
export const STUDY_COSTS = { plan: STUDY.planCost, generate: STUDY.generateCost, correct: STUDY.correctCost };

export async function handlePlan(req: Request, userId: string, deps: StudyDeps): Promise<Response> {
  const now = deps.now?.() ?? new Date();
  try {
    if (req.method === 'GET') {
      const id = new URL(req.url).searchParams.get('simulacro');
      if (id) {
        const simulacro = await readSimulacro(deps.db, userId, id.slice(0, 40));
        return simulacro ? reply({ simulacro: simulacroView(simulacro) }) : reply({ error: TEXT.noSimulacro }, 404);
      }
      const limits = await readLimits(deps.db);
      const [plans, simulacros, usage] = await Promise.all([
        listPlans(deps.db, userId),
        listSimulacros(deps.db, userId),
        readUsage(deps.db, userId, now, limits),
      ]);
      return reply({ plans, simulacros, ...usage, costs: STUDY_COSTS, today: today(now) });
    }
    if (req.method !== 'POST') return new Response(null, { status: 405 });
    if (req.headers.get('origin') !== new URL(req.url).origin) return reply({ error: 'Origen no autorizado' }, 403);
    const tooBig = () => reply({ error: 'Solicitud demasiado grande' }, 413);
    const raw = await readBody(req, MAX_BODY + STUDY.sheetPhotos * (AI_LIMITS.photo.maxChars + 1000));
    if (raw === null) return tooBig();
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return reply({ error: TEXT.invalid }, 400);
    }
    // Solo las fotos pueden pasar de 30 KB.
    if (raw.length - photoChars(data) > MAX_BODY) return tooBig();
    let body: Body;
    try {
      body = bodySchema.parse(data);
    } catch (error) {
      const message = error instanceof z.ZodError ? error.issues[0]?.message : undefined;
      return reply({ error: message && USER_MESSAGES.has(message) ? message : TEXT.invalid }, 400);
    }
    switch (body.action) {
      case 'propose':
        return await propose(body, userId, deps, now);
      case 'save':
        return await save(body, userId, deps, now);
      case 'replan':
        return await reorganize(body, userId, deps, now);
      case 'delete':
        if (!(await deletePlan(deps.db, userId, body.id))) return reply({ error: TEXT.noPlan }, 404);
        return reply({ deleted: true });
      case 'simulacro':
        return await createSimulacro(body, userId, deps, now);
      case 'correct':
        return await correct(body, userId, deps, now);
      case 'correct_sheet':
        return await correctSheet(body, userId, deps, now);
      case 'finish':
        return await finish(body, userId, deps, now);
      case 'delete_simulacro':
        await deleteSimulacro(deps.db, userId, body.id);
        return reply({ deleted: true });
    }
  } catch (error) {
    if (error instanceof StudyError) return reply({ error: error.message, ...(error.status === 429 ? { limit: true } : {}) }, error.status);
    console.error('Error en /api/plan', error);
    return reply({ error: TEXT.server }, 500);
  }
}

const today = (now: Date) => madridDayTime(now.getTime()).day;

/** Lo que ocupan las fotos de la petición (la de un ejercicio o las de la hoja). */
function photoChars(data: unknown): number {
  const { photo, photos } = (data ?? {}) as { photo?: unknown; photos?: unknown };
  const list = [photo, ...(Array.isArray(photos) ? photos.slice(0, STUDY.sheetPhotos) : [])];
  return list.reduce<number>((sum, item) => sum + (typeof item === 'string' ? item.length : 0), 0);
}
const courseOf = (subject: string): 1 | 2 => (subject.endsWith('-1') ? 1 : 2);

/** Un simulacro como lo ve el alumno: las soluciones de los ejercicios generados, solo al terminar. */
export function simulacroView(simulacro: Simulacro): Simulacro {
  if (simulacro.status === 'corregido') return simulacro;
  return { ...simulacro, exercises: simulacro.exercises.map(e => (e.kind === 'ia' ? { ...e, solution: '', criteria: '' } : e)) };
}

function checkRequest(request: PlanRequest, now: Date): string[] {
  if (request.examDate <= today(now)) throw new StudyError(TEXT.examPast);
  const days = planDays(today(now), request.examDate, request.restDays);
  if (!days.length) throw new StudyError(TEXT.noDays);
  return days;
}

// ---------- IA: una respuesta entera en JSON ----------

type Answer = { output: unknown; neurons: number };

/** Tokens aproximados de lo que se manda, si la IA no lo dice (unos 4 caracteres por token y 300 por imagen). */
function promptTokens(messages: AiMessage[]): number {
  let tokens = 0;
  for (const message of messages) {
    for (const part of typeof message.content === 'string' ? [{ type: 'text' as const, text: message.content }] : message.content) {
      tokens += part.type === 'text' ? Math.ceil(part.text.length / 4) : 300;
    }
  }
  return tokens;
}

/**
 * Pide la respuesta de una vez (sin streaming: gasta menos CPU) y la lee como JSON. Si la
 * IA falla, lanza el error con las neuronas que se hayan gastado.
 */
async function askJson(provider: AiProvider, model: AiModel, request: AiRequest): Promise<Answer> {
  let text = '';
  let usage: AiUsage | null = null;
  const spent = () => estimateNeurons(model, usage ?? { promptTokens: promptTokens(request.messages), completionTokens: Math.ceil(text.length / 4) });
  try {
    if (provider.complete) {
      const done = await provider.complete(request);
      text = done.text;
      usage = done.usage;
    } else {
      for await (const event of provider.stream(request)) {
        if (event.type === 'text') text += event.text;
        else if (event.type === 'usage') usage = event.usage;
      }
    }
  } catch (error) {
    throw Object.assign(error instanceof Error ? error : new Error(String(error)), { neurons: spent() });
  }
  return { output: parseModelJson(text), neurons: spent() };
}

const jsonRequest = (model: AiModel, name: string, schema: object, messages: AiMessage[], maxTokens: number, temperature: number): AiRequest => ({
  model: model.id,
  options: { ...model.options, response_format: { type: 'json_schema', json_schema: { name, schema } } },
  messages,
  maxTokens,
  temperature,
});

type Ok = Extract<Reservation, { ok: true }>;

/** Aparta lo que cuesta la acción, o responde que no le quedan. */
async function take(deps: StudyDeps, userId: string, now: Date, limits: Limits, count: number, photos = 0): Promise<Ok> {
  const reservation = await reserve(deps.db, userId, now, limits, count, photos);
  if (!reservation.ok) throw new StudyError(LIMIT_MESSAGES[reservation.reason], 429);
  return reservation;
}

/** La IA ha fallado: devuelve lo apartado y apunta las neuronas gastadas. */
async function giveBack(deps: StudyDeps, userId: string, reservation: Ok, error: unknown): Promise<void> {
  await refund(deps.db, userId, reservation);
  const neurons = (error as { neurons?: number }).neurons ?? 0;
  if (neurons) await settle(deps.db, userId, { day: reservation.day, reserved: 0 }, neurons);
}

// ---------- Plan ----------

async function propose(body: BodyOf<'propose'>, userId: string, deps: StudyDeps, now: Date): Promise<Response> {
  const days = checkRequest(body.request, now);
  const day = today(now);
  // Sin IA, el plan de reserva (no gasta nada).
  if (!deps.provider) return reply({ sessions: fallbackPlan(body.request, day), fallback: true });
  const changes = body.changes && body.previous?.length ? { changes: body.changes, previous: body.previous } : {};
  const reserved = await reserve(deps.db, userId, now, await readLimits(deps.db), STUDY.planCost);
  if (!reserved.ok) {
    // Sin preguntas, el primer plan sale igual (el de reserva); los cambios, no.
    if (changes.changes || reserved.reason === 'photo') throw new StudyError(LIMIT_MESSAGES[reserved.reason], 429);
    return reply({ sessions: fallbackPlan(body.request, day), fallback: true, limit: LIMIT_MESSAGES[reserved.reason] });
  }
  const reservation = reserved;
  const model = AI_MODELS.text;
  // Al pedir cambios, la IA puede cambiar también los temas, los minutos y los descansos.
  const options = changes.changes ? await topicOptions(deps, body.request.subject) : [];
  const allDays = changes.changes ? planDays(day, body.request.examDate) : undefined;
  const messages = planMessages(body.request, { subjectName: subjects[body.request.subject], days, today: day, ...changes, allDays, options });
  const schema = changes.changes ? PLAN_CHANGES_SCHEMA : PLAN_SCHEMA;
  let answer: Answer;
  try {
    answer = await askJson(deps.provider, model, jsonRequest(model, 'plan', schema, messages, STUDY.planTokens, 0.3));
  } catch (error) {
    console.error('Proponer el plan ha fallado', error);
    await giveBack(deps, userId, reservation, error);
    // Si era el primero, el de reserva; si pedía cambios, que lo vuelva a intentar.
    if (changes.changes) return reply({ error: TEXT.failed }, 502);
    return reply({ sessions: fallbackPlan(body.request, day), fallback: true, remaining: reservation.remaining + reservation.count });
  }
  let request = body.request;
  const adjusted = changes.changes ? normalizeAdjustments((answer.output as { ajustes?: unknown } | null)?.ajustes, request, options) : null;
  if (adjusted && planDays(day, request.examDate, adjusted.restDays ?? request.restDays).length) request = { ...request, ...adjusted };
  const { sessions, fallback } = normalizePlan(answer.output, request, day);
  if (fallback) {
    // La IA no ha servido: no cuenta, pero lo gastado se apunta.
    await giveBack(deps, userId, reservation, { neurons: answer.neurons });
    if (changes.changes) return reply({ error: TEXT.failed }, 502);
    return reply({ sessions, fallback: true, remaining: reservation.remaining + reservation.count });
  }
  await settle(deps.db, userId, reservation, answer.neurons);
  const changed = request !== body.request ? { request, adjusted: Object.keys(adjusted!) } : {};
  return reply({ sessions, fallback: false, remaining: reservation.remaining, ...changed });
}

/** Los temas de la asignatura en la Biblioteca (sin los que están fuera del temario); en 1.º, ninguno. */
async function topicOptions(deps: StudyDeps, subjectId: string): Promise<string[]> {
  if (courseOf(subjectId) !== 2) return [];
  const data = await subjectData(deps.assets, subjectId).catch(() => null);
  if (!data) return [];
  const topics = new Set(data.exercises.flatMap(exercise => exercise.topics));
  return [...topics].filter(topic => !exerciseOutOfSyllabus(subjectId, [topic])).sort();
}

async function save(body: BodyOf<'save'>, userId: string, deps: StudyDeps, now: Date): Promise<Response> {
  checkRequest(body.request, now);
  const day = today(now);
  if (body.sessions.some(s => s.date < day || s.date >= body.request.examDate)) throw new StudyError(TEXT.sessionDates);
  if ((await countPlans(deps.db, userId)) >= STUDY.plansPerStudent) throw new StudyError(TEXT.tooManyPlans);
  const id = crypto.randomUUID();
  const sessions = [...body.sessions].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  await insertPlan(deps.db, userId, id, body.request, sessions, now);
  const plan = (await listPlans(deps.db, userId)).find(p => p.id === id);
  return reply({ plan });
}

async function reorganize(body: BodyOf<'replan'>, userId: string, deps: StudyDeps, now: Date): Promise<Response> {
  const request = await readPlan(deps.db, userId, body.id);
  if (!request) return reply({ error: TEXT.noPlan }, 404);
  const sessions = await savedSessions(deps.db, userId, body.id);
  const { moves, overloaded } = replan(sessions, request, today(now));
  if (!moves.length) return reply({ error: TEXT.nothingToMove }, 422);
  await applyMoves(deps.db, userId, moves, now);
  const plan = (await listPlans(deps.db, userId)).find(p => p.id === body.id);
  return reply({ plan, moved: moves.length, overloaded });
}

// ---------- Simulacros ----------

/** Seed aleatoria para elegir ejercicios (cada simulacro, distinto). */
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];

/**
 * Las partes del simulacro: las del examen ajustadas a los temas elegidos (en orden y dando la
 * vuelta) o, sin estructura, «Ejercicio n».
 */
function partsFor(subjectId: string, count: number, topics: readonly string[]): GeneratePart[] {
  const full = courseOf(subjectId) === 2 ? examStructure(subjectId) : null;
  if (!full) return Array.from({ length: count }, (_, i) => ({ label: `Ejercicio ${i + 1}`, points: 10 / count }));
  const structure = adaptStructure(full, topics);
  return Array.from({ length: count }, (_, i) => {
    const part = structure.parts[i % structure.parts.length];
    return { label: numbered(part.label, i), points: part.points, ...(topics.length && part.topics ? { topics: [...part.topics] } : {}) };
  });
}

async function createSimulacro(body: BodyOf<'simulacro'>, userId: string, deps: StudyDeps, now: Date): Promise<Response> {
  if ((await countSimulacros(deps.db, userId)) >= STUDY.simulacrosPerStudent) throw new StudyError(TEXT.tooManySimulacros);
  const planId = body.planId && (await readPlan(deps.db, userId, body.planId)) ? body.planId : '';
  const base = { id: crypto.randomUUID(), planId, subject: body.subject, topics: body.topics, minutes: body.minutes, createdAt: now.toISOString() };
  const empty = { results: {}, status: 'abierto' as const, score: null, seconds: null, finishedAt: null };

  if (body.origin === 'real') {
    const structure = courseOf(body.subject) === 2 ? examStructure(body.subject) : null;
    const data = structure ? await subjectData(deps.assets, body.subject).catch(() => null) : null;
    if (!structure || !data) throw new StudyError(TEXT.noReal, 422);
    const [done, used, classified] = await Promise.all([
      doneExercises(deps.db, userId),
      usedExercises(deps.db, userId, body.subject),
      subjectTypes(deps.db, body.subject),
    ]);
    // Los tipos clasificados (D1) se juntan con los de los datos, por si el alumno pide alguno.
    const exercises = classified.size ? data.exercises.map(exercise => withTypes(exercise, classified.get(exercise.id))) : data.exercises;
    const types = typesFromNotes(body.subject, body.topics, body.notes);
    const picked = pickExercises({ structure, exercises, exams: data.exams, topics: body.topics, types, count: body.count, done, used, seed: seed() });
    if (!picked.length) throw new StudyError(types.length ? TEXT.noTypes : TEXT.noExercises, 422);
    const simulacro: Simulacro = { ...base, ...empty, origin: 'real', level: null, exercises: picked.map(p => ({ kind: 'real', ...p })) };
    await insertSimulacro(deps.db, userId, simulacro);
    return reply({ simulacro: simulacroView(simulacro) });
  }

  if (!deps.provider) return reply({ error: TEXT.noProvider }, 503);
  const reservation = await take(deps, userId, now, await readLimits(deps.db), STUDY.generateCost);
  const count = Math.min(body.count, STUDY.maxGenerated);
  const parts = partsFor(body.subject, count, body.topics);
  const model = AI_MODELS.text;
  const messages = generateMessages({
    subjectName: subjects[body.subject],
    course: courseOf(body.subject),
    topics: body.topics,
    notes: body.notes,
    level: body.level,
    parts,
    goal: courseOf(body.subject) === 2 ? 'la PAU' : 'un examen del instituto',
  });
  let answer: Answer;
  try {
    answer = await askJson(deps.provider, model, jsonRequest(model, 'simulacro', GENERATE_SCHEMA, messages, STUDY.generateTokens, 0.7));
  } catch (error) {
    console.error('Generar el simulacro ha fallado', error);
    await giveBack(deps, userId, reservation, error);
    return reply({ error: TEXT.generateFailed }, 502);
  }
  const generated = normalizeGenerated(answer.output, parts);
  // Menos de la mitad: no sirve.
  if (generated.length < Math.ceil(parts.length / 2)) {
    await giveBack(deps, userId, reservation, { neurons: answer.neurons });
    return reply({ error: TEXT.generateFailed }, 502);
  }
  await settle(deps.db, userId, reservation, answer.neurons);
  const exercises: SimExercise[] = generated.map(e => ({ kind: 'ia', ...e }));
  const simulacro: Simulacro = { ...base, ...empty, origin: 'ia', level: body.level, exercises };
  await insertSimulacro(deps.db, userId, simulacro);
  return reply({ simulacro: simulacroView(simulacro), remaining: reservation.remaining });
}

async function openSimulacro(deps: StudyDeps, userId: string, id: string): Promise<Simulacro> {
  const simulacro = await readSimulacro(deps.db, userId, id);
  if (!simulacro) throw new StudyError(TEXT.noSimulacro, 404);
  if (simulacro.status !== 'abierto') throw new StudyError(TEXT.closed, 409);
  return simulacro;
}

async function correct(body: BodyOf<'correct'>, userId: string, deps: StudyDeps, now: Date): Promise<Response> {
  const simulacro = await openSimulacro(deps, userId, body.id);
  const exercise = simulacro.exercises[body.index];
  if (!exercise) throw new StudyError(TEXT.noIndex);
  // Ya corregido: lo mismo otra vez, sin gastar.
  const before = simulacro.results[String(body.index)];
  if (before) return reply({ result: before });
  const answer = body.answer.trim();
  // Sin respuesta no hace falta la IA.
  if (!answer && !body.photo) {
    const result: SimResult = { score: 0, good: '', wrong: 'Sin respuesta.', tip: '', answer: '', photo: false };
    await saveResult(deps.db, userId, body.id, body.index, result);
    return reply({ result });
  }
  if (!deps.provider) return reply({ error: TEXT.noProvider }, 503);

  const target = await targetOf(deps, simulacro, exercise);
  const reservation = await take(deps, userId, now, await readLimits(deps.db), STUDY.correctCost, body.photo ? 1 : 0);
  const model = AI_MODELS.vision;
  const request = jsonRequest(model, 'correccion', CORRECT_SCHEMA, correctMessages(target, answer, body.photo), STUDY.correctTokens, 0.2);
  let reply_: Answer;
  try {
    reply_ = await askJson(deps.provider, model, request);
  } catch (error) {
    console.error('Corregir ha fallado', error);
    await giveBack(deps, userId, reservation, error);
    return reply({ error: TEXT.failed }, 502);
  }
  const correction = normalizeCorrection(reply_.output, exercise.points);
  if (!correction) {
    await giveBack(deps, userId, reservation, { neurons: reply_.neurons });
    return reply({ error: TEXT.failed }, 502);
  }
  const result: SimResult = { ...correction, answer, photo: !!body.photo };
  await settle(deps.db, userId, reservation, reply_.neurons);
  // Si a la vez se ha corregido otra vez el mismo, se queda la primera.
  if (!(await saveResult(deps.db, userId, body.id, body.index, result))) {
    const again = await readSimulacro(deps.db, userId, body.id);
    const saved = again?.results[String(body.index)];
    if (saved) return reply({ result: saved, remaining: reservation.remaining, photos: reservation.photosRemaining });
    throw new StudyError(TEXT.closed, 409);
  }
  return reply({ result, remaining: reservation.remaining, photos: reservation.photosRemaining });
}

/** Lo que hace falta para corregir un ejercicio del simulacro. */
async function targetOf(deps: StudyDeps, simulacro: Simulacro, exercise: SimExercise): Promise<CorrectTarget> {
  if (exercise.kind === 'real') {
    const context = await loadExerciseContext(deps.assets, simulacro.subject, exercise.id, deps.db);
    if (!context) throw new StudyError(TEXT.noIndex, 404);
    return { kind: 'real', context, part: exercise.part, points: exercise.points };
  }
  const { kind: _kind, ...generated } = exercise;
  return { kind: 'ia', subjectName: subjects[simulacro.subject] ?? simulacro.subject, ...generated };
}

/**
 * Hoja entera: la IA busca en 1 o 2 fotos la respuesta de cada ejercicio que falta y los corrige
 * todos en una petición. Lo ya corregido (en el chat) se queda; lo que no está en las fotos sigue
 * sin corregir y no gasta.
 */
async function correctSheet(body: BodyOf<'correct_sheet'>, userId: string, deps: StudyDeps, now: Date): Promise<Response> {
  const simulacro = await openSimulacro(deps, userId, body.id);
  const pending = simulacro.exercises.flatMap((exercise, index) => (simulacro.results[String(index)] ? [] : [{ exercise, index, number: index + 1 }]));
  if (!pending.length) return reply({ results: {}, missing: [] });
  if (!deps.provider) return reply({ error: TEXT.noProvider }, 503);
  const items: SheetItem[] = [];
  for (const p of pending) items.push({ number: p.number, target: await targetOf(deps, simulacro, p.exercise) });
  const reservation = await take(deps, userId, now, await readLimits(deps.db), STUDY.correctCost * pending.length, body.photos.length);
  const model = AI_MODELS.vision;
  const maxTokens = 200 + STUDY.sheetTokensPerExercise * pending.length;
  let answer: Answer;
  try {
    answer = await askJson(deps.provider, model, jsonRequest(model, 'hoja', SHEET_SCHEMA, sheetMessages(items, body.photos), maxTokens, 0.2));
  } catch (error) {
    console.error('Corregir la hoja ha fallado', error);
    await giveBack(deps, userId, reservation, error);
    return reply({ error: TEXT.failed }, 502);
  }
  const { found, missing } = normalizeSheet(answer.output, pending.map(p => ({ number: p.number, points: p.exercise.points })));
  if (!found.size) {
    await giveBack(deps, userId, reservation, { neurons: answer.neurons });
    return reply({ error: TEXT.sheetEmpty }, 422);
  }
  // Los que no están en la hoja no gastan pregunta (las fotos y las neuronas, sí).
  if (missing.length) await refund(deps.db, userId, { ...reservation, count: STUDY.correctCost * missing.length, reserved: 0, photos: 0 });
  await settle(deps.db, userId, reservation, answer.neurons);
  const results: Record<string, SimResult> = {};
  for (const p of pending) {
    const correction = found.get(p.number);
    if (!correction) continue;
    const result: SimResult = { score: correction.score, good: correction.good, wrong: correction.wrong, tip: correction.tip, answer: '', photo: true, read: correction.read };
    // Si a la vez se ha corregido en el chat, se queda esa.
    if (await saveResult(deps.db, userId, body.id, p.index, result)) results[String(p.index)] = result;
  }
  return reply({
    results,
    missing: missing.map(number => number - 1),
    remaining: reservation.remaining + STUDY.correctCost * missing.length,
    photos: reservation.photosRemaining,
  });
}

async function finish(body: BodyOf<'finish'>, userId: string, deps: StudyDeps, now: Date): Promise<Response> {
  const simulacro = await openSimulacro(deps, userId, body.id);
  const blank: SimResult = { score: 0, good: '', wrong: 'Sin respuesta.', tip: '', answer: '', photo: false };
  const results: Record<string, SimResult> = {};
  simulacro.exercises.forEach((_, i) => (results[String(i)] = simulacro.results[String(i)] ?? blank));
  const score = totalScore(simulacro.exercises.map((e, i) => ({ score: results[String(i)].score, points: e.points })));
  if (!(await finishSimulacro(deps.db, userId, body.id, results, score, body.seconds, now))) throw new StudyError(TEXT.closed, 409);
  // Los ejercicios reales que ha respondido cuentan como hechos (si no tenían otro estado) y hoy cuenta para la racha.
  const answered = simulacro.exercises.flatMap((e, i) => (e.kind === 'real' && (results[String(i)].answer || results[String(i)].photo) ? [e.id] : []));
  const statements = answered.map(id =>
    deps.db
      .prepare("INSERT INTO progress (user_id,id,status,updated_at) VALUES (?,?,'done',?) ON CONFLICT(user_id,id) DO NOTHING")
      .bind(userId, id, now.toISOString()),
  );
  if (Object.values(results).some(r => r.answer || r.photo)) statements.push(activityStatement(deps.db, userId, activityDay(now.getTime()), now));
  if (statements.length) await deps.db.batch(statements);
  return reply({ simulacro: { ...simulacro, results, score, seconds: body.seconds, status: 'corregido', finishedAt: now.toISOString() } });
}
