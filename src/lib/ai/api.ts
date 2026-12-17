/**
 * API de la IA: GET y POST /api/ai.
 *
 * GET                     → conversaciones del Profesor IA y preguntas que quedan hoy.
 * GET ?conversation=<id>  → mensajes de una conversación.
 * POST, campo "action":
 *   exercise   «Explícame este ejercicio» (modo explain, hint o ask). El historial lo manda el navegador.
 *   chat       Profesor IA. El historial se guarda en D1. Puede llevar una foto (no se guarda: queda una descripción).
 *              La IA puede consultar herramientas (tools.ts): la Biblioteca y el progreso del alumno.
 *   exercise_chat  «Seguir en el chat»: conversación del Profesor IA con un ejercicio cargado. No gasta.
 *   voice      Añadir a la Agenda por voz: audio → texto → lista de exámenes y tareas (borrador, no
 *              guarda nada). El audio no se guarda. Responde con JSON, sin streaming.
 *   dictate    Micrófono de los chats: audio → texto, que se queda en la caja para revisarlo antes
 *              de enviar. El audio no se guarda. Responde con JSON.
 *   delete     borra una conversación.  delete_all  borra todas.
 *
 * exercise y chat responden en streaming: una línea JSON por evento (StreamEvent).
 * Sin dependencias de React ni de cloudflare:workers: se prueba con node:test.
 */
import * as z from '../zod-es.ts';
import { readBody } from '../http.ts';
import { bachTrackLabels, parseCourse, selectedFirstYear, selectedSubjects, type BachTrack } from '../bach-track.ts';
import { madridDayTime } from '../tz.ts';
import { subjects } from '../subjects.ts';
import {
  ChatError,
  createExerciseConversation,
  deleteAllConversations,
  deleteConversation,
  listConversations,
  readConversation,
  saveAnswer,
  startTurn,
  titleOf,
  undoTurn,
  updateQuestion,
  type Turn,
} from './chat-store.ts';
import { AI_LIMITS, AI_MODELS, type AiModel } from './config.ts';
import { imageDataUrl, loadExerciseContext, type AssetFetcher } from './exercise.ts';
import { fakeProvider } from './fake.ts';
import { estimateNeurons, readLimits, readUsage, refund, reserve, settle, type Limits, type Reservation } from './limits.ts';
import { cleanDescription, isJpegDataUrl, withPhoto } from './photo.ts';
import { chatMessages, describeMessages, exerciseMessages, MARKERS, type StudentProfile } from './prompts.ts';
import type { AiMessage, AiProvider, AiRequest, AiUsage, SpeechResult } from './provider.ts';
import { LIMIT_MESSAGES, MAX_CARDS, type ExerciseCard, type StreamEvent, type ToolName } from './shared.ts';
import { TOOL_DEFS, exerciseCard, isToolName, runTool, type ToolContext } from './tools.ts';
import { cleanTranscript, parseModelJson, toDraft, voiceMessages, VOICE_SCHEMA, type VoiceSubject } from './voice.ts';
import { workersAiProvider, type AiBinding } from './workers-ai.ts';

export type AiDeps = {
  db: D1Database;
  /** null si la IA no está configurada. */
  provider: AiProvider | null;
  /** Archivos de web/ (datos PAU e imágenes). */
  assets: AssetFetcher;
  /** Deja terminar una tarea después de responder (ctx.waitUntil). */
  waitUntil: (promise: Promise<unknown>) => void;
  now?: () => Date;
};

/** AI_PROVIDER=fake (wrangler dev en local) usa el proveedor falso; si no, el binding AI. */
export function chooseProvider(env: { AI?: AiBinding; AI_PROVIDER?: string }): AiProvider | null {
  if (env.AI_PROVIDER === 'fake') return fakeProvider({ delayMs: 25 });
  return env.AI ? workersAiProvider(env.AI) : null;
}

