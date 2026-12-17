/**
 * Google Calendar en los dos sentidos, con iCal (sin OAuth de Google).
 *
 * - De la app a Google: cada alumno tiene un enlace secreto /ical/<token>.ics con sus
 *   exámenes y tareas (tabla calendar_feeds). Al regenerarlo, el anterior deja de valer.
 * - De Google a la app: el alumno pega la «Dirección secreta en formato iCal» de su Google
 *   Calendar. Se guarda cifrada (calendar_imports) y el cron la revisa cada 30 minutos:
 *   crea, cambia y borra los eventos importados (entries con source 'google') para que
 *   coincidan con Google, de 30 días atrás a 6 meses adelante. Lo de la app nunca se toca.
 * - Protección: si Google devuelve el calendario vacío o con muchos menos eventos de golpe,
 *   no se borra nada (lo nuevo y lo cambiado sí entra) y Ajustes lo avisa (estado 'aviso',
 *   `held` = los que se han quedado). Se quitan solo si el alumno lo pide (force).
 *
 * Recibe la base de datos y fetch como parámetros (los tests usan una D1 en memoria).
 */
import { shiftDay } from './agenda-move.ts';
import { buildIcs, type FeedEntry } from './ical-export.ts';
import { expandEvents, parseIcs } from './ical-parse.ts';
import { readBody, UserError } from './http.ts';
import { openBox, randomToken, sealBox } from './secret-box.ts';
import { subjects } from './subjects.ts';
import { madridDayTime } from './tz.ts';

export const CALENDAR_LIMITS = {
  /** Tamaño máximo del .ics de Google. */
  maxBytes: 3_000_000,
  /** Tiempo máximo para descargarlo. */
  timeoutMs: 15_000,
  /** Ventana que se importa: días atrás y adelante (unos 6 meses). */
  pastDays: 30,
  futureDays: 183,
  /** Eventos importados como mucho por alumno. */
  maxEvents: 1500,
  /** Alumnos que revisa cada ejecución del cron (cada uno es una descarga y unas pocas consultas). */
  usersPerRun: 8,
  /** Cada cuánto se revisa el calendario de cada alumno (el cron va cada 30 minutos). */
  syncEveryMinutes: 28,
  /** Espera mínima entre dos «Sincronizar ahora». */
  manualSeconds: 60,
  /**
   * Si de golpe desaparecen al menos estos eventos, y más de la mitad de los importados, no se
   * borran: puede ser un fallo de Google. Si Google no devuelve ninguno, tampoco.
   */
  dropMin: 5,
  /** El enlace iCal lleva lo de los últimos 90 días en adelante, como mucho 2000 bloques. */
  feedPastDays: 90,
  feedMax: 2000,
};
export type CalendarLimits = typeof CALENDAR_LIMITS;

export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * fetch para descargar calendarios. Solo para probar en local (config temporal, nunca en
 * producción): con devOrigin, lo de https://calendar.google.com se pide a ese origen.
 */
export function calendarFetcher(devOrigin?: string): Fetcher {
  return (input, init) => fetch(devOrigin ? input.replace('https://calendar.google.com', devOrigin) : input, init);
}

export type CalendarStatus = {
  /** Token del enlace iCal personal (null si aún no lo ha creado). */
  feed: string | null;
  /** false si falta el secreto CALENDAR_KEY. */
  importEnabled: boolean;
  google: {
    /** 'aviso': se ha importado, pero hay algo que mirar (el mensaje va en error). */
    status: 'ok' | 'error' | 'aviso';
    error: string;
    /** Eventos de Google en la agenda. */
    events: number;
    /** De esos, los que Google ya no devuelve y se han quedado por si era un fallo. */
    held: number;
    syncedAt: string;
  } | null;
};

