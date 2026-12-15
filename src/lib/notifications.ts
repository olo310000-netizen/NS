/**
 * Notificaciones de la Agenda (Web Push, ver web-push.ts):
 * - Examen mañana (por defecto a las 19:00), tareas de hoy (por la mañana, a la hora que
 *   elija el alumno), resumen del domingo a las 19:00 y, si lo activa, recordatorio de la
 *   racha a las 21:00 (solo si ese día aún no cuenta). Siempre en hora de Madrid.
 * - Lo que elige el alumno va en settings (clave notifications) y vale para todos sus
 *   dispositivos; cada dispositivo es una fila de push_subscriptions.
 * - El cron (cada 30 minutos) manda lo que toca y apunta en push_sent lo ya mirado para no
 *   repetir. Si un aviso no tiene nada que contar, no se manda.
 */
import * as z from './zod-es.ts';
import { UserError } from './http.ts';
import { madridDayTime } from './tz.ts';
import { shiftDay } from './agenda-move.ts';
import { readStreaks, streakText, type Streak } from './streak.ts';
import {
  b64urlDecode,
  checkPushEndpoint,
  sendPush,
  vapidAuthorization,
  type PushFetcher,
  type PushMessage,
  type PushSubscriptionData,
  type VapidConfig,
} from './web-push.ts';

export const PUSH_LIMITS = {
  /** Un aviso se manda desde su hora hasta 3 horas después (por si el cron se retrasa). */
  windowMinutes: 180,
  /** Envíos por pasada del cron (el plan gratuito permite 50 subpeticiones por invocación). */
  maxSends: 30,
  maxDevices: 10,
  keepSentDays: 14,
  ttlSeconds: 12 * 3600,
  testTtlSeconds: 600,
};

const pad = (n: number) => String(n).padStart(2, '0');
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
function halfHours(from: number, to: number): [string, ...string[]] {
  const list: string[] = [];
  for (let m = from * 60; m <= to * 60; m += 30) list.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
  return list as [string, ...string[]];
}
export const EXAM_TIMES = halfHours(16, 22);
export const TASK_TIMES = halfHours(6, 11);
export const WEEKLY_TIME = '19:00';
export const STREAK_TIME = '21:00';

export const notificationSettingsSchema = z.object({
  examTomorrow: z.boolean(),
  examTime: z.enum(EXAM_TIMES),
  tasksToday: z.boolean(),
  tasksTime: z.enum(TASK_TIMES),
  weekly: z.boolean(),
  /** «Recordarme mantener la racha» (las versiones de antes no lo mandan: apagado). */
  streak: z.boolean().default(false),
});
export type NotificationSettings = z.infer<typeof notificationSettingsSchema>;
export const NOTIFICATION_DEFAULTS: NotificationSettings = {
  examTomorrow: true,
  examTime: '19:00',
  tasksToday: true,
  tasksTime: '08:00',
  weekly: true,
  streak: false,
};

/** missing: secretos VAPID que faltan (solo los nombres), para decir en Ajustes por qué no están activadas. */
export type PushStatus = { enabled: boolean; publicKey: string; devices: number; settings: NotificationSettings; missing: string[] };

/** Secretos que hacen falta para las notificaciones. */
export const VAPID_SECRETS = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'];
export type DueKind = 'exam' | 'tasks' | 'weekly' | 'streak';
export type Due = { kind: DueKind; ref: string };
export type AgendaRow = { title: string; date: string; endDate: string; start: string; kind: string; status: string };

const MESSAGES = {
  disabled: 'Las notificaciones aún no están activadas.',
  invalid: 'Tu navegador no ha dado una suscripción válida. Vuelve a intentarlo.',
  rejected: 'Tu navegador no ha aceptado las notificaciones. Vuelve a intentarlo.',
};

/** Lo guardado, campo a campo: lo que falte o no valga, por defecto. */
export function parseNotificationSettings(raw: string | null | undefined): NotificationSettings {
  let value: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(raw ?? '');
    if (parsed && typeof parsed === 'object') value = parsed;
  } catch {
    // Sin ajustes guardados.
  }
  const settings = { ...NOTIFICATION_DEFAULTS } as Record<string, unknown>;
  for (const [key, field] of Object.entries(notificationSettingsSchema.shape)) {
    const result = field.safeParse(value[key]);
    if (result.success) settings[key] = result.data;
  }
  return settings as NotificationSettings;
}

const weekday = (day: string) => new Date(day + 'T12:00:00Z').getUTCDay();

