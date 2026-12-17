/**
 * Ajustes → Mis datos: descargar todo lo de un alumno (JSON) y borrarlo de todas las tablas.
 * Si se añade una tabla con datos de alumnos, va en USER_TABLES (un test lo comprueba con
 * schema.sql) y, si tiene algo que enseñar, en exportUserData.
 */

/** Tablas con datos de alumnos y la columna que dice de quién son. */
export const USER_TABLES = [
  ['entries', 'user_id'],
  ['progress', 'user_id'],
  ['settings', 'user_id'],
  ['grade_items', 'user_id'],
  ['subject_grading', 'user_id'],
  ['ai_usage', 'user_id'],
  ['ai_conversations', 'user_id'],
  ['ai_messages', 'user_id'],
  ['calendar_feeds', 'user_id'],
  ['calendar_imports', 'user_id'],
  ['push_subscriptions', 'user_id'],
  ['push_sent', 'user_id'],
  ['focus_sessions', 'user_id'],
  ['activity_days', 'user_id'],
  ['study_plans', 'user_id'],
  ['simulacros', 'user_id'],
  ['auth_tokens', 'user_id'],
  ['sessions', 'account'],
  // La cuenta va la última: «Borrar mis datos» también borra la cuenta.
  ['users', 'id'],
] as const;

/** La palabra que hay que escribir para borrar. */
export const DELETE_WORD = 'BORRAR';

type Row = Record<string, unknown>;

/** Un texto JSON guardado en una columna, ya leído (vacío → null; si no es JSON, el texto). */
function parsed(value: unknown): unknown {
  if (typeof value !== 'string' || value === '') return value === '' ? null : value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function withoutUser(row: Row): Row {
  const { user_id: _user, ...rest } = row;
  return rest;
}

export async function exportUserData(db: D1Database, userId: string, now: Date): Promise<Record<string, unknown>> {
  const rows = async (sql: string) => (await db.prepare(sql).bind(userId).all<Row>()).results.map(withoutUser);
  const [account, agenda, notas, grading, settings, progreso, conversations, messages, usage, feed, google, devices, sent, focus, activity, plans, simulacros] =
    await Promise.all([
      // Sin la contraseña (aunque esté cifrada) ni el id de Google.
      rows('SELECT email,name,method,email_verified,created_at,last_seen FROM users WHERE id=?'),
      rows('SELECT * FROM entries WHERE user_id=? ORDER BY date,start'),
      rows('SELECT * FROM grade_items WHERE user_id=? ORDER BY subject,date'),
      rows('SELECT * FROM subject_grading WHERE user_id=? ORDER BY subject'),
      rows('SELECT key,value FROM settings WHERE user_id=? ORDER BY key'),
      rows('SELECT * FROM progress WHERE user_id=? ORDER BY id'),
      rows('SELECT * FROM ai_conversations WHERE user_id=? ORDER BY created_at'),
      rows('SELECT * FROM ai_messages WHERE user_id=? ORDER BY conversation_id,seq'),
      rows('SELECT * FROM ai_usage WHERE user_id=? ORDER BY day'),
      rows('SELECT created_at FROM calendar_feeds WHERE user_id=?'),
      rows('SELECT status,error,events,held,synced_at,created_at FROM calendar_imports WHERE user_id=?'),
      rows('SELECT endpoint,created_at FROM push_subscriptions WHERE user_id=? ORDER BY created_at'),
      rows('SELECT kind,ref,sent_at FROM push_sent WHERE user_id=? ORDER BY sent_at'),
      rows('SELECT id,subject,minutes,started_at,ended_at,day FROM focus_sessions WHERE user_id=? ORDER BY started_at'),
      rows('SELECT day FROM activity_days WHERE user_id=? ORDER BY day'),
      rows('SELECT * FROM study_plans WHERE user_id=? ORDER BY created_at'),
      rows('SELECT * FROM simulacros WHERE user_id=? ORDER BY created_at'),
    ]);
  const chats = conversations.map(conversation => ({
    ...conversation,
    exercise: parsed(conversation.exercise),
    mensajes: messages
      .filter(message => message.conversation_id === conversation.id)
      .map(({ conversation_id: _conversation, cards, ...message }) => ({ ...message, cards: parsed(cards) })),
  }));
  const g = google[0];
  const a = account[0];
  return {
    app: 'Norte Student',
    exportado: now.toISOString(),
    cuenta: a
      ? { correo: a.email, nombre: a.name, acceso: a.method, correo_verificado: !!a.email_verified, alta: a.created_at, ultimo_acceso: a.last_seen }
      : null,
    agenda,
    notas,
    configuracion_de_notas: grading.map(row => ({ ...row, config: parsed(row.config) })),
    ajustes: Object.fromEntries(settings.map(row => [row.key, parsed(row.value)])),
    progreso,
    // Modo concentración: cada bloque de estudio completado.
    concentracion: focus,
    // Racha: días que han contado (una sesión de concentración, un ejercicio hecho o una tarea completada).
    dias_de_racha: activity.map(row => row.day),
    chats,
    // Plan de estudio (las sesiones están en la agenda) y simulacros con sus respuestas y la corrección.
    planes_de_estudio: plans.map(row => ({ ...row, topics: parsed(row.topics), rest_days: parsed(row.rest_days) })),
    simulacros: simulacros.map(row => ({ ...row, topics: parsed(row.topics), exercises: parsed(row.exercises), results: parsed(row.results) })),
    uso_de_la_ia: usage,
    // Sin el enlace iCal ni la dirección de Google: son secretos (se ven en Ajustes → Calendario).
    calendario: {
      enlace_ical_creado: feed[0]?.created_at ?? null,
      google: g ? { estado: g.status, error: g.error, eventos: g.events, sincronizado: g.synced_at, conectado_desde: g.created_at } : null,
    },
    notificaciones: {
      dispositivos: devices.map(row => ({ servicio: new URL(String(row.endpoint)).hostname, activadas: row.created_at })),
      enviadas: sent,
    },
  };
}

/** Borra todo lo del alumno de todas las tablas (también sus sesiones) en una sola transacción. */
export async function deleteUserData(db: D1Database, userId: string): Promise<{ deleted: number }> {
  // '*' es la fila del total de la app en ai_usage: nunca es un alumno.
  if (!userId || userId === '*') throw new Error('Alumno no válido.');
  const results = await db.batch(USER_TABLES.map(([table, column]) => db.prepare(`DELETE FROM ${table} WHERE ${column}=?`).bind(userId)));
  return { deleted: results.reduce((sum, result) => sum + (result.meta.changes ?? 0), 0) };
}
