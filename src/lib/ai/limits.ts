/**
 * Límites diarios de la IA, guardados en D1 (tabla ai_usage):
 * - mensajes por alumno y día;
 * - neuronas de toda la app al día (fila con user_id '*'), para no pasar del plan gratuito.
 * Cada respuesta aparta unas neuronas al empezar (reserve) y al terminar las cambia por
 * las de verdad (settle). Si la IA falla sin responder, se devuelve todo (refund).
 */
import { AI_LIMITS, type AiModel } from './config.ts';
import type { AiUsage } from './provider.ts';

const GLOBAL = '*';

type Limits = Pick<typeof AI_LIMITS, 'studentDailyMessages' | 'globalDailyNeurons' | 'reserveNeurons'>;

/** Día en UTC: el contador de neuronas de Workers AI se reinicia a las 00:00 UTC. */
export const utcDay = (now: Date) => now.toISOString().slice(0, 10);

/**
 * reason: 'student' si ya no le quedan preguntas hoy, 'photo' si le quedan pero menos de las
 * que cuesta (una foto cuenta como varias) y 'global' si se ha llegado al tope de la app.
 */
export type Reservation =
  | { ok: true; remaining: number; day: string; reserved: number; count: number }
  | { ok: false; reason: 'student' | 'photo' | 'global' };

const ADD = `INSERT INTO ai_usage (user_id, day, messages, neurons) VALUES (?, ?, ?, ?)
ON CONFLICT(user_id, day) DO UPDATE SET messages = messages + excluded.messages, neurons = neurons + excluded.neurons`;

/** Aparta `count` preguntas del alumno (una foto cuenta como varias) y sus neuronas. */
export async function reserve(db: D1Database, userId: string, now = new Date(), limits: Limits = AI_LIMITS, count = 1): Promise<Reservation> {
  const day = utcDay(now);
  const reserved = limits.reserveNeurons * count;
  // Comprobar y sumar en la misma sentencia: dos peticiones a la vez no se saltan el límite.
  const student = await db
    .prepare(ADD + ' WHERE messages + excluded.messages <= ? RETURNING messages')
    .bind(userId, day, count, reserved, limits.studentDailyMessages)
    .first<{ messages: number }>();
  if (!student) {
    const used = (await db.prepare('SELECT messages FROM ai_usage WHERE user_id = ? AND day = ?').bind(userId, day).first<number>('messages')) ?? 0;
    return { ok: false, reason: used < limits.studentDailyMessages ? 'photo' : 'student' };
  }
  const global = await db.prepare(ADD + ' WHERE neurons < ? RETURNING neurons').bind(GLOBAL, day, count, reserved, limits.globalDailyNeurons).first();
  if (!global) {
    await db
      .prepare('UPDATE ai_usage SET messages = MAX(0, messages - ?), neurons = MAX(0, neurons - ?) WHERE user_id = ? AND day = ?')
      .bind(count, reserved, userId, day)
      .run();
    return { ok: false, reason: 'global' };
  }
  return { ok: true, remaining: Math.max(0, limits.studentDailyMessages - student.messages), day, reserved, count };
}

type Done = { day: string; reserved: number; count: number };

/** Cambia la reserva por las neuronas gastadas de verdad. */
export async function settle(db: D1Database, userId: string, reservation: Pick<Done, 'day' | 'reserved'>, neurons: number): Promise<void> {
  await db
    .prepare('UPDATE ai_usage SET neurons = MAX(0, neurons + ?) WHERE day = ? AND user_id IN (?, ?)')
    .bind(neurons - reservation.reserved, reservation.day, userId, GLOBAL)
    .run();
}

/** Devuelve las preguntas y la reserva (la IA falló sin responder nada). */
export async function refund(db: D1Database, userId: string, reservation: Done): Promise<void> {
  await db
    .prepare('UPDATE ai_usage SET messages = MAX(0, messages - ?), neurons = MAX(0, neurons - ?) WHERE day = ? AND user_id IN (?, ?)')
    .bind(reservation.count, reservation.reserved, reservation.day, userId, GLOBAL)
    .run();
}

export async function readUsage(db: D1Database, userId: string, now = new Date(), limits: Limits = AI_LIMITS) {
  const used = (await db.prepare('SELECT messages FROM ai_usage WHERE user_id = ? AND day = ?').bind(userId, utcDay(now)).first<number>('messages')) ?? 0;
  return { remaining: Math.max(0, limits.studentDailyMessages - used), limit: limits.studentDailyMessages };
}

/** Las neuronas que trae la respuesta o, si no las trae, las que salen del precio del modelo. */
export function estimateNeurons(model: AiModel, usage: AiUsage): number {
  if (typeof usage.neurons === 'number') return usage.neurons;
  return (usage.promptTokens * model.neuronsPerMillion.input + usage.completionTokens * model.neuronsPerMillion.output) / 1_000_000;
}
