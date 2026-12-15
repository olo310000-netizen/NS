/**
 * Límites diarios de la IA, guardados en D1 (tabla ai_usage):
 * - preguntas por alumno y día;
 * - fotos por alumno y día: un cupo aparte (un mensaje con foto no gasta preguntas);
 * - neuronas de toda la app al día (fila con user_id '*'), para no pasar del plan gratuito.
 * Cada respuesta aparta unas neuronas al empezar (reserve) y al terminar las cambia por
 * las de verdad (settle). Si la IA falla sin responder, se devuelve todo (refund).
 *
 * Los números de partida son los de config.ts; desde /admin se cambian sin tocar código
 * (readLimits y saveLimits, tabla app_settings, clave ai_limits).
 */
import * as z from '../zod-es.ts';
import { AI_LIMITS, type AiModel } from './config.ts';
import type { AiUsage } from './provider.ts';

const GLOBAL = '*';

export type Limits = { studentDailyMessages: number; photoDailyLimit: number; globalDailyNeurons: number; reserveNeurons: number };

export const DEFAULT_LIMITS: Limits = {
  studentDailyMessages: AI_LIMITS.studentDailyMessages,
  photoDailyLimit: AI_LIMITS.photo.dailyLimit,
  globalDailyNeurons: AI_LIMITS.globalDailyNeurons,
  reserveNeurons: AI_LIMITS.reserveNeurons,
};

/** Lo que se puede cambiar desde /admin, con topes razonables. */
export const editableLimits = z
  .object({
    studentDailyMessages: z.number().int().min(0).max(1000),
    photoDailyLimit: z.number().int().min(0).max(200),
    globalDailyNeurons: z.number().int().min(0).max(1_000_000),
  })
  .partial()
  .strict();
export type EditableLimits = z.infer<typeof editableLimits>;

const LIMITS_KEY = 'ai_limits';

/** Los límites de hoy: los de config.ts con lo cambiado desde /admin encima. Si lo guardado no vale, los de config.ts. */
export async function readLimits(db: D1Database): Promise<Limits> {
  const value = await db.prepare('SELECT value FROM app_settings WHERE key = ?').bind(LIMITS_KEY).first<string>('value');
  if (!value) return { ...DEFAULT_LIMITS };
  try {
    return { ...DEFAULT_LIMITS, ...editableLimits.parse(JSON.parse(value)) };
  } catch {
    return { ...DEFAULT_LIMITS };
  }
}