const MESSAGES = {
  badUrl: 'Pega la «Dirección secreta en formato iCal» de tu Google Calendar: empieza por https://calendar.google.com/calendar/ical/ y acaba en .ics.',
  notFound: 'Google Calendar no reconoce esa dirección. Si la has restablecido, copia la nueva.',
  timeout: 'Google Calendar no ha respondido a tiempo. Vuelve a intentarlo en un rato.',
  network: 'No se ha podido conectar con Google Calendar. Vuelve a intentarlo en un rato.',
  tooBig: 'Tu calendario es demasiado grande para importarlo.',
  notCalendar: 'Esa dirección no devuelve un calendario.',
  disabled: 'La importación desde Google Calendar aún no está activada: falta el secreto CALENDAR_KEY.',
  tooSoon: 'Acabas de sincronizar. Espera un minuto.',
  notConnected: 'No tienes ningún Google Calendar conectado.',
  reconnect: 'No se ha podido leer la dirección guardada. Desconecta y vuelve a conectar tu Google Calendar.',
  failed: 'No se ha podido importar tu calendario. Se volverá a intentar en un rato.',
  empty:
    'Google ha devuelto este calendario sin ningún evento. Comprueba que has pegado la «Dirección secreta en formato iCal» del calendario donde están tus eventos (Configuración → ese calendario → Integrar el calendario).',
  publicEmpty:
    'Google ha devuelto tu calendario vacío: has pegado la dirección pública y tu calendario no es público. Desconecta y pega la «Dirección secreta en formato iCal» (Configuración → tu calendario → Integrar el calendario).',
  outside: 'Tu Google Calendar tiene eventos, pero ninguno entre hace 30 días y dentro de 6 meses.',
  drop: (incoming: number, before: number) => `Google ha devuelto muchos menos eventos que antes (${incoming} de ${before}).`,
  kept: 'Por si es un fallo de Google, no se ha quitado ninguno de tu agenda.',
};

// ---------- Enlace iCal personal ----------

/** Token del enlace del alumno; lo crea si no tiene. Con regenerate, uno nuevo. */
export async function ensureFeed(db: D1Database, userId: string, now: Date, regenerate = false): Promise<string> {
  if (!regenerate) {
    const token = await db.prepare('SELECT token FROM calendar_feeds WHERE user_id=?').bind(userId).first<string>('token');
    if (token) return token;
  }
  const token = randomToken();
  await db
    .prepare(
      'INSERT INTO calendar_feeds (user_id,token,created_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET token=excluded.token,created_at=excluded.created_at',
    )
    .bind(userId, token, now.toISOString())
    .run();
  return token;
}

/** El .ics de un enlace, o null si el token no existe. */
export async function feedFor(db: D1Database, token: string, now: Date, limits: CalendarLimits = CALENDAR_LIMITS): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const userId = await db.prepare('SELECT user_id FROM calendar_feeds WHERE token=?').bind(token).first<string>('user_id');
  if (!userId) return null;
  const since = shiftDay(madridDayTime(now.getTime()).day, -limits.feedPastDays);
  const { results } = await db
    .prepare(
      `SELECT id,title,subject,date,start,end,end_date AS endDate,notes,kind,updated_at AS updatedAt FROM entries
       WHERE user_id=? AND kind IN ('exam','task') AND source!='google' AND (CASE WHEN end_date!='' THEN end_date ELSE date END)>=?
       ORDER BY date,start LIMIT ?`,
    )
    .bind(userId, since, limits.feedMax)
    .all<FeedEntry>();
  return buildIcs(
    results.map(row => ({ ...row, subject: subjects[row.subject as keyof typeof subjects] ?? '' })),
    now,
  );
}

// ---------- Importar de Google ----------

/** Comprueba que es una dirección iCal de Google Calendar y la devuelve limpia. */
export function checkGoogleUrl(text: string): string {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    throw new UserError(MESSAGES.badUrl);
  }
  const ok =
    url.protocol === 'https:' &&
    url.hostname === 'calendar.google.com' &&
    !url.port &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash &&
    /^\/calendar\/ical\/[^/]+\/[^/]+\/basic\.ics$/.test(url.pathname);
  if (!ok) throw new UserError(MESSAGES.badUrl);
  return url.href;
}