/** 30 KB por petición, sin contar la foto ni el audio, que tienen su propio límite (AI_LIMITS.photo y AI_LIMITS.voice). */
const MAX_BODY = 30_000;
const TEXT = {
  noProvider: 'La IA no está disponible ahora mismo. Inténtalo más tarde.',
  noExercise: 'No encuentro ese ejercicio.',
  noConversation: 'Esa conversación ya no existe.',
  empty: 'Escribe tu pregunta.',
  long: `Tu pregunta es demasiado larga (máximo ${AI_LIMITS.messageChars} caracteres).`,
  invalid: 'Petición no válida.',
  failed: 'La IA no ha podido responder. Inténtalo otra vez: esta pregunta no cuenta.',
  broken: 'La respuesta se ha cortado por un error. Si quieres, pídeme que siga.',
  tooLong: 'La respuesta era larga y se ha cortado. Pídeme que siga.',
  server: 'Algo ha fallado. Inténtalo otra vez en un momento.',
  photoBig: 'La foto es demasiado grande.',
  photoInvalid: 'No se ha podido leer la foto. Prueba con otra.',
  audioBig: 'La grabación es demasiado larga (máximo 1 minuto).',
  audioInvalid: 'No se ha podido leer la grabación. Vuelve a grabar.',
  voiceEmpty: 'No te he entendido. Habla cerca del micrófono y vuelve a intentarlo.',
  voiceNothing: 'No he encontrado exámenes ni tareas en lo que has dicho. Prueba otra vez, por ejemplo: «Mañana examen de Química».',
  voiceFailed: 'No he podido entender la grabación. Inténtalo otra vez: esta vez no cuenta.',
};

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

const question = z.string().max(AI_LIMITS.messageChars, TEXT.long);
const turn = z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(8000) }).strict();
/** Audio en base64 (Agenda por voz y dictar). */
const audio = z
  .string()
  .min(1, TEXT.audioInvalid)
  .max(AI_LIMITS.voice.maxChars, TEXT.audioBig)
  .regex(/^[A-Za-z0-9+/]+={0,2}$/, TEXT.audioInvalid);
const bodySchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('exercise'),
      subject: z.string().min(1).max(40),
      exerciseId: z.string().min(1).max(200),
      mode: z.enum(['explain', 'hint', 'ask']),
      question: question.optional(),
      history: z.array(turn).max(AI_LIMITS.historyMessages).default([]),
    })
    .strict(),
  z
    .object({
      action: z.literal('chat'),
      conversationId: z.string().uuid().optional(),
      message: question,
      photo: z.string().max(AI_LIMITS.photo.maxChars, TEXT.photoBig).refine(isJpegDataUrl, TEXT.photoInvalid).optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal('exercise_chat'),
      subject: z.string().min(1).max(40),
      exerciseId: z.string().min(1).max(200),
      history: z.array(turn).max(AI_LIMITS.historyMessages).default([]),
    })
    .strict(),
  z.object({ action: z.literal('voice'), audio }).strict(),
  z.object({ action: z.literal('dictate'), audio }).strict(),
  z.object({ action: z.literal('delete'), id: z.string().min(1).max(100) }).strict(),
  z.object({ action: z.literal('delete_all') }).strict(),
]);
const USER_MESSAGES = new Set(Object.values(TEXT));

export async function handleAi(req: Request, userId: string, deps: AiDeps): Promise<Response> {
  const now = deps.now?.() ?? new Date();
  try {
    if (req.method === 'GET') {
      const id = new URL(req.url).searchParams.get('conversation');
      if (id) {
        const conversation = await readConversation(deps.db, userId, id.slice(0, 100));
        return conversation ? reply({ conversation }) : reply({ error: TEXT.noConversation }, 404);
      }
      const [conversations, usage] = await Promise.all([
        listConversations(deps.db, userId),
        readLimits(deps.db).then(limits => readUsage(deps.db, userId, now, limits)),
      ]);
      return reply({ conversations, ...usage });
    }
    if (req.method !== 'POST') return new Response(null, { status: 405 });
    if (req.headers.get('origin') !== new URL(req.url).origin) return reply({ error: 'Origen no autorizado' }, 403);
    const tooBig = () => reply({ error: 'Solicitud demasiado grande' }, 413);
    const raw = await readBody(req, MAX_BODY + Math.max(AI_LIMITS.photo.maxChars, AI_LIMITS.voice.maxChars) + 1000);
    if (raw === null) return tooBig();
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return reply({ error: TEXT.invalid }, 400);
    }
    // Solo la foto y el audio pueden pasar de 30 KB.
    const { photo, audio } = (data ?? {}) as { photo?: unknown; audio?: unknown };
    const big = (typeof photo === 'string' ? photo.length : 0) + (typeof audio === 'string' ? audio.length : 0);
    if (raw.length - big > MAX_BODY) return tooBig();
    let body: z.infer<typeof bodySchema>;
    try {
      body = bodySchema.parse(data);
    } catch (error) {
      const message = error instanceof z.ZodError ? error.issues[0]?.message : undefined;
      return reply({ error: message && USER_MESSAGES.has(message) ? message : TEXT.invalid }, 400);
    }
    if (body.action === 'delete') {
      await deleteConversation(deps.db, userId, body.id);
      return reply({ deleted: true });
    }
    if (body.action === 'delete_all') {
      await deleteAllConversations(deps.db, userId);
      return reply({ deleted: true });
    }
    if (body.action === 'exercise_chat') {
      const card = await exerciseCard(deps.assets, body.subject, body.exerciseId);
      if (!card) return reply({ error: TEXT.noExercise }, 404);
      return reply(await createExerciseConversation(deps.db, userId, card, body.history, now));
    }
    if (!deps.provider) return reply({ error: TEXT.noProvider }, 503);
    const limits = await readLimits(deps.db);
    if (body.action === 'exercise') return await exercise(body, userId, deps, deps.provider, now, limits);
    if (body.action === 'voice') return await voice(body, userId, deps, deps.provider, now, limits);
    if (body.action === 'dictate') return await dictate(body, userId, deps, deps.provider, now, limits);
    return await chat(body, userId, deps, deps.provider, now, limits);
  } catch (error) {
    if (error instanceof ChatError) return reply({ error: error.message }, 400);
    console.error('Error en /api/ai', error);
    return reply({ error: TEXT.server }, 500);
  }
}

