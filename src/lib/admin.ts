/**
 * Panel /admin: solo para los correos del secreto ADMIN_EMAILS (con el correo verificado).
 *
 * GET /api/admin           resumen: usuarios, altas por día, activos, uso de la IA de hoy,
 *                          límites, secretos (solo si están puestos) y transcripción nocturna.
 * GET /api/admin?lista=1   usuarios (paginados, &q= busca por correo o nombre) con su uso en
 *                          números. Nunca el contenido de notas, tareas ni chats.
 * POST /api/admin, campo "action":
 *   disable     desactivar o activar una cuenta (cierra sus sesiones)
 *   delete      borrar una cuenta y todo lo suyo (hay que escribir su correo)
 *   reset_link  enlace de un solo uso para que el alumno elija contraseña nueva (24 h)
 *   limits      límites de la IA (preguntas, fotos y tope de la app), sin tocar código
 * Sin dependencias de cloudflare:workers: se prueba con node:test.
 */
import * as z from './zod-es.ts';
import { readBody } from './http.ts';
import { createToken, isAdmin, readUser, TOKEN_HOURS } from './accounts.ts';
import { DEFAULT_LIMITS, editableLimits, readLimits, saveLimits, utcDay } from './ai/limits.ts';
import { TRANSCRIBE_USAGE_ID, transcriptionProgress } from './ai/transcribe-store.ts';
import { deleteUserData } from './my-data.ts';
import { missingSecrets, missingText, secretsStatus } from './secrets.ts';

export type AdminDeps = { db: D1Database; now?: () => Date; env: Record<string, unknown> };

export const ADMIN_TEXT = {
  forbidden: 'Esta página es solo para administradores.',
  confirm: 'Escribe el correo de la cuenta para confirmar.',
  self: 'Tu propia cuenta no se puede desactivar ni borrar desde aquí (usa Ajustes → Mis datos).',
  missing: 'Esa cuenta ya no existe.',
  invalid: 'Los datos no son válidos.',
  server: 'Algo ha fallado. Inténtalo otra vez en un momento.',
};

/** Usuarios por página en la lista. */
export const ADMIN_PAGE = 12;

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

const DAY = 86_400_000;
const iso = (date: Date) => date.toISOString();