/** Descarga el .ics con tope de tiempo y de tamaño, sin seguir redirecciones. */
export async function downloadCalendar(url: string, fetcher: Fetcher, limits: CalendarLimits = CALENDAR_LIMITS): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), limits.timeoutMs);
  try {
    let response: Response;
    try {
      response = await fetcher(url, { signal: controller.signal, redirect: 'manual', headers: { Accept: 'text/calendar' } });
    } catch {
      throw new UserError(controller.signal.aborted ? MESSAGES.timeout : MESSAGES.network);
    }
    if ((response.status >= 300 && response.status < 400) || [401, 403, 404, 410].includes(response.status)) throw new UserError(MESSAGES.notFound);
    if (!response.ok) throw new UserError(MESSAGES.network);
    let text: string | null;
    try {
      text = await readBody(response, limits.maxBytes);
    } catch {
      throw new UserError(controller.signal.aborted ? MESSAGES.timeout : MESSAGES.network);
    }
    if (text === null) throw new UserError(MESSAGES.tooBig);
    if (!/BEGIN:VCALENDAR/i.test(text)) throw new UserError(MESSAGES.notCalendar);
    return text;
  } finally {
    clearTimeout(timer);
  }
}

function importWindow(now: Date, limits: CalendarLimits) {
  const today = madridDayTime(now.getTime()).day;
  return { from: shiftDay(today, -limits.pastDays), to: shiftDay(today, limits.futureDays) };
}

async function entryId(externalId: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(externalId)));
  return 'google-' + Array.from(digest.slice(0, 20), byte => byte.toString(16).padStart(2, '0')).join('');
}

const UPSERT = `INSERT INTO entries (user_id,id,title,subject,date,start,end,end_date,notes,kind,status,source,external_id,updated_at)
  SELECT ?1, json_extract(value,'$.id'), json_extract(value,'$.title'), 'general', json_extract(value,'$.date'), json_extract(value,'$.start'),
         json_extract(value,'$.end'), json_extract(value,'$.endDate'), json_extract(value,'$.notes'), 'personal', 'pending', 'google',
         json_extract(value,'$.externalId'), ?2
  FROM json_each(?3) WHERE true
  ON CONFLICT(user_id,id) DO UPDATE SET title=excluded.title,date=excluded.date,start=excluded.start,end=excluded.end,end_date=excluded.end_date,
    notes=excluded.notes,external_id=excluded.external_id,updated_at=excluded.updated_at
  WHERE entries.source='google'`;

/** Cómo se importa: sincronizar (cron o «Sincronizar ahora»), conectar o quitar lo retenido. */
export type ImportMode = 'sync' | 'connect' | 'force';

export type ImportCounts = {
  /** Eventos (VEVENT) que trae el archivo de Google, en cualquier fecha. */
  found: number;
  /** Eventos que se importan (dentro de las fechas). */
  incoming: number;
  /** Eventos de Google que había en la agenda antes. */
  before: number;
  /** De esos, los que ya no vienen. */
  gone: number;
};

/**
 * Qué hacer con lo que ya no viene de Google (puro). Se queda (hold) si Google no devuelve
 * ninguno o, al sincronizar, si desaparecen de golpe muchos (dropMin y más de la mitad).
 * Al conectar otro calendario se sustituye, salvo que venga vacío. Con force, nunca se queda.
 */
export function importOutcome(
  counts: ImportCounts,
  mode: ImportMode,
  publicUrl: boolean,
  limits: CalendarLimits = CALENDAR_LIMITS,
): { hold: boolean; status: 'ok' | 'aviso'; message: string } {
  const { found, incoming, before, gone } = counts;
  const hold =
    mode !== 'force' && gone > 0 && (incoming === 0 || (mode === 'sync' && gone >= limits.dropMin && gone > before / 2));
  const reason = found === 0 ? (publicUrl ? MESSAGES.publicEmpty : MESSAGES.empty) : incoming === 0 ? MESSAGES.outside : hold ? MESSAGES.drop(incoming, before) : '';
  const message = [reason, hold ? MESSAGES.kept : ''].filter(Boolean).join(' ');
  return { hold, status: message ? 'aviso' : 'ok', message };
}

