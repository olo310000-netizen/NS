/**
 * API de cuentas.
 *
 * POST /api/auth (sin sesión), campo "action":
 *   register  crear cuenta con correo y contraseña (abre la sesión; si hay correo, manda el de verificar)
 *   login     entrar con correo y contraseña
 *   forgot    «He olvidado mi contraseña»: manda un enlace (si hay servicio de correo)
 *   reset     contraseña nueva con el enlace (abre la sesión)
 * GET /auth/verificar?token=…  enlace del correo de verificar → vuelve a la app.
 * GET /api/account (con sesión): correo, nombre, si es administrador y el paso de la bienvenida.
 * POST /api/account: name (cambiar el nombre), welcome (paso de la bienvenida), verify_again.
 * Sin dependencias de cloudflare:workers: se prueba con node:test.
 */
import * as z from './zod-es.ts';
import { readBody } from './http.ts';
import {
  AUTH_TEXT,
  AuthError,
  SESSION_DAYS,
  createSession,
  createToken,
  emailField,
  isAdmin,
  limitKey,
  login,
  nameField,
  overLimit,
  readUser,
  register,
  resetPassword,
  verifyEmail,
} from './accounts.ts';
import { resetMail, verifyMail, type MailSender } from './mail.ts';

export type AccountDeps = {
  db: D1Database;
  now?: () => Date;
  /** null si no hay servicio de correo (src/lib/mail.ts). */
  mail: MailSender | null;
  waitUntil: (promise: Promise<unknown>) => void;
  /** Secreto ADMIN_EMAILS. */
  adminEmails?: string;
};

export const ACCOUNT_TEXT = {
  noMail: 'Ahora mismo Norte Student no puede mandar correos. Pide a quien te invitó que te dé un enlace para cambiar la contraseña.',
  forgotSent: 'Si hay una cuenta con ese correo, te llegará un enlace en unos minutos. Mira también en spam.',
  origin: 'Origen no autorizado',
  invalid: 'Los datos no son válidos. Recarga la página y vuelve a intentarlo.',
  big: 'Demasiados datos de una vez.',
  verified: 'Tu correo ya está confirmado.',
  server: 'Algo ha fallado. Inténtalo otra vez en un momento.',
};

export const SESSION_COOKIE = '__Host-norte-session';
export const sessionCookie = (key: string) => `${SESSION_COOKIE}=${key}; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86_400}`;

const reply = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const fail = (error: unknown) => {
  if (error instanceof AuthError) return reply({ error: error.message }, error.code === 'too-many' ? 429 : 400);
  console.error('Error en las cuentas', error);
  return reply({ error: ACCOUNT_TEXT.server }, 500);
};

/** Lee y comprueba un POST: mismo origen, JSON y como mucho `max` bytes. */
async function readPost(req: Request, max: number): Promise<unknown | Response> {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  if (req.headers.get('origin') !== new URL(req.url).origin) return reply({ error: ACCOUNT_TEXT.origin }, 403);
  const raw = await readBody(req, max);
  if (raw === null) return reply({ error: ACCOUNT_TEXT.big }, 413);
  try {
    return JSON.parse(raw);
  } catch {
    return reply({ error: ACCOUNT_TEXT.invalid }, 400);
  }
}

const text = z.string().max(400);
const authBody = z.discriminatedUnion('action', [
  z.object({ action: z.literal('register'), email: text, password: text, name: text.optional() }).strict(),
  z.object({ action: z.literal('login'), email: text, password: text }).strict(),
  z.object({ action: z.literal('forgot'), email: text }).strict(),
  z.object({ action: z.literal('reset'), token: z.string().max(100), password: text }).strict(),
]);

/** Manda un correo después de responder; si falla, solo queda en el registro. */
function send(deps: AccountDeps, build: () => Promise<Parameters<MailSender>[0]>) {
  const mail = deps.mail;
  if (!mail) return;
  deps.waitUntil(
    build()
      .then(mail)
      .catch(error => console.error('No se pudo mandar el correo', error)),
  );
}

