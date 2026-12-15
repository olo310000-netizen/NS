/**
 * Modo concentración en D1: sesiones completadas (tabla focus_sessions) y ajustes (settings,
 * clave focus). Lo puro (temporizador, esquemas) está en focus.ts.
 */
import { UserError } from './http.ts';
import { madridDayTime } from './tz.ts';
import { activityStatement } from './streak.ts';
import { focusSessionSchema, focusSettingsSchema, weekStart, type FocusSettings, type FocusWeek } from './focus.ts';

export const FOCUS_LIMITS = {
  /** El reloj del navegador puede ir algo adelantado. */
  futureMs: 10 * 60_000,
  /** Una sesión que no se pudo mandar (sin conexión) se acepta hasta 30 días después. */
  maxAgeMs: 30 * 86_400_000,
  maxDurationMs: 86_400_000,
  /** Margen para el redondeo de los tiempos del navegador. */
  toleranceMs: 60_000,
};

const WRONG = 'Esa sesión de concentración no cuadra con la hora. Comprueba la fecha y la hora de tu dispositivo.';

/** Guarda una sesión completada (y que ese día cuenta para la racha); si ya estaba (reintento), no la repite. */
export async function saveFocusSession(db: D1Database, userId: string, input: unknown, now: Date): Promise<{ saved: boolean; day: string }> {
  const s = focusSessionSchema.parse(input);
  const start = Date.parse(s.startedAt);
  const end = Date.parse(s.endedAt);
  const length = end - start;
  if (length < s.minutes * 60_000 - FOCUS_LIMITS.toleranceMs || length > FOCUS_LIMITS.maxDurationMs) throw new UserError(WRONG);
  if (end > now.getTime() + FOCUS_LIMITS.futureMs || end < now.getTime() - FOCUS_LIMITS.maxAgeMs) throw new UserError(WRONG);
  const { day } = madridDayTime(Math.min(end, now.getTime()));
  const [r] = await db.batch([
    db
      .prepare('INSERT OR IGNORE INTO focus_sessions (user_id,id,subject,minutes,started_at,ended_at,day,created_at) VALUES (?,?,?,?,?,?,?,?)')
      .bind(userId, s.id, s.subject, s.minutes, new Date(start).toISOString(), new Date(end).toISOString(), day, now.toISOString()),
    activityStatement(db, userId, day, now),
  ]);
  return { saved: (r.meta.changes ?? 0) > 0, day };
}

/** Minutos de estudio de esta semana (de lunes a hoy, hora de Madrid) por asignatura. */
export async function focusWeek(db: D1Database, userId: string, now: Date): Promise<FocusWeek> {
  const monday = weekStart(madridDayTime(now.getTime()).day);
  const { results } = await db
    .prepare('SELECT subject,SUM(minutes) AS minutes FROM focus_sessions WHERE user_id=? AND day>=? GROUP BY subject ORDER BY minutes DESC,subject')
    .bind(userId, monday)
    .all<{ subject: string; minutes: number }>();
  return results.map(row => ({ subject: row.subject, minutes: Number(row.minutes) }));
}

export async function saveFocusSettings(db: D1Database, userId: string, input: unknown): Promise<FocusSettings> {
  const settings = focusSettingsSchema.parse(input);
  await db
    .prepare("INSERT INTO settings (user_id,key,value) VALUES (?,'focus',?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value")
    .bind(userId, JSON.stringify(settings))
    .run();
  return settings;
}