type ExerciseBody = Extract<z.infer<typeof bodySchema>, { action: 'exercise' }>;
type ChatBody = Extract<z.infer<typeof bodySchema>, { action: 'chat' }>;
type VoiceBody = Extract<z.infer<typeof bodySchema>, { action: 'voice' }>;
type DictateBody = Extract<z.infer<typeof bodySchema>, { action: 'dictate' }>;

/** Las asignaturas del curso que tiene puesto en Ajustes (como la Agenda). */
async function courseSubjects(db: D1Database, userId: string): Promise<VoiceSubject[]> {
  const rows = await db
    .prepare("SELECT key, value FROM settings WHERE user_id = ? AND key IN ('bach_track', 'selected_subjects', 'first_year_subjects', 'course')")
    .bind(userId)
    .all<{ key: string; value: string }>();
  const settings: Record<string, string | undefined> = Object.fromEntries(rows.results.map(row => [row.key, row.value]));
  const track = settings.bach_track ?? '';
  const ids = parseCourse(settings.course) === 1 ? selectedFirstYear(track, settings.first_year_subjects) : selectedSubjects(track, settings.selected_subjects);
  return ids.flatMap(id => (subjects[id] ? [{ id, name: subjects[id] }] : []));
}

/**
 * Añadir por voz: el audio pasa a texto y el modelo de texto saca la lista (JSON Schema).
 * Cuenta AI_LIMITS.voice.cost preguntas, también si no se entiende nada; si falla la IA, no.
 * Las neuronas gastadas se apuntan siempre. No se guarda nada: el alumno revisa el borrador.
 */
async function voice(body: VoiceBody, userId: string, deps: AiDeps, provider: AiProvider, now: Date, limits: Limits): Promise<Response> {
  const heard = await listen(body.audio, userId, deps, provider, now, limits, 'Añadir por voz');
  if (heard instanceof Response) return heard;
  const { reservation, transcript } = heard;
  let neurons = heard.neurons;
  const failed = async (error: unknown) => {
    console.error('Añadir por voz ha fallado', error);
    await refund(deps.db, userId, reservation);
    await settle(deps.db, userId, { day: reservation.day, reserved: 0 }, neurons);
    return reply({ error: TEXT.voiceFailed }, 502);
  };

  const context = { today: madridDayTime(now.getTime()).day, subjects: await courseSubjects(deps.db, userId) };
  const model = AI_MODELS.text;
  const request: AiRequest = {
    model: model.id,
    options: { ...model.options, response_format: { type: 'json_schema', json_schema: { name: 'agenda', schema: VOICE_SCHEMA } } },
    messages: voiceMessages(transcript, context),
    maxTokens: AI_LIMITS.voice.maxTokens,
    temperature: 0,
  };
  let text = '';
  let usage: AiUsage | null = null;
  try {
    for await (const event of provider.stream(request)) {
      if (event.type === 'text') text += event.text;
      else if (event.type === 'usage') usage = event.usage;
    }
  } catch (error) {
    neurons += estimateNeurons(model, { promptTokens: promptTokens(request.messages), completionTokens: Math.ceil(text.length / 4) });
    return failed(error);
  }
  neurons += estimateNeurons(model, usage ?? { promptTokens: promptTokens(request.messages), completionTokens: Math.ceil(text.length / 4) });
  const output = parseModelJson(text);
  if (output === null) return failed(new Error('La lista no es JSON: ' + text.slice(0, 200)));
  await settle(deps.db, userId, reservation, neurons);
  const items = toDraft(output, context);
  if (!items.length) return reply({ error: TEXT.voiceNothing, transcript, remaining: reservation.remaining }, 422);
  return reply({ items, transcript, remaining: reservation.remaining });
}

