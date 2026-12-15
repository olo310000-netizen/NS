/**
 * Racha: días seguidos (hora de Madrid) en que el alumno ha hecho al menos una de estas cosas:
 * una sesión de concentración completa, marcar un ejercicio como hecho o completar una tarea
 * de la Agenda. Cada día se apunta una vez en activity_days cuando pasa; la racha se calcula
 * en el servidor. Si hoy aún no cuenta, se sigue enseñando la de ayer (sin mensajes de culpa).
 */
import { madridDayTime } from './tz.ts';
import { shiftDay } from './agenda-move.ts';

export type Streak = { days: number; today: boolean };

/** Hasta dónde se mira atrás (una racha más larga se queda en este número). */
export const STREAK_LOOKBACK_DAYS = 400;

/** Día 'AAAA-MM-DD' en Madrid de un instante (ms). */
export function activityDay(ms: number): string {
  return madridDayTime(ms).day;
}

/** Días seguidos hasta hoy; si hoy aún no cuenta, hasta ayer. */
export function streakFrom(days: Iterable<string>, today: string): Streak {
  const set = new Set(days);
  const counted = set.has(today);
  let day = counted ? today : shiftDay(today, -1);
  let n = 0;
  while (set.has(day) && n < STREAK_LOOKBACK_DAYS) {
    n++;
    day = shiftDay(day, -1);
  }
  return { days: n, today: counted };
}

/** «🔥 5 días»; sin racha, vacío. */
export function streakText(days: number): string {
  return days > 0 ? `🔥 ${days} ${days === 1 ? 'día' : 'días'}` : '';
}

/** Apunta que ese día cuenta (si ya estaba, no hace nada). */
export function activityStatement(db: D1Database, userId: string, day: string, now: Date): D1PreparedStatement {
  return db.prepare('INSERT OR IGNORE INTO activity_days (user_id,day,first_at) VALUES (?,?,?)').bind(userId, day, now.toISOString());
}

/** Completar un bloque de la Agenda cuenta, salvo los personales y los de Google Calendar. */
export function entryDoneActivity(db: D1Database, userId: string, entryId: string, day: string, now: Date): D1PreparedStatement {
  return db
    .prepare(
      `INSERT OR IGNORE INTO activity_days (user_id,day,first_at)
       SELECT user_id,?,? FROM entries WHERE user_id=? AND id=? AND kind!='personal' AND source!='google'`,
    )
    .bind(day, now.toISOString(), userId, entryId);
}

export async function readStreak(db: D1Database, userId: string, now: Date): Promise<Streak> {
  return (await readStreaks(db, [userId], now)).get(userId) ?? { days: 0, today: false };
}

/** Rachas de varios alumnos de una vez (el cron, para el recordatorio de las 21:00). */
export async function readStreaks(db: D1Database, userIds: string[], now: Date): Promise<Map<string, Streak>> {
  const today = activityDay(now.getTime());
  const { results } = await db
    .prepare('SELECT user_id AS userId,day FROM activity_days WHERE user_id IN (SELECT value FROM json_each(?)) AND day>=? AND day<=?')
    .bind(JSON.stringify(userIds), shiftDay(today, -STREAK_LOOKBACK_DAYS), today)
    .all<{ userId: string; day: string }>();
  const days = new Map<string, string[]>();
  for (const row of results) days.set(row.userId, [...(days.get(row.userId) ?? []), row.day]);
  return new Map(userIds.map(id => [id, streakFrom(days.get(id) ?? [], today)]));
}
