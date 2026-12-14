/**
 * API de la IA: GET y POST /api/ai.
 *
 * GET                     → conversaciones de Pregunta y preguntas que quedan hoy.
 * GET ?conversation=<id>  → mensajes de una conversación.
 * POST, campo "action":
 *   exercise   «Explícame este ejercicio» (modo explain, hint o ask). El historial lo manda el navegador.
 *   chat       Pregunta. El historial se guarda en D1.
 *   delete     borra una conversación.  delete_all  borra todas.
 *
 * exercise y chat responden en streaming: una línea JSON por evento (StreamEvent).
 * Sin dependencias de React ni de cloudflare:workers: se prueba con node:test.
 */
import { z } from 'zod';
import { bachTrackLabels, selectedSubjects, type BachTrack } from '../bach-track.ts';
import { subjects } from '../subjects.ts';
import { ChatError, deleteAllConversations, deleteConversation, listConversations, readConversation, saveAnswer, startTurn, undoTurn, type Turn } from './chat-store.ts';
import { AI_LIMITS, AI_MODELS, type AiModel } from './config.ts';
import { loadExerciseContext, type AssetFetcher } from './exercise.ts';
import { fakeProvider } from './fake.ts';
import { estimateNeurons, readUsage, refund, reserve, settle } from './limits.ts';
import { chatMessages, exerciseMessages, type StudentProfile } from './prompts.ts';
import type { AiMessage, AiProvider, AiRequest, AiUsage } from './provider.ts';
import { LIMIT_MESSAGES, type StreamEvent } from './shared.ts';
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
};

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

const question = z.string().max(AI_LIMITS.messageChars, TEXT.long);
const turn = z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(8000) }).strict();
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
    .object({ action: z.literal('chat'), conversationId: z.string().uuid().optional(), message: question })
    .strict(),
  z.object({ action: z.literal('delete'), id: z.string().min(1).max(100) }).strict(),
  z.object({ action: z.literal('delete_all') }).strict(),
]);
const USER_MESSAGES = new Set(Object.values(TEXT));

/** Lee el cuerpo sin pasar de 30 KB, diga lo que diga Content-Length. null si es más grande. */
async function readBody(req: Request): Promise<string | null> {
  if (Number(req.headers.get('content-length') || 0) > MAX_BODY) return null;
  if (!req.body) return '';
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function handleAi(req: Request, userId: string, deps: AiDeps): Promise<Response> {
  const now = deps.now?.() ?? new Date();
  try {
    if (req.method === 'GET') {
      const id = new URL(req.url).searchParams.get('conversation');
      if (id) {
        const conversation = await readConversation(deps.db, userId, id.slice(0, 100));
        return conversation ? reply({ conversation }) : reply({ error: TEXT.noConversation }, 404);
      }
      const [conversations, usage] = await Promise.all([listConversations(deps.db, userId), readUsage(deps.db, userId, now)]);
      return reply({ conversations, ...usage });
    }
    if (req.method !== 'POST') return new Response(null, { status: 405 });
    if (req.headers.get('origin') !== new URL(req.url).origin) return reply({ error: 'Origen no autorizado' }, 403);
    const raw = await readBody(req);
    if (raw === null) return reply({ error: 'Solicitud demasiado grande' }, 413);
    let body: z.infer<typeof bodySchema>;
    try {
      body = bodySchema.parse(JSON.parse(raw));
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
    if (!deps.provider) return reply({ error: TEXT.noProvider }, 503);
    if (body.action === 'exercise') return await exercise(body, userId, deps, deps.provider, now);
    return await chat(body, userId, deps, deps.provider, now);
  } catch (error) {
    if (error instanceof ChatError) return reply({ error: error.message }, 400);
    console.error('Error en /api/ai', error);
    return reply({ error: TEXT.server }, 500);
  }
}

type ExerciseBody = Extract<z.infer<typeof bodySchema>, { action: 'exercise' }>;
type ChatBody = Extract<z.infer<typeof bodySchema>, { action: 'chat' }>;

async function exercise(body: ExerciseBody, userId: string, deps: AiDeps, provider: AiProvider, now: Date): Promise<Response> {
  if (body.mode === 'ask' && !body.question?.trim()) return reply({ error: TEXT.empty }, 400);
  // Primero el ejercicio: si no existe, no se gasta ninguna pregunta.
  const context = await loadExerciseContext(deps.assets, body.subject, body.exerciseId);
  if (!context) return reply({ error: TEXT.noExercise }, 404);
  const reservation = await reserve(deps.db, userId, now);
  if (!reservation.ok) return reply({ error: LIMIT_MESSAGES[reservation.reason], limit: true }, 429);
  const model = AI_MODELS.vision;
  const request: AiRequest = {
    model: model.id,
    options: model.options,
    messages: exerciseMessages(context, body.history, body.mode, body.question),
    maxTokens: AI_LIMITS.maxOutputTokens[body.mode],
  };
  return stream(deps, provider, model, request, { type: 'start', remaining: reservation.remaining }, {
    done: async () => {},
    failed: () => refund(deps.db, userId, reservation),
    spent: neurons => settle(deps.db, userId, reservation, neurons),
  });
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

async function chat(body: ChatBody, userId: string, deps: AiDeps, provider: AiProvider, now: Date): Promise<Response> {
  const message = body.message.trim();
  if (!message) return reply({ error: TEXT.empty }, 400);
  const reservation = await reserve(deps.db, userId, now);
  if (!reservation.ok) return reply({ error: LIMIT_MESSAGES[reservation.reason], limit: true }, 429);
  let turn: Turn;
  let profile: StudentProfile;
  try {
    [turn, profile] = await Promise.all([startTurn(deps.db, userId, body.conversationId, message, now), profileOf(deps.db, userId)]);
  } catch (error) {
    await refund(deps.db, userId, reservation);
    throw error;
  }
  const model = AI_MODELS.text;
  const request: AiRequest = {
    model: model.id,
    options: model.options,
    messages: chatMessages(profile, turn.history, message),
    maxTokens: AI_LIMITS.maxOutputTokens.chat,
  };
  const start: StreamEvent = { type: 'start', remaining: reservation.remaining, conversationId: turn.conversationId, title: turn.title };
  return stream(deps, provider, model, request, start, {
    done: answer => saveAnswer(deps.db, userId, turn.conversationId, answer, deps.now?.() ?? new Date()),
    failed: async () => {
      await refund(deps.db, userId, reservation);
      await undoTurn(deps.db, userId, turn);
    },
    spent: neurons => settle(deps.db, userId, reservation, neurons),
  });
}

type Hooks = {
  /** La IA ha respondido (entera o en parte). */
  done: (answer: string) => Promise<void>;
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
function stream(deps: AiDeps, provider: AiProvider, model: AiModel, request: AiRequest, start: StreamEvent, hooks: Hooks): Response {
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
    let usage: AiUsage | null = null;
    try {
      for await (const event of provider.stream(request)) {
        if (event.type === 'text') {
          answer += event.text;
          send(event);
        } else if (event.type === 'cut') cut = true;
        else usage = event.usage;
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
        usage ??= { promptTokens: promptTokens(request.messages), completionTokens: Math.ceil(answer.length / 4) };
        await Promise.all([hooks.done(answer), hooks.spent(estimateNeurons(model, usage))]);
        send({ type: 'done', cut: broken || cut });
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