type Heard = { reservation: Extract<Reservation, { ok: true }>; transcript: string; neurons: number };

/**
 * Pasa el audio a texto (Agenda por voz y dictar). Gasta AI_LIMITS.voice.cost preguntas,
 * también si no se entiende nada; si falla la IA, no. Si no hay texto, responde ya.
 */
async function listen(audio: string, userId: string, deps: AiDeps, provider: AiProvider, now: Date, limits: Limits, what: string): Promise<Heard | Response> {
  if (!provider.transcribe) return reply({ error: TEXT.noProvider }, 503);
  const reservation = await reserve(deps.db, userId, now, limits, AI_LIMITS.voice.cost);
  if (!reservation.ok) return reply({ error: LIMIT_MESSAGES[reservation.reason], limit: true }, 429);
  const speech = AI_MODELS.speech;
  let heard: SpeechResult;
  try {
    heard = await provider.transcribe({ model: speech.id, options: speech.options, audio });
  } catch (error) {
    console.error(what + ' ha fallado', error);
    await refund(deps.db, userId, reservation);
    return reply({ error: TEXT.voiceFailed }, 502);
  }
  // Si el modelo no dice lo que dura, se cuenta como el máximo.
  const seconds = Math.min(heard.seconds ?? AI_LIMITS.voice.maxSeconds, AI_LIMITS.voice.maxSeconds * 2);
  const neurons = (seconds / 60) * speech.neuronsPerAudioMinute;
  const transcript = cleanTranscript(heard.text).slice(0, AI_LIMITS.messageChars);
  if (!transcript) {
    await settle(deps.db, userId, reservation, neurons);
    return reply({ error: TEXT.voiceEmpty, remaining: reservation.remaining }, 422);
  }
  return { reservation, transcript, neurons };
}

/** Dictar: solo pasa a texto. El texto vuelve a la caja del chat; no se envía ni se guarda nada. */
async function dictate(body: DictateBody, userId: string, deps: AiDeps, provider: AiProvider, now: Date, limits: Limits): Promise<Response> {
  const heard = await listen(body.audio, userId, deps, provider, now, limits, 'Dictar');
  if (heard instanceof Response) return heard;
  await settle(deps.db, userId, heard.reservation, heard.neurons);
  return reply({ text: heard.transcript, remaining: heard.reservation.remaining });
}

async function exercise(body: ExerciseBody, userId: string, deps: AiDeps, provider: AiProvider, now: Date, limits: Limits): Promise<Response> {
  if (body.mode === 'ask' && !body.question?.trim()) return reply({ error: TEXT.empty }, 400);
  // Primero el ejercicio: si no existe, no se gasta ninguna pregunta.
  const context = await loadExerciseContext(deps.assets, body.subject, body.exerciseId, deps.db);
  if (!context) return reply({ error: TEXT.noExercise }, 404);
  const reservation = await reserve(deps.db, userId, now, limits);
  if (!reservation.ok) return reply({ error: LIMIT_MESSAGES[reservation.reason], limit: true }, 429);
  const model = AI_MODELS.vision;
  const request: AiRequest = {
    model: model.id,
    options: model.options,
    messages: exerciseMessages(context, body.history, body.mode, body.question),
    maxTokens: AI_LIMITS.maxOutputTokens[body.mode],
  };
  return stream(
    deps,
    round(provider, model, request),
    { type: 'start', remaining: reservation.remaining },
    {
      done: async () => {},
      failed: () => refund(deps.db, userId, reservation),
      spent: neurons => settle(deps.db, userId, reservation, neurons),
    },
  );
}