/** La dirección pública (no la secreta): si el calendario no es público, Google la da vacía. */
const isPublicUrl = (url: string) => /\/public\/basic\.ics$/.test(url);

/**
 * Importa lo que ha devuelto Google en una sola transacción: crea y cambia los eventos y borra
 * los que ya no vienen, salvo que parezca un fallo de Google (importOutcome).
 * `before` va al principio del lote (p. ej., guardar la dirección al conectar).
 */
async function applyImport(
  db: D1Database,
  userId: string,
  text: string,
  url: string,
  mode: ImportMode,
  now: Date,
  limits: CalendarLimits,
  before: D1PreparedStatement[] = [],
) {
  const events = parseIcs(text);
  const entries = expandEvents(events, importWindow(now, limits), limits.maxEvents);
  // Los VEVENT del archivo tal cual: si son más que los entendidos (events), algo no se ha leído.
  const found = text.match(/^BEGIN:VEVENT\s*$/gim)?.length ?? 0;
  const rows = await Promise.all(entries.map(async entry => ({ id: await entryId(entry.externalId), ...entry })));
  const ids = JSON.stringify(rows.map(row => row.id));
  const current = await db
    .prepare("SELECT COUNT(*) AS n, COALESCE(SUM(id NOT IN (SELECT value FROM json_each(?2))),0) AS gone FROM entries WHERE user_id=?1 AND source='google'")
    .bind(userId, ids)
    .first<{ n: number; gone: number }>();
  const counts: ImportCounts = { found, incoming: rows.length, before: current?.n ?? 0, gone: current?.gone ?? 0 };
  const outcome = importOutcome(counts, mode, isPublicUrl(url), limits);
  const held = outcome.hold ? counts.gone : 0;
  const stamp = now.toISOString();
  const statements = [...before];
  // En trozos, para no mandar un parámetro enorme a D1.
  let chunk: typeof rows = [];
  let size = 0;
  const flush = () => {
    if (chunk.length) statements.push(db.prepare(UPSERT).bind(userId, stamp, JSON.stringify(chunk)));
    chunk = [];
    size = 0;
  };
  for (const row of rows) {
    const length = JSON.stringify(row).length;
    if (size + length > 90_000) flush();
    chunk.push(row);
    size += length;
  }
  flush();
  if (!outcome.hold)
    statements.push(db.prepare("DELETE FROM entries WHERE user_id=?1 AND source='google' AND id NOT IN (SELECT value FROM json_each(?2))").bind(userId, ids));
  statements.push(
    db
      .prepare('UPDATE calendar_imports SET status=?,error=?,events=?,held=?,synced_at=? WHERE user_id=?')
      .bind(outcome.status, outcome.message, rows.length + held, held, stamp, userId),
  );
  await db.batch(statements);
  // Para investigar en los registros del Worker: solo números, nunca la dirección ni el alumno.
  console.log('calendario', JSON.stringify({ mode, ...counts, held, status: outcome.status, parsed: events.length }));
}

export async function calendarStatus(db: D1Database, userId: string, importEnabled: boolean): Promise<CalendarStatus> {
  const [feed, google] = await Promise.all([
    db.prepare('SELECT token FROM calendar_feeds WHERE user_id=?').bind(userId).first<string>('token'),
    db
      .prepare('SELECT status,error,events,held,synced_at AS syncedAt FROM calendar_imports WHERE user_id=?')
      .bind(userId)
      .first<NonNullable<CalendarStatus['google']>>(),
  ]);
  return { feed: feed ?? null, importEnabled, google: google ?? null };
}