/** Guarda los cambios (solo los campos que trae) y devuelve los límites que quedan. */
export async function saveLimits(db: D1Database, patch: EditableLimits, now = new Date()): Promise<Limits> {
  const changes = editableLimits.parse(patch);
  const current = await readLimits(db);
  const next = { ...current, ...changes };
  const stored = { studentDailyMessages: next.studentDailyMessages, photoDailyLimit: next.photoDailyLimit, globalDailyNeurons: next.globalDailyNeurons };
  await db
    .prepare('INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
    .bind(LIMITS_KEY, JSON.stringify(stored), now.toISOString())
    .run();
  return next;
}

/** Día en UTC: el contador de neuronas de Workers AI se reinicia a las 00:00 UTC. */
export const utcDay = (now: Date) => now.toISOString().slice(0, 10);

/**
 * reason: 'student' si ya no le quedan preguntas hoy, 'photo' si ya no le quedan fotos y
 * 'global' si se ha llegado al tope de la app.
 */
export type Reservation =
  | { ok: true; remaining: number; photosRemaining: number; day: string; reserved: number; count: number; photos: number }
  | { ok: false; reason: 'student' | 'photo' | 'global' };

const ADD = `INSERT INTO ai_usage (user_id, day, messages, neurons, photos) VALUES (?, ?, ?, ?, ?)
ON CONFLICT(user_id, day) DO UPDATE SET messages = messages + excluded.messages, neurons = neurons + excluded.neurons, photos = photos + excluded.photos`;

/** Aparta `count` preguntas y `photos` fotos del alumno, y sus neuronas. */
export async function reserve(db: D1Database, userId: string, now = new Date(), limits: Limits = DEFAULT_LIMITS, count = 1, photos = 0): Promise<Reservation> {
  const day = utcDay(now);
  const reserved = limits.reserveNeurons * Math.max(1, count + photos);
  // El primer INSERT del día no pasa por el WHERE: se comprueba antes.
  if (photos > limits.photoDailyLimit) return { ok: false, reason: 'photo' };
  if (count > limits.studentDailyMessages) return { ok: false, reason: 'student' };
  // Comprobar y sumar en la misma sentencia: dos peticiones a la vez no se saltan el límite.
  const student = await db
    .prepare(ADD + ' WHERE messages + excluded.messages <= ? AND photos + excluded.photos <= ? RETURNING messages, photos')
    .bind(userId, day, count, reserved, photos, limits.studentDailyMessages, limits.photoDailyLimit)
    .first<{ messages: number; photos: number }>();
  if (!student) {
    const used = await db.prepare('SELECT photos FROM ai_usage WHERE user_id = ? AND day = ?').bind(userId, day).first<number>('photos');
    return { ok: false, reason: photos && (used ?? 0) + photos > limits.photoDailyLimit ? 'photo' : 'student' };
  }
  const global = await db.prepare(ADD + ' WHERE neurons < ? RETURNING neurons').bind(GLOBAL, day, count, reserved, photos, limits.globalDailyNeurons).first();
  if (!global) {
    await db
      .prepare('UPDATE ai_usage SET messages = MAX(0, messages - ?), neurons = MAX(0, neurons - ?), photos = MAX(0, photos - ?) WHERE user_id = ? AND day = ?')
      .bind(count, reserved, photos, userId, day)
      .run();
    return { ok: false, reason: 'global' };
  }
  return {
    ok: true,
    remaining: Math.max(0, limits.studentDailyMessages - student.messages),
    photosRemaining: Math.max(0, limits.photoDailyLimit - student.photos),
    day,
    reserved,
    count,
    photos,
  };
}

type Done = { day: string; reserved: number; count: number; photos: number };

/** Cambia la reserva por las neuronas gastadas de verdad. */
export async function settle(db: D1Database, userId: string, reservation: Pick<Done, 'day' | 'reserved'>, neurons: number): Promise<void> {
  await db
    .prepare('UPDATE ai_usage SET neurons = MAX(0, neurons + ?) WHERE day = ? AND user_id IN (?, ?)')
    .bind(neurons - reservation.reserved, reservation.day, userId, GLOBAL)
    .run();
}

/** Devuelve las preguntas, las fotos y la reserva (la IA falló sin responder nada). */
export async function refund(db: D1Database, userId: string, reservation: Done): Promise<void> {
  await db
    .prepare(
      'UPDATE ai_usage SET messages = MAX(0, messages - ?), neurons = MAX(0, neurons - ?), photos = MAX(0, photos - ?) WHERE day = ? AND user_id IN (?, ?)',
    )
    .bind(reservation.count, reservation.reserved, reservation.photos, reservation.day, userId, GLOBAL)
    .run();
}

export type Usage = { remaining: number; limit: number; photos: { remaining: number; limit: number } };

export async function readUsage(db: D1Database, userId: string, now = new Date(), limits: Limits = DEFAULT_LIMITS): Promise<Usage> {
  const used = await db
    .prepare('SELECT messages, photos FROM ai_usage WHERE user_id = ? AND day = ?')
    .bind(userId, utcDay(now))
    .first<{ messages: number; photos: number }>();
  return {
    remaining: Math.max(0, limits.studentDailyMessages - (used?.messages ?? 0)),
    limit: limits.studentDailyMessages,
    photos: { remaining: Math.max(0, limits.photoDailyLimit - (used?.photos ?? 0)), limit: limits.photoDailyLimit },
  };
}

/** Las neuronas que trae la respuesta o, si no las trae, las que salen del precio del modelo. */
export function estimateNeurons(model: AiModel, usage: AiUsage): number {
  if (typeof usage.neurons === 'number') return usage.neurons;
  return (usage.promptTokens * model.neuronsPerMillion.input + usage.completionTokens * model.neuronsPerMillion.output) / 1_000_000;
}