async function profileOf(db: D1Database, userId: string): Promise<StudentProfile> {
  const rows = await db
    .prepare("SELECT key, value FROM settings WHERE user_id = ? AND key IN ('bach_track', 'selected_subjects')")
    .bind(userId)
    .all<{ key: string; value: string }>();
  const settings: Record<string, string | undefined> = Object.fromEntries(rows.results.map(row => [row.key, row.value]));
  const track = settings.bach_track ?? '';
  const label = bachTrackLabels[track as BachTrack] as string | undefined;
  // Como en Ajustes: las elegidas o, si no hay, las de su modalidad. Sin modalidad ni elección, ninguna.
  const ids = label || settings.selected_subjects ? selectedSubjects(track, settings.selected_subjects) : [];
  return { track: label, subjects: ids.map(id => subjects[id]).filter(Boolean) };
}

type Description = { text: string | null; neurons: number };

/** Pide a la IA una descripción breve de la foto, para guardarla en el historial en su lugar. Nunca falla. */
async function describePhoto(provider: AiProvider, photo: string): Promise<Description> {
  const model = AI_MODELS.vision;
  const request: AiRequest = {
    model: model.id,
    options: model.options,
    messages: describeMessages(photo),
    maxTokens: AI_LIMITS.photo.describeTokens,
    temperature: 0.2,
  };
  let text = '';
  let usage: AiUsage | null = null;
  try {
    for await (const event of provider.stream(request)) {
      if (event.type === 'text') text += event.text;
      else if (event.type === 'usage') usage = event.usage;
    }
  } catch (error) {
    console.error('No se pudo describir la foto', error);
  }
  usage ??= { promptTokens: promptTokens(request.messages), completionTokens: Math.ceil(text.length / 4) };
  return { text: cleanDescription(text), neurons: estimateNeurons(model, usage) };
}

async function chat(body: ChatBody, userId: string, deps: AiDeps, provider: AiProvider, now: Date, limits: Limits): Promise<Response> {
  const message = body.message.trim();
  const photo = body.photo;
  if (!message && !photo) return reply({ error: TEXT.empty }, 400);
  // Un mensaje con foto gasta una foto de su cupo, no una pregunta.
  const reservation = await reserve(deps.db, userId, now, limits, photo ? 0 : 1, photo ? 1 : 0);
  // Sin fotos, el chat no se bloquea: puede preguntar sin foto.
  if (!reservation.ok) return reply({ error: LIMIT_MESSAGES[reservation.reason], limit: reservation.reason !== 'photo' }, 429);
  let turn: Turn;
  let profile: StudentProfile;
  try {
    [turn, profile] = await Promise.all([
      photo
        ? startTurn(deps.db, userId, body.conversationId, withPhoto(message, null), now, AI_LIMITS, message ? titleOf(message) : 'Foto')
        : startTurn(deps.db, userId, body.conversationId, message, now),
      profileOf(deps.db, userId),
    ]);
  } catch (error) {
    await refund(deps.db, userId, reservation);
    throw error;
  }
  // La descripción se pide a la vez que la respuesta; la foto no se guarda.
  const described: Promise<Description> = photo ? describePhoto(provider, photo) : Promise.resolve({ text: null, neurons: 0 });
  // Conversación de un ejercicio («Seguir en el chat»): su contexto va con el primer mensaje.
  const exercise = turn.exercise ? await loadExerciseContext(deps.assets, turn.exercise.subject, turn.exercise.id, deps.db).catch(() => null) : null;
  // Las herramientas gastan preguntas: si no le quedan, la IA no las tiene y se le dice.
  const tools = reservation.remaining >= AI_LIMITS.tools.cost ? 'on' : 'limit';
  const model = photo || exercise ? AI_MODELS.vision : AI_MODELS.text;
  const shown = new Set([...turn.history.flatMap(past => past.cards ?? []).map(card => card.id), ...(turn.exercise ? [turn.exercise.id] : [])]);
  const extra: Extra = { reservation: null };
  const steps = toolRounds({
    deps,
    provider,
    model,
    userId,
    now,
    tools: tools === 'on',
    limits,
    shown,
    extra,
    messages: chatMessages(profile, turn.history, message, photo, { tools, ...(exercise ? { exercise } : {}) }),
  });
  const start: StreamEvent = {
    type: 'start',
    remaining: reservation.remaining,
    photos: reservation.photosRemaining,
    conversationId: turn.conversationId,
    title: turn.title,
  };
  return stream(deps, steps, start, {
    done: async (answer, cards) => {
      await saveAnswer(deps.db, userId, turn.conversationId, answer, deps.now?.() ?? new Date(), cards);
      if (!photo) return;
      const description = await described;
      const title = turn.created && !message && description.text ? titleOf('Foto: ' + description.text) : undefined;
      await updateQuestion(deps.db, userId, turn, withPhoto(message, description.text), title);
      return title;
    },
    failed: async () => {
      await refund(deps.db, userId, reservation);
      if (extra.reservation?.ok) await refund(deps.db, userId, extra.reservation);
      await undoTurn(deps.db, userId, turn);
      // La descripción ya se ha gastado aunque la respuesta haya fallado.
      const { neurons } = await described;
      if (neurons) await settle(deps.db, userId, { day: reservation.day, reserved: 0 }, neurons);
    },
    spent: async neurons => {
      await settle(deps.db, userId, reservation, neurons + (await described).neurons);
      if (extra.reservation?.ok) await settle(deps.db, userId, extra.reservation, 0);
    },
  });
}