/** Conecta (o cambia) el Google Calendar del alumno. Solo se guarda si se ha podido importar. */
export async function connectGoogle(
  db: D1Database,
  userId: string,
  rawUrl: string,
  key: string,
  fetcher: Fetcher,
  now: Date,
  limits: CalendarLimits = CALENDAR_LIMITS,
): Promise<CalendarStatus> {
  if (!key) throw new UserError(MESSAGES.disabled);
  const url = checkGoogleUrl(rawUrl);
  const text = await downloadCalendar(url, fetcher, limits);
  const sealed = await sealBox(url, key, userId);
  await applyImport(db, userId, text, url, 'connect', now, limits, [
    db
      .prepare(
        "INSERT INTO calendar_imports (user_id,url,status,error,events,synced_at,created_at) VALUES (?,?,'ok','',0,'',?) ON CONFLICT(user_id) DO UPDATE SET url=excluded.url,created_at=excluded.created_at",
      )
      .bind(userId, sealed, now.toISOString()),
  ]);
  return calendarStatus(db, userId, true);
}

/** Revisa el Google Calendar de un alumno. Si falla, se queda lo importado y se apunta el error. */
async function syncUser(
  db: D1Database,
  userId: string,
  sealed: string,
  key: string,
  fetcher: Fetcher,
  now: Date,
  limits: CalendarLimits,
  mode: ImportMode = 'sync',
): Promise<boolean> {
  let message = MESSAGES.failed;
  try {
    let url: string;
    try {
      url = await openBox(sealed, key, userId);
    } catch {
      throw new UserError(MESSAGES.reconnect);
    }
    const text = await downloadCalendar(url, fetcher, limits);
    await applyImport(db, userId, text, url, mode, now, limits);
    return true;
  } catch (error) {
    if (error instanceof UserError) message = error.message;
    else console.error('Error al importar un calendario', error);
  }
  await db.prepare("UPDATE calendar_imports SET status='error',error=?,synced_at=? WHERE user_id=?").bind(message, now.toISOString(), userId).run();
  return false;
}

/**
 * «Sincronizar ahora». Con force («Quitar los que ya no están»), borra también lo que Google ya
 * no devuelve; si hay eventos retenidos, sin esperar el minuto (es una sola vez: después ya no quedan).
 */
export async function manualSync(
  db: D1Database,
  userId: string,
  key: string,
  fetcher: Fetcher,
  now: Date,
  limits: CalendarLimits = CALENDAR_LIMITS,
  force = false,
): Promise<CalendarStatus> {
  if (!key) throw new UserError(MESSAGES.disabled);
  const row = await db
    .prepare('SELECT url,held,synced_at AS syncedAt FROM calendar_imports WHERE user_id=?')
    .bind(userId)
    .first<{ url: string; held: number; syncedAt: string }>();
  if (!row) throw new UserError(MESSAGES.notConnected);
  const waiting = row.syncedAt && now.getTime() - Date.parse(row.syncedAt) < limits.manualSeconds * 1000;
  if (waiting && !(force && row.held > 0)) throw new UserError(MESSAGES.tooSoon);
  await syncUser(db, userId, row.url, key, fetcher, now, limits, force ? 'force' : 'sync');
  return calendarStatus(db, userId, true);
}

/** Desconectar: borra la dirección y todo lo importado de Google. */
export async function disconnectGoogle(db: D1Database, userId: string): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM calendar_imports WHERE user_id=?').bind(userId),
    db.prepare("DELETE FROM entries WHERE user_id=? AND source='google'").bind(userId),
  ]);
}

/** Cron: revisa los calendarios a los que les toca, los más antiguos primero. */
export async function syncDueCalendars(
  db: D1Database,
  key: string,
  fetcher: Fetcher,
  now: Date,
  limits: CalendarLimits = CALENDAR_LIMITS,
): Promise<{ synced: number; failed: number }> {
  const result = { synced: 0, failed: 0 };
  if (!key) return result;
  const cutoff = new Date(now.getTime() - limits.syncEveryMinutes * 60_000).toISOString();
  const { results } = await db
    .prepare('SELECT user_id AS userId,url FROM calendar_imports WHERE synced_at<? ORDER BY synced_at LIMIT ?')
    .bind(cutoff, limits.usersPerRun)
    .all<{ userId: string; url: string }>();
  for (const row of results) {
    if (await syncUser(db, row.userId, row.url, key, fetcher, now, limits)) result.synced++;
    else result.failed++;
  }
  return result;
}