export async function handleAuth(req: Request, deps: AccountDeps): Promise<Response> {
  const now = deps.now?.() ?? new Date();
  const origin = new URL(req.url).origin;
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';
  const data = await readPost(req, 4000);
  if (data instanceof Response) return data;
  const parsed = authBody.safeParse(data);
  if (!parsed.success) return reply({ error: ACCOUNT_TEXT.invalid }, 400);
  const body = parsed.data;
  const enter = async (userId: string, extra: Record<string, unknown> = {}) =>
    reply({ ok: true, ...extra }, 200, { 'Set-Cookie': sessionCookie(await createSession(deps.db, userId, now)) });
  try {
    if (body.action === 'register') {
      const user = await register(deps.db, body, ip, now);
      send(deps, async () => verifyMail(user.email, user.name, `${origin}/auth/verificar?token=${await createToken(deps.db, user.id, 'verify', now)}`));
      return await enter(user.id, { verify: !!deps.mail });
    }
    if (body.action === 'login') return await enter((await login(deps.db, body, ip, now)).id);
    if (body.action === 'reset') return await enter((await resetPassword(deps.db, body.token, body.password, now)).id);
    // forgot
    if (!deps.mail) return reply({ error: ACCOUNT_TEXT.noMail, noMail: true }, 503);
    const email = emailField.safeParse(body.email);
    if (!email.success) return reply({ error: AUTH_TEXT.email }, 400);
    if (
      await overLimit(
        deps.db,
        [
          [await limitKey('olvido', email.data), 3],
          ['olvido-ip:' + ip, 20],
        ],
        now,
      )
    )
      throw new AuthError('too-many', AUTH_TEXT.tooMany);
    const user = await deps.db
      .prepare('SELECT id, name, disabled FROM users WHERE email = ?')
      .bind(email.data)
      .first<{ id: string; name: string; disabled: number }>();
    if (user && !user.disabled)
      send(deps, async () => resetMail(email.data, user.name, `${origin}/restablecer?token=${await createToken(deps.db, user.id, 'reset', now)}`));
    return reply({ ok: true, message: ACCOUNT_TEXT.forgotSent });
  } catch (error) {
    return fail(error);
  }
}

/** Enlace del correo de verificar: confirma el correo y vuelve a la app. */
export async function handleVerify(url: URL, deps: AccountDeps): Promise<Response> {
  const user = await verifyEmail(deps.db, url.searchParams.get('token') ?? '', deps.now?.() ?? new Date());
  return new Response(null, {
    status: 302,
    headers: { Location: user ? '/?correo=verificado' : '/entrar?enlace=caducado', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
}

/** Paso de la bienvenida: data (faltan nombre, curso y asignaturas), guide (falta la guía) o done. */
export type WelcomeStep = 'data' | 'guide' | 'done';

async function welcomeStep(db: D1Database, userId: string): Promise<WelcomeStep> {
  const rows = await db
    .prepare("SELECT key, value FROM settings WHERE user_id = ? AND key IN ('welcome', 'bach_track')")
    .bind(userId)
    .all<{ key: string; value: string }>();
  const settings = Object.fromEntries(rows.results.map(row => [row.key, row.value]));
  if (settings.welcome === 'guide' || settings.welcome === 'done') return settings.welcome;
  // Quien ya usaba la app antes de la bienvenida tiene modalidad (o «skipped»): no la ve.
  return settings.bach_track ? 'done' : 'data';
}

const accountBody = z.discriminatedUnion('action', [
  z.object({ action: z.literal('name'), name: nameField }).strict(),
  z.object({ action: z.literal('welcome'), step: z.enum(['guide', 'done']) }).strict(),
  z.object({ action: z.literal('verify_again') }).strict(),
]);

export async function handleAccount(req: Request, userId: string, deps: AccountDeps): Promise<Response> {
  const now = deps.now?.() ?? new Date();
  try {
    if (req.method === 'GET') {
      const [user, welcome] = await Promise.all([readUser(deps.db, userId), welcomeStep(deps.db, userId)]);
      return reply({
        email: user?.email ?? '',
        name: user?.name ?? '',
        method: user?.method ?? '',
        emailVerified: !!user?.emailVerified,
        admin: isAdmin(user, deps.adminEmails),
        welcome,
        mail: !!deps.mail,
      });
    }
    const data = await readPost(req, 2000);
    if (data instanceof Response) return data;
    const parsed = accountBody.safeParse(data);
    if (!parsed.success) return reply({ error: parsed.error.issues[0]?.message ?? ACCOUNT_TEXT.invalid }, 400);
    const body = parsed.data;
    if (body.action === 'name') {
      await deps.db.prepare('UPDATE users SET name = ? WHERE id = ?').bind(body.name, userId).run();
      return reply({ ok: true, name: body.name });
    }
    if (body.action === 'welcome') {
      await deps.db
        .prepare('INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value')
        .bind(userId, 'welcome', body.step)
        .run();
      return reply({ ok: true, welcome: body.step });
    }
    // verify_again
    const user = await readUser(deps.db, userId);
    if (!user) return reply({ error: ACCOUNT_TEXT.invalid }, 400);
    if (user.emailVerified) return reply({ error: ACCOUNT_TEXT.verified }, 400);
    if (!deps.mail) return reply({ error: ACCOUNT_TEXT.noMail }, 503);
    if (await overLimit(deps.db, [[await limitKey('verificar', user.id), 3]], now)) throw new AuthError('too-many', AUTH_TEXT.tooMany);
    const origin = new URL(req.url).origin;
    send(deps, async () => verifyMail(user.email, user.name, `${origin}/auth/verificar?token=${await createToken(deps.db, user.id, 'verify', now)}`));
    return reply({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