/** Lo que va pasando mientras responde la IA (una o varias vueltas). */
type Step =
  | { type: 'text'; text: string }
  | { type: 'cut' }
  /** Neuronas de una vuelta. */
  | { type: 'neurons'; neurons: number }
  | { type: 'tool'; name: ToolName; remaining?: number }
  | { type: 'cards'; cards: ExerciseCard[] };

type Call = { id: string; name: string; arguments: string };

/** Una vuelta de la IA: pasa el texto según llega, junta las llamadas a herramientas y al final da las neuronas. */
async function* round(provider: AiProvider, model: AiModel, request: AiRequest, calls: Call[] = []): AsyncGenerator<Step> {
  let text = '';
  let usage: AiUsage | null = null;
  const spent = (): Step => ({
    type: 'neurons',
    neurons: estimateNeurons(model, usage ?? { promptTokens: promptTokens(request.messages), completionTokens: Math.ceil(text.length / 4) }),
  });
  try {
    for await (const event of provider.stream(request)) {
      if (event.type === 'text') {
        text += event.text;
        yield event;
      } else if (event.type === 'cut') yield event;
      else if (event.type === 'usage') usage = event.usage;
      else calls.push(event.call);
    }
  } catch (error) {
    yield spent();
    throw error;
  }
  yield spent();
}

/** La reserva de las preguntas que gastan las herramientas (se hace al usarlas por primera vez). */
type Extra = { reservation: Reservation | null };

const NO_ROOM = 'Hoy no le quedan preguntas para consultar herramientas. Díselo y ayúdale sin esos datos.';

/**
 * Profesor IA con herramientas: en cada vuelta la IA puede pedir herramientas; el servidor
 * las ejecuta (solo leen, y solo los datos del alumno que pregunta) y le pasa los
 * resultados. Como mucho AI_LIMITS.tools.maxRounds vueltas; en la siguiente tiene que
 * responder. Usarlas cuenta AI_LIMITS.tools.cost preguntas más, una vez por respuesta.
 */