/** Avisos que tocan ahora según lo elegido (hora de Madrid). */
export function dueNotifications(settings: NotificationSettings, now: Date): Due[] {
  const { day, time } = madridDayTime(now.getTime());
  const minutes = toMinutes(time);
  const inWindow = (at: string) => minutes >= toMinutes(at) && minutes - toMinutes(at) < PUSH_LIMITS.windowMinutes;
  const due: Due[] = [];
  if (settings.tasksToday && inWindow(settings.tasksTime)) due.push({ kind: 'tasks', ref: day });
  if (settings.examTomorrow && inWindow(settings.examTime)) due.push({ kind: 'exam', ref: shiftDay(day, 1) });
  if (settings.weekly && weekday(day) === 0 && inWindow(WEEKLY_TIME)) due.push({ kind: 'weekly', ref: day });
  if (settings.streak && inWindow(STREAK_TIME)) due.push({ kind: 'streak', ref: day });
  return due;
}

const lastDay = (row: AgendaRow) => (row.endDate > row.date ? row.endDate : row.date);
const overlaps = (row: AgendaRow, from: string, to: string) => row.date <= to && lastDay(row) >= from;
const byStart = (a: AgendaRow, b: AgendaRow) => (a.start || '99').localeCompare(b.start || '99');
const clock = (time: string) => time.replace(/^0(\d)/, '$1');
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "a, b y c"; con más de tres, "a, b, c y 2 más". */
function list(items: string[]): string {
  if (items.length > 3) return `${items.slice(0, 3).join(', ')} y ${items.length - 3} más`;
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}` : (items[0] ?? '');
}

/** Texto de un aviso con lo de la agenda (o la racha); null si no hay nada que contar. */
export function buildMessage(due: Due, rows: AgendaRow[], streak?: Streak): PushMessage | null {
  if (due.kind === 'streak') {
    // Solo si hoy aún no cuenta; sin culpa, aunque no haya racha.
    if (!streak || streak.today) return null;
    const body = `Un ejercicio, una tarea o una sesión de concentración y hoy ${streak.days ? 'también cuenta' : 'empieza tu racha'}.`;
    return { title: streak.days ? `Tu racha: ${streakText(streak.days)}` : '¿Un rato de estudio?', body, tag: `racha-${due.ref}`, url: '/' };
  }
  if (due.kind === 'exam') {
    const exams = rows.filter(row => row.kind === 'exam' && row.date === due.ref).sort(byStart);
    if (!exams.length) return null;
    return {
      title: exams.length === 1 ? 'Mañana tienes examen' : `Mañana tienes ${exams.length} exámenes`,
      body: list(exams.map(row => row.title + (row.start ? ` a las ${clock(row.start)}` : ''))),
      tag: `examen-${due.ref}`,
      url: '/',
    };
  }
  if (due.kind === 'tasks') {
    const tasks = rows.filter(row => row.kind === 'task' && row.status !== 'done' && overlaps(row, due.ref, due.ref)).sort(byStart);
    if (!tasks.length) return null;
    return { title: `Hoy tienes ${count(tasks.length, 'tarea', 'tareas')}`, body: list(tasks.map(row => row.title)), tag: `tareas-${due.ref}`, url: '/' };
  }
  // Resumen del domingo: de lunes a domingo de la semana que empieza.
  const from = shiftDay(due.ref, 1);
  const to = shiftDay(due.ref, 7);
  const exams = rows.filter(row => row.kind === 'exam' && overlaps(row, from, to)).length;
  const tasks = rows.filter(row => row.kind === 'task' && row.status !== 'done' && overlaps(row, from, to)).length;
  if (!exams && !tasks) return null;
  const parts = [exams ? count(exams, 'examen', 'exámenes') : '', tasks ? count(tasks, 'tarea', 'tareas') : ''].filter(Boolean);
  return { title: 'Tu semana', body: `Esta semana tienes ${parts.join(' y ')}.`, tag: `semana-${due.ref}`, url: '/' };
}

const subscriptionSchema = z.object({
  endpoint: z.string().max(1000),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});

function parseSubscription(input: unknown): PushSubscriptionData {
  const result = subscriptionSchema.safeParse(input);
  if (!result.success || !checkPushEndpoint(result.data.endpoint)) throw new UserError(MESSAGES.invalid);
  const { endpoint, keys } = result.data;
  try {
    const key = b64urlDecode(keys.p256dh);
    if (key.length !== 65 || key[0] !== 4 || b64urlDecode(keys.auth).length !== 16) throw new Error();
  } catch {
    throw new UserError(MESSAGES.invalid);
  }
  return { endpoint, p256dh: keys.p256dh, auth: keys.auth };
}

async function deviceCount(db: D1Database, userId: string): Promise<number> {
  return (await db.prepare('SELECT count(*) AS n FROM push_subscriptions WHERE user_id=?').bind(userId).first<number>('n')) ?? 0;
}

export async function pushStatus(db: D1Database, userId: string, vapid: VapidConfig | null, missing: string[] = []): Promise<PushStatus> {
  const [devices, raw] = await Promise.all([
    deviceCount(db, userId),
    db.prepare("SELECT value FROM settings WHERE user_id=? AND key='notifications'").bind(userId).first<string>('value'),
  ]);
  return { enabled: !!vapid, publicKey: vapid?.publicKey ?? '', devices, settings: parseNotificationSettings(raw), missing: vapid ? [] : missing };
}

/**
 * Activa las notificaciones en un dispositivo. La primera vez manda una de prueba: si el
 * servicio del navegador dice que la suscripción no existe, no se guarda.
 */
export async function subscribePush(
  db: D1Database,
  userId: string,
  input: unknown,
  now: Date,
  vapid: VapidConfig | null,
  fetcher?: PushFetcher,
): Promise<{ devices: number; test: boolean }> {
  if (!vapid) throw new UserError(MESSAGES.disabled);
  const subscription = parseSubscription(input);
  const owner = await db.prepare('SELECT user_id FROM push_subscriptions WHERE endpoint=?').bind(subscription.endpoint).first<string>('user_id');
  let test = false;
  if (owner !== userId) {
    const message = { title: 'Notificaciones activadas', body: 'Te avisaremos aquí de tus exámenes y tareas.', tag: 'activadas', url: '/' };
    const result = await sendPush(subscription, message, vapid, now, { ttl: PUSH_LIMITS.testTtlSeconds, fetcher });
    if (result.gone) {
      await db.prepare('DELETE FROM push_subscriptions WHERE endpoint=?').bind(subscription.endpoint).run();
      throw new UserError(MESSAGES.rejected);
    }
    test = result.ok;
  }
  await db.batch([
    db
      .prepare(
        `INSERT INTO push_subscriptions (endpoint,user_id,p256dh,auth,created_at) VALUES (?,?,?,?,?)
         ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh,auth=excluded.auth,
         created_at=CASE WHEN push_subscriptions.user_id=excluded.user_id THEN push_subscriptions.created_at ELSE excluded.created_at END,
         user_id=excluded.user_id`,
      )
      .bind(subscription.endpoint, userId, subscription.p256dh, subscription.auth, now.toISOString()),
    db
      .prepare(
        `DELETE FROM push_subscriptions WHERE user_id=? AND endpoint NOT IN
         (SELECT endpoint FROM push_subscriptions WHERE user_id=? ORDER BY created_at DESC, endpoint DESC LIMIT ?)`,
      )
      .bind(userId, userId, PUSH_LIMITS.maxDevices),
  ]);
  return { devices: await deviceCount(db, userId), test };
}

export async function unsubscribePush(db: D1Database, userId: string, endpoint: unknown): Promise<{ devices: number }> {
  const value = z.string().max(1000).parse(endpoint);
  await db.prepare('DELETE FROM push_subscriptions WHERE user_id=? AND endpoint=?').bind(userId, value).run();
  return { devices: await deviceCount(db, userId) };
}

export async function saveNotificationSettings(db: D1Database, userId: string, input: unknown): Promise<NotificationSettings> {
  const settings = notificationSettingsSchema.parse(input);
  await db
    .prepare("INSERT INTO settings (user_id,key,value) VALUES (?,'notifications',?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value")
    .bind(userId, JSON.stringify(settings))
    .run();
  return settings;
}

type SubscriptionRow = PushSubscriptionData & { userId: string; settings: string };

/** Cron: manda los avisos que tocan. sent y failed cuentan avisos; gone, suscripciones borradas. */
export async function sendDueNotifications(
  db: D1Database,
  vapid: VapidConfig | null,
  fetcher: PushFetcher | undefined,
  now: Date,
  limits = PUSH_LIMITS,
): Promise<{ sent: number; gone: number; failed: number }> {
  const result = { sent: 0, gone: 0, failed: 0 };
  const cutoff = new Date(now.getTime() - limits.keepSentDays * 86_400_000).toISOString();
  await db.prepare('DELETE FROM push_sent WHERE sent_at<?').bind(cutoff).run();
  if (!vapid) return result;

  const { results: subscriptions } = await db
    .prepare(
      `SELECT s.user_id AS userId,s.endpoint,s.p256dh,s.auth,COALESCE(st.value,'') AS settings FROM push_subscriptions s
       LEFT JOIN settings st ON st.user_id=s.user_id AND st.key='notifications' ORDER BY s.user_id,s.created_at`,
    )
    .all<SubscriptionRow>();
  const users = new Map<string, { due: Due[]; devices: PushSubscriptionData[] }>();
  for (const row of subscriptions) {
    let user = users.get(row.userId);
    if (!user) users.set(row.userId, (user = { due: dueNotifications(parseNotificationSettings(row.settings), now), devices: [] }));
    user.devices.push({ endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth });
  }
  const pending = [...users].filter(([, user]) => user.due.length);
  if (!pending.length) return result;

  const { day } = madridDayTime(now.getTime());
  const ids = JSON.stringify(pending.map(([userId]) => userId));
  const [sentRows, entryRows] = await Promise.all([
    db
      .prepare('SELECT user_id AS userId,kind,ref FROM push_sent WHERE user_id IN (SELECT value FROM json_each(?)) AND ref IN (?,?)')
      .bind(ids, day, shiftDay(day, 1))
      .all<{ userId: string; kind: string; ref: string }>(),
    db
      .prepare(
        `SELECT user_id AS userId,title,date,end_date AS endDate,start,kind,status FROM entries
         WHERE user_id IN (SELECT value FROM json_each(?)) AND kind IN ('exam','task') AND source!='google'
         AND date<=? AND (CASE WHEN end_date>date THEN end_date ELSE date END)>=?`,
      )
      .bind(ids, shiftDay(day, 7), day)
      .all<AgendaRow & { userId: string }>(),
  ]);
  const done = new Set(sentRows.results.map(row => `${row.userId}|${row.kind}|${row.ref}`));
  // Racha de quien tiene pendiente el recordatorio de las 21:00.
  const streakUsers = pending.filter(([userId, user]) => user.due.some(due => due.kind === 'streak' && !done.has(`${userId}|streak|${due.ref}`)));
  const streaks = streakUsers.length
    ? await readStreaks(
        db,
        streakUsers.map(([userId]) => userId),
        now,
      )
    : new Map<string, Streak>();
  const agenda = new Map<string, AgendaRow[]>();
  for (const row of entryRows.results) agenda.set(row.userId, [...(agenda.get(row.userId) ?? []), row]);

  // Una cabecera VAPID por servicio (Google, Mozilla, Apple…) para toda la pasada.
  const headers = new Map<string, Promise<string>>();
  const authorization = (endpoint: string) => {
    const origin = new URL(endpoint).origin;
    if (!headers.has(origin)) headers.set(origin, vapidAuthorization(endpoint, vapid, now));
    return headers.get(origin)!;
  };

  const handled: { u: string; k: string; r: string }[] = [];
  const gone: string[] = [];
  let sends = 0;
  for (const [userId, user] of pending) {
    for (const due of user.due) {
      if (done.has(`${userId}|${due.kind}|${due.ref}`)) continue;
      const message = buildMessage(due, agenda.get(userId) ?? [], streaks.get(userId));
      const devices = user.devices.filter(device => !gone.includes(device.endpoint));
      if (!message || !devices.length) {
        if (!message) handled.push({ u: userId, k: due.kind, r: due.ref });
        continue;
      }
      if (sends + devices.length > limits.maxSends) continue;
      sends += devices.length;
      const results = await Promise.all(
        devices.map(async device =>
          sendPush(device, message, vapid, now, { ttl: limits.ttlSeconds, fetcher, authorization: await authorization(device.endpoint) }),
        ),
      );
      results.forEach((r, i) => r.gone && gone.push(devices[i].endpoint));
      if (results.some(r => r.ok)) {
        result.sent++;
        handled.push({ u: userId, k: due.kind, r: due.ref });
      } else if (results.some(r => !r.gone)) {
        result.failed++;
      }
    }
  }
  result.gone = gone.length;
  const writes: D1PreparedStatement[] = [];
  if (handled.length) {
    writes.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO push_sent (user_id,kind,ref,sent_at)
           SELECT json_extract(value,'$.u'),json_extract(value,'$.k'),json_extract(value,'$.r'),? FROM json_each(?)`,
        )
        .bind(now.toISOString(), JSON.stringify(handled)),
    );
  }
  if (gone.length) writes.push(db.prepare('DELETE FROM push_subscriptions WHERE endpoint IN (SELECT value FROM json_each(?))').bind(JSON.stringify(gone)));
  if (writes.length) await db.batch(writes);
  return result;
}

/** Claves VAPID de los secretos de Cloudflare; null si falta alguno (entonces no hay notificaciones). */
export function vapidFromEnv(env: { VAPID_PUBLIC_KEY?: string; VAPID_PRIVATE_KEY?: string; VAPID_SUBJECT?: string }): VapidConfig | null {
  const publicKey = (env.VAPID_PUBLIC_KEY ?? '').trim();
  const privateKey = (env.VAPID_PRIVATE_KEY ?? '').trim();
  const subject = (env.VAPID_SUBJECT ?? '').trim();
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

/** Envío real; en local (PUSH_DEV_ORIGIN) se manda a ese origen con la misma ruta. */
export function pushFetcher(devOrigin?: string): PushFetcher {
  return (url, init) => {
    if (!devOrigin) return fetch(url, init);
    const target = new URL(url);
    return fetch(devOrigin + target.pathname + target.search, init);
  };
}