async function overview(db: D1Database, env: Record<string, unknown>, now: Date) {
  const today = utcDay(now);
  const since = (days: number) => iso(new Date(now.getTime() - days * DAY));
  const first = utcDay(new Date(now.getTime() - 29 * DAY));
  const [users, signups, usage, transcription, limits, progress] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS total, SUM(last_seen >= ?) AS active7, SUM(last_seen >= ?) AS active30,
          SUM(method LIKE '%google%') AS google, SUM(method LIKE '%password%') AS password,
          SUM(email_verified = 0) AS unverified, SUM(disabled = 1) AS disabled,
          (SELECT COUNT(DISTINCT user_id) FROM settings WHERE user_id NOT IN (SELECT id FROM users)) AS legacy
         FROM users`,
      )
      .bind(since(7), since(30))
      .first<Record<string, number | null>>(),
    db
      .prepare('SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count FROM users WHERE created_at >= ? GROUP BY day')
      .bind(first)
      .all<{ day: string; count: number }>(),
    db
      .prepare("SELECT messages, photos, neurons FROM ai_usage WHERE user_id = '*' AND day = ?")
      .bind(today)
      .first<{ messages: number; photos: number; neurons: number }>(),
    db.prepare('SELECT neurons FROM ai_usage WHERE user_id = ? AND day = ?').bind(TRANSCRIBE_USAGE_ID, today).first<number>('neurons'),
    readLimits(db),
    transcriptionProgress(db),
  ]);
  const byDay = new Map(signups.results.map(row => [row.day, row.count]));
  return {
    users: Object.fromEntries(
      ['total', 'active7', 'active30', 'google', 'password', 'unverified', 'disabled', 'legacy'].map(key => [key, Number(users?.[key] ?? 0)]),
    ),
    signups: Array.from({ length: 30 }, (_, i) => {
      const day = utcDay(new Date(now.getTime() - (29 - i) * DAY));
      return { day, count: byDay.get(day) ?? 0 };
    }),
    aiToday: {
      day: today,
      questions: usage?.messages ?? 0,
      photos: usage?.photos ?? 0,
      neurons: Math.round((usage?.neurons ?? 0) * 10) / 10,
      transcription: Math.round((transcription ?? 0) * 10) / 10,
    },
    limits: { studentDailyMessages: limits.studentDailyMessages, photoDailyLimit: limits.photoDailyLimit, globalDailyNeurons: limits.globalDailyNeurons },
    defaults: {
      studentDailyMessages: DEFAULT_LIMITS.studentDailyMessages,
      photoDailyLimit: DEFAULT_LIMITS.photoDailyLimit,
      globalDailyNeurons: DEFAULT_LIMITS.globalDailyNeurons,
    },
    secrets: secretsStatus(env),
    transcription: progress,
  };
}

type ListRow = {
  id: string;
  email: string;
  name: string;
  method: string;
  email_verified: number;
  disabled: number;
  created_at: string;
  last_seen: string;
  course: string | null;
  ai_today: number;
  ai30: number;
  photos30: number;
  entries: number;
  exercises: number;
  grades: number;
  focus: number;
  conversations: number;
};

async function userList(db: D1Database, url: URL, now: Date) {
  const query = (url.searchParams.get('q') ?? '').trim().toLowerCase().slice(0, 100);
  const like = '%' + query.replace(/[\\%_]/g, c => '\\' + c) + '%';
  const filter = query ? "WHERE lower(email) LIKE ? ESCAPE '\\' OR lower(name) LIKE ? ESCAPE '\\'" : '';
  const filterValues = query ? [like, like] : [];
  const total =
    (await db
      .prepare(`SELECT COUNT(*) AS n FROM users ${filter}`)
      .bind(...filterValues)
      .first<number>('n')) ?? 0;
  const pages = Math.max(1, Math.ceil(total / ADMIN_PAGE));
  const page = Math.min(pages, Math.max(1, Number(url.searchParams.get('pagina')) || 1));
  const today = utcDay(now);
  const month = utcDay(new Date(now.getTime() - 29 * DAY));
  // Solo números: cuántas cosas tiene, nunca qué son.
  const { results } = await db
    .prepare(
      `SELECT u.id, u.email, u.name, u.method, u.email_verified, u.disabled, u.created_at, u.last_seen,
        (SELECT value FROM settings WHERE user_id = u.id AND key = 'course') AS course,
        (SELECT COALESCE(SUM(messages), 0) FROM ai_usage WHERE user_id = u.id AND day = ?) AS ai_today,
        (SELECT COALESCE(SUM(messages), 0) FROM ai_usage WHERE user_id = u.id AND day >= ?) AS ai30,
        (SELECT COALESCE(SUM(photos), 0) FROM ai_usage WHERE user_id = u.id AND day >= ?) AS photos30,
        (SELECT COUNT(*) FROM entries WHERE user_id = u.id AND source <> 'google') AS entries,
        (SELECT COUNT(*) FROM progress WHERE user_id = u.id) AS exercises,
        (SELECT COUNT(*) FROM grade_items WHERE user_id = u.id) AS grades,
        (SELECT COALESCE(SUM(minutes), 0) FROM focus_sessions WHERE user_id = u.id) AS focus,
        (SELECT COUNT(*) FROM ai_conversations WHERE user_id = u.id) AS conversations
       FROM users u ${filter} ORDER BY u.created_at DESC, u.email LIMIT ? OFFSET ?`,
    )
    .bind(today, month, month, ...filterValues, ADMIN_PAGE, (page - 1) * ADMIN_PAGE)
    .all<ListRow>();
  return {
    total,
    page,
    pages,
    users: results.map(row => ({
      id: row.id,
      email: row.email,
      name: row.name,
      method: row.method,
      emailVerified: !!row.email_verified,
      disabled: !!row.disabled,
      course: row.course,
      createdAt: row.created_at,
      lastSeen: row.last_seen,
      usage: {
        aiToday: row.ai_today,
        ai30: row.ai30,
        photos30: row.photos30,
        entries: row.entries,
        exercises: row.exercises,
        grades: row.grades,
        focusMinutes: row.focus,
        conversations: row.conversations,
      },
    })),
  };
}

const id = z.string().min(1).max(100);
const actionBody = z.discriminatedUnion('action', [
  z.object({ action: z.literal('disable'), id, disabled: z.boolean() }).strict(),
  z.object({ action: z.literal('delete'), id, confirm: z.string().max(200) }).strict(),
  z.object({ action: z.literal('reset_link'), id }).strict(),
  z.object({ action: z.literal('limits'), limits: editableLimits }).strict(),
]);

export async function handleAdmin(req: Request, account: string, deps: AdminDeps): Promise<Response> {
  const now = deps.now?.() ?? new Date();
  const adminEmails = typeof deps.env.ADMIN_EMAILS === 'string' ? deps.env.ADMIN_EMAILS : '';
  const missing = missingSecrets(deps.env, ['ADMIN_EMAILS']);
  if (missing.length) return reply({ error: 'El panel de administración aún no está activado. ' + missingText(missing) }, 503);
  const me = await readUser(deps.db, account);
  if (!isAdmin(me, adminEmails) || me?.disabled) return reply({ error: ADMIN_TEXT.forbidden }, 403);
  const url = new URL(req.url);
  try {
    if (req.method === 'GET') return reply(url.searchParams.has('lista') ? await userList(deps.db, url, now) : await overview(deps.db, deps.env, now));
    if (req.method !== 'POST') return new Response(null, { status: 405 });
    if (req.headers.get('origin') !== url.origin) return reply({ error: 'Origen no autorizado' }, 403);
    const raw = await readBody(req, 4000);
    if (raw === null) return reply({ error: ADMIN_TEXT.invalid }, 413);
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return reply({ error: ADMIN_TEXT.invalid }, 400);
    }
    const parsed = actionBody.safeParse(data);
    if (!parsed.success) return reply({ error: ADMIN_TEXT.invalid }, 400);
    const body = parsed.data;
    if (body.action === 'limits') {
      const limits = await saveLimits(deps.db, body.limits, now);
      return reply({
        limits: { studentDailyMessages: limits.studentDailyMessages, photoDailyLimit: limits.photoDailyLimit, globalDailyNeurons: limits.globalDailyNeurons },
      });
    }
    const user = await readUser(deps.db, body.id);
    if (!user) return reply({ error: ADMIN_TEXT.missing }, 404);
    if (body.action === 'reset_link') {
      const token = await createToken(deps.db, user.id, 'reset', now);
      return reply({ link: `${url.origin}/restablecer?token=${token}`, hours: TOKEN_HOURS.reset });
    }
    if (user.id === account) return reply({ error: ADMIN_TEXT.self }, 400);
    if (body.action === 'disable') {
      await deps.db.batch([
        deps.db.prepare('UPDATE users SET disabled = ? WHERE id = ?').bind(body.disabled ? 1 : 0, user.id),
        ...(body.disabled ? [deps.db.prepare('DELETE FROM sessions WHERE account = ?').bind(user.id)] : []),
      ]);
      return reply({ ok: true, disabled: body.disabled });
    }
    // delete
    if (body.confirm.trim().toLowerCase() !== user.email) return reply({ error: ADMIN_TEXT.confirm }, 400);
    return reply(await deleteUserData(deps.db, user.id));
  } catch (error) {
    console.error('Error en /api/admin', error);
    return reply({ error: ADMIN_TEXT.server }, 500);
  }
}