async function* toolRounds(o: {
  deps: AiDeps;
  provider: AiProvider;
  model: AiModel;
  userId: string;
  now: Date;
  messages: AiMessage[];
  tools: boolean;
  limits: Limits;
  shown: Set<string>;
  extra: Extra;
}): AsyncGenerator<Step> {
  const messages = [...o.messages];
  const ctx: ToolContext = { db: o.deps.db, userId: o.userId, assets: o.deps.assets, shown: o.shown };
  let cards: ExerciseCard[] = [];
  for (let i = 0; ; i++) {
    const offer = o.tools && i < AI_LIMITS.tools.maxRounds;
    const calls: Call[] = [];
    let text = '';
    const request: AiRequest = {
      model: o.model.id,
      options: o.model.options,
      messages,
      maxTokens: AI_LIMITS.maxOutputTokens.chat,
      ...(offer ? { tools: TOOL_DEFS } : {}),
    };
    for await (const step of round(o.provider, o.model, request, calls)) {
      if (step.type === 'text') text += step.text;
      yield step;
    }
    if (!offer || !calls.length) return;

    const first = !o.extra.reservation;
    o.extra.reservation ??= await reserve(o.deps.db, o.userId, o.now, o.limits, AI_LIMITS.tools.cost);
    const allowed = o.extra.reservation.ok;
    const results: string[] = [];
    const images: string[] = [];
    let told = !first;
    for (const [n, call] of calls.entries()) {
      if (!allowed || n >= AI_LIMITS.tools.maxCalls) {
        results.push(JSON.stringify({ error: allowed ? 'Demasiadas herramientas a la vez: usa menos.' : NO_ROOM }));
        continue;
      }
      if (isToolName(call.name)) {
        const remaining = !told && o.extra.reservation.ok ? o.extra.reservation.remaining : undefined;
        told = true;
        yield { type: 'tool', name: call.name, ...(remaining !== undefined ? { remaining } : {}) };
      }
      const out = await runTool(call.name, call.arguments, ctx);
      results.push(out.content);
      for (const card of out.cards) {
        o.shown.add(card.id);
        if (cards.length < MAX_CARDS && !cards.some(c => c.id === card.id)) cards = [...cards, card];
      }
      images.push(...out.images);
    }
    if (cards.length) yield { type: 'cards', cards };

    messages.push({
      role: 'assistant',
      content: text,
      tool_calls: calls.map(call => ({ id: call.id, type: 'function' as const, function: { name: call.name, arguments: call.arguments } })),
    });
    calls.forEach((call, n) => messages.push({ role: 'tool', tool_call_id: call.id, content: results[n] }));
    // Las imágenes del enunciado (abrir_ejercicio) van en un mensaje aparte, si el modelo lee imágenes.
    if (images.length && o.model.id === AI_MODELS.vision.id) {
      const urls = (await Promise.all(images.slice(0, 2).map(path => imageDataUrl(o.deps.assets, path)))).filter((url): url is string => !!url);
      if (urls.length) {
        messages.push({
          role: 'user',
          content: [{ type: 'text', text: MARKERS.toolImages }, ...urls.map(url => ({ type: 'image_url' as const, image_url: { url } }))],
        });
      }
    }
  }
}

type Hooks = {
  /** La IA ha respondido (entera o en parte), con estas tarjetas. Devuelve el nuevo título de la conversación, si cambia. */
  done: (answer: string, cards: ExerciseCard[]) => Promise<string | void>;
  /** La IA no ha respondido nada. */
  failed: () => Promise<void>;
  /** Neuronas gastadas de verdad. */
  spent: (neurons: number) => Promise<void>;
};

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
 * Manda la respuesta al navegador según llega. La tarea sigue con waitUntil aunque el
 * alumno cierre el panel: así la respuesta se guarda y el gasto se apunta igual.
 */
function stream(deps: AiDeps, steps: AsyncIterable<Step>, start: StreamEvent, hooks: Hooks): Response {
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  let open = true;
  const send = (event: StreamEvent) => {
    if (!open) return;
    writer.write(encoder.encode(JSON.stringify(event) + '\n')).catch(() => {
      open = false;
    });
  };

  const work = (async () => {
    send(start);
    let answer = '';
    let cut = false;
    let broken = false;
    let neurons = 0;
    let cards: ExerciseCard[] = [];
    try {
      for await (const step of steps) {
        if (step.type === 'text') {
          answer += step.text;
          send(step);
        } else if (step.type === 'cut') cut = true;
        else if (step.type === 'neurons') neurons += step.neurons;
        else {
          if (step.type === 'cards') cards = step.cards;
          send(step);
        }
      }
    } catch (error) {
      console.error('La IA ha fallado', error);
      broken = true;
    }
    try {
      if (!answer.trim()) {
        await hooks.failed();
        send({ type: 'error', message: TEXT.failed });
      } else {
        if (broken || cut) {
          const note = `\n\n_${broken ? TEXT.broken : TEXT.tooLong}_`;
          answer += note;
          send({ type: 'text', text: note });
        }
        const [title] = await Promise.all([hooks.done(answer, cards), hooks.spent(neurons)]);
        send({ type: 'done', cut: broken || cut, ...(title ? { title } : {}) });
      }
    } catch (error) {
      console.error('No se pudo guardar la respuesta de la IA', error);
      send({ type: 'error', message: TEXT.server });
    }
    await writer.close().catch(() => {});
  })();
  deps.waitUntil(work);

  return new Response(readable, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
