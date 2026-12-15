/**
 * Cuentas: entrar con Google o con correo y contraseña (tabla users).
 *
 * - El id de la cuenta es el que usan todas las tablas (user_id). En las de Google es el «sub»
 *   de Google de siempre: así los alumnos que ya usaban la app conservan todo y se dan de alta
 *   en users en su siguiente acceso. En las de correo y contraseña es «u-» y un UUID.
 * - Contraseñas con PBKDF2-SHA256 (Web Crypto) y sal aleatoria. Cada resumen guarda sus
 *   iteraciones: si se suben en PASSWORD, se rehace al entrar.
 * - Límite de intentos fallidos por correo y por IP (tabla auth_attempts).
 * - Enlaces de un solo uso para verificar el correo y restablecer la contraseña (auth_tokens:
 *   solo el resumen SHA-256).
 * Sin dependencias de cloudflare:workers: se prueba con node:test.
 */
import * as z from './zod-es.ts';

export const PASSWORD = {
  /**
   * Iteraciones de PBKDF2. Workers admite hasta 100.000, pero cada una gasta CPU: 50.000 son unos
   * 7 ms y el plan gratuito da 10 ms por petición. Con Workers Paid, subir a 100.000.
   */
  iterations: 50_000,
  minLength: 8,
  maxLength: 200,
};

export const ATTEMPTS = {
  /** Fallos seguidos con un mismo correo antes de bloquearlo un rato. */
  perEmail: 5,
  /** Fallos desde una misma IP (con cualquier correo). */
  perIp: 30,
  /** Altas desde una misma IP. */
  registerPerIp: 10,
  /** Minutos que dura la ventana (y el bloqueo). */
  windowMinutes: 15,
};

/** Cuánto vale cada enlace de un solo uso. */
export const TOKEN_HOURS = { verify: 72, reset: 24 };
/** El último acceso se apunta como mucho cada estos minutos. */
const TOUCH_MINUTES = 10;
/** Días que dura una sesión. */
export const SESSION_DAYS = 7;

export type User = {
  id: string;
  email: string;
  name: string;
  method: string;
  emailVerified: boolean;
  disabled: boolean;
  createdAt: string;
  lastSeen: string;
};

type Row = {
  id: string;
  email: string;
  name: string;
  method: string;
  google_sub: string | null;
  password: string;
  email_verified: number;
  disabled: number;
  created_at: string;
  last_seen: string;
};

export type AuthErrorCode = 'invalid' | 'exists' | 'google' | 'credentials' | 'too-many' | 'disabled' | 'unverified' | 'token';

/** Error con un mensaje para el alumno (en español) y un código para los tests. */
export class AuthError extends Error {
  code: AuthErrorCode;
  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export const AUTH_TEXT = {
  exists: 'Ya hay una cuenta con este correo. Entra o recupera tu contraseña.',
  google: 'Ya hay una cuenta con este correo de Google. Entra con «Continuar con Google».',
  credentials: 'El correo o la contraseña no son correctos. Si te registraste con Google, entra con «Continuar con Google».',
  tooMany: `Demasiados intentos. Espera ${ATTEMPTS.windowMinutes} minutos y vuelve a intentarlo.`,
  disabled: 'Esta cuenta está desactivada. Habla con quien te invitó a Norte Student.',
  unverified: 'Tu cuenta de Google no tiene el correo verificado.',
  token: 'Este enlace ya no vale: ha caducado o ya se ha usado. Pide otro.',
  email: 'Escribe un correo válido.',
  password: `La contraseña tiene que tener al menos ${PASSWORD.minLength} caracteres.`,
};

export const emailField = z.string().trim().toLowerCase().max(200, AUTH_TEXT.email).pipe(z.email(AUTH_TEXT.email));
export const passwordField = z.string().min(PASSWORD.minLength, AUTH_TEXT.password).max(PASSWORD.maxLength, 'La contraseña es demasiado larga.');
export const nameField = z.string().trim().max(60, 'El nombre es demasiado largo.');

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new AuthError('invalid', result.error.issues[0]?.message ?? 'Revisa los datos.');
  return result.data;
}

// ---------- Utilidades ----------

const encoder = new TextEncoder();
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text), c => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;
const base64url = (bytes: Uint8Array) => toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function sha256(value: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

/** Clave aleatoria de 32 bytes (43 caracteres base64url): sesiones y enlaces. */
export const randomKey = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function pbkdf2(password: string, salt: BufferSource, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

// ---------- Contraseñas ----------

export async function hashPassword(password: string, iterations = PASSWORD.iterations): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2-sha256$${iterations}$${toBase64(salt)}$${toBase64(await pbkdf2(password, salt, iterations))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, rounds, salt, hash] = stored.split('$');
  const iterations = Number(rounds);
  if (kind !== 'pbkdf2-sha256' || !Number.isInteger(iterations) || iterations < 1 || iterations > 100_000 || !salt || !hash) return false;
  try {
    return sameBytes(await pbkdf2(password, fromBase64(salt), iterations), fromBase64(hash));
  } catch {
    return false;
  }
}

/** true si el resumen tiene menos iteraciones que las de ahora (se rehace al entrar). */
export const needsRehash = (stored: string) => Number(stored.split('$')[1]) < PASSWORD.iterations;

// ---------- Usuarios ----------

const toUser = (row: Row): User => ({
  id: row.id,
  email: row.email,
  name: row.name,
  method: row.method,
  emailVerified: !!row.email_verified,
  disabled: !!row.disabled,
  createdAt: row.created_at,
  lastSeen: row.last_seen,
});

const withMethod = (current: string, method: 'google' | 'password') => [...new Set([...current.split(',').filter(Boolean), method])].sort().join(',');

async function row(db: D1Database, sql: string, ...values: string[]): Promise<Row | null> {
  return db
    .prepare('SELECT * FROM users WHERE ' + sql)
    .bind(...values)
    .first<Row>();
}

export async function readUser(db: D1Database, id: string): Promise<User | null> {
  const found = await row(db, 'id = ?', id);
  return found && toUser(found);
}

// ---------- Límite de intentos ----------

export type Limit = [key: string, max: number];

async function blocked(db: D1Database, limits: Limit[], now: Date): Promise<boolean> {
  const since = now.getTime() - ATTEMPTS.windowMinutes * 60_000;
  for (const [key, max] of limits) {
    const count = await db.prepare('SELECT count FROM auth_attempts WHERE key = ? AND window_start > ?').bind(key, since).first<number>('count');
    if ((count ?? 0) >= max) return true;
  }
  return false;
}

async function count(db: D1Database, keys: string[], now: Date): Promise<void> {
  const since = now.getTime() - ATTEMPTS.windowMinutes * 60_000;
  await db.batch(
    keys.map(key =>
      db
        .prepare(
          `INSERT INTO auth_attempts (key, count, window_start) VALUES (?, 1, ?)
ON CONFLICT(key) DO UPDATE SET count = CASE WHEN window_start > ? THEN count + 1 ELSE 1 END, window_start = CASE WHEN window_start > ? THEN window_start ELSE excluded.window_start END`,
        )
        .bind(key, now.getTime(), since, since),
    ),
  );
}

/** Claves de intentos: el correo va resumido (no se guarda el correo tal cual). */
const emailKey = async (email: string) => 'correo:' + (await sha256(email));

/**
 * Para acciones que no son entrar (pedir un enlace…): cuenta un intento con cada clave y dice si
 * alguna ya ha llegado a su tope en la ventana de ATTEMPTS.windowMinutes.
 */
export async function overLimit(db: D1Database, limits: Limit[], now: Date): Promise<boolean> {
  if (await blocked(db, limits, now)) return true;
  await count(
    db,
    limits.map(([key]) => key),
    now,
  );
  return false;
}

/** Clave de límite para un correo, sin guardar el correo tal cual. */
export const limitKey = async (prefix: string, value: string) => prefix + ':' + (await sha256(value));

// ---------- Registro y entrar ----------

export async function register(db: D1Database, input: { email: unknown; password: unknown; name?: unknown }, ip: string, now: Date): Promise<User> {
  const email = parse(emailField, input.email);
  const password = parse(passwordField, input.password);
  const name = parse(nameField, input.name ?? '');
  const limit: Limit = ['registro:' + ip, ATTEMPTS.registerPerIp];
  if (await blocked(db, [limit], now)) throw new AuthError('too-many', AUTH_TEXT.tooMany);
  await count(db, [limit[0]], now);
  const existing = await row(db, 'email = ?', email);
  if (existing) throw existing.password ? new AuthError('exists', AUTH_TEXT.exists) : new AuthError('google', AUTH_TEXT.google);
  const id = 'u-' + crypto.randomUUID();
  const at = now.toISOString();
  try {
    await db
      .prepare(
        "INSERT INTO users (id, email, name, method, password, email_verified, disabled, created_at, last_seen) VALUES (?, ?, ?, 'password', ?, 0, 0, ?, ?)",
      )
      .bind(id, email, name, await hashPassword(password), at, at)
      .run();
  } catch {
    // Dos altas a la vez con el mismo correo: la segunda choca con el índice único.
    throw new AuthError('exists', AUTH_TEXT.exists);
  }
  return (await readUser(db, id))!;
}

export async function login(db: D1Database, input: { email: unknown; password: unknown }, ip: string, now: Date): Promise<User> {
  const email = parse(emailField, input.email);
  const password = typeof input.password === 'string' ? input.password.slice(0, PASSWORD.maxLength) : '';
  const byEmail = await emailKey(email);
  const limits: Limit[] = [
    [byEmail, ATTEMPTS.perEmail],
    ['ip:' + ip, ATTEMPTS.perIp],
  ];
  if (await blocked(db, limits, now)) throw new AuthError('too-many', AUTH_TEXT.tooMany);
  const found = await row(db, 'email = ?', email);
  if (!found?.password || !(await verifyPassword(password, found.password))) {
    await count(
      db,
      limits.map(([key]) => key),
      now,
    );
    throw new AuthError('credentials', AUTH_TEXT.credentials);
  }
  if (found.disabled) throw new AuthError('disabled', AUTH_TEXT.disabled);
  await db.prepare('DELETE FROM auth_attempts WHERE key = ?').bind(byEmail).run();
  const rehash = needsRehash(found.password) ? await hashPassword(password) : found.password;
  await db.prepare('UPDATE users SET last_seen = ?, password = ? WHERE id = ?').bind(now.toISOString(), rehash, found.id).run();
  return (await readUser(db, found.id))!;
}

/**
 * Entrar con Google (con el scope «profile» llega el nombre).
 * 1. Cuenta de Google conocida (o de antes de la tabla users: su id es el sub) → la misma.
 * 2. Cuenta con contraseña con ese correo verificado → la misma, ahora también con Google.
 * 3. Cuenta con contraseña sin verificar → Google demuestra que el correo es suyo: la cuenta
 *    pasa a ser de Google, la contraseña deja de valer y se cierran sus sesiones.
 * 4. Si no, una cuenta nueva con el sub como id.
 */
export async function googleSignIn(db: D1Database, google: { sub: string; email: string; name?: string; emailVerified: boolean }, now: Date): Promise<User> {
  if (!google.emailVerified) throw new AuthError('unverified', AUTH_TEXT.unverified);
  const email = parse(emailField, google.email);
  const name = (google.name ?? '').trim().slice(0, 60);
  const at = now.toISOString();
  const known = await row(db, 'google_sub = ? OR id = ?', google.sub, google.sub);
  if (known) {
    // Si su correo de Google ha cambiado y ya lo tiene otra cuenta, se queda el de antes.
    const taken = known.email !== email && (await row(db, 'email = ? AND id <> ?', email, known.id));
    await db
      .prepare(
        "UPDATE users SET email = ?, name = CASE WHEN name = '' THEN ? ELSE name END, google_sub = ?, method = ?, email_verified = 1, last_seen = ? WHERE id = ?",
      )
      .bind(taken ? known.email : email, name, google.sub, withMethod(known.method, 'google'), at, known.id)
      .run();
    return (await readUser(db, known.id))!;
  }
  const byEmail = await row(db, 'email = ?', email);
  if (byEmail?.email_verified) {
    await db
      .prepare("UPDATE users SET google_sub = ?, method = ?, name = CASE WHEN name = '' THEN ? ELSE name END, last_seen = ? WHERE id = ?")
      .bind(google.sub, withMethod(byEmail.method, 'google'), name, at, byEmail.id)
      .run();
    return (await readUser(db, byEmail.id))!;
  }
  if (byEmail) {
    await db.batch([
      db
        .prepare("UPDATE users SET google_sub = ?, method = 'google', password = '', email_verified = 1, last_seen = ? WHERE id = ?")
        .bind(google.sub, at, byEmail.id),
      db.prepare('DELETE FROM sessions WHERE account = ?').bind(byEmail.id),
      db.prepare('DELETE FROM auth_tokens WHERE user_id = ?').bind(byEmail.id),
    ]);
    return (await readUser(db, byEmail.id))!;
  }
  await db
    .prepare(
      "INSERT INTO users (id, email, name, method, google_sub, password, email_verified, disabled, created_at, last_seen) VALUES (?, ?, ?, 'google', ?, '', 1, 0, ?, ?)",
    )
    .bind(google.sub, email, name, google.sub, at, at)
    .run();
  return (await readUser(db, google.sub))!;
}

// ---------- Sesiones ----------

/** Crea una sesión y devuelve la clave de la cookie (en D1 solo queda su resumen). */
export async function createSession(db: D1Database, account: string, now: Date): Promise<string> {
  const key = randomKey();
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires <= ?').bind(now.getTime()),
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(await sha256(key), account, now.getTime() + SESSION_DAYS * 86_400_000),
  ]);
  return key;
}

/** La cuenta de la cookie, si la sesión vale y la cuenta no está desactivada (las de antes de users valen). */
export async function sessionAccount(db: D1Database, key: string, now: Date): Promise<string | null> {
  if (!key) return null;
  return db
    .prepare('SELECT s.account FROM sessions s LEFT JOIN users u ON u.id = s.account WHERE s.digest = ? AND s.expires > ? AND COALESCE(u.disabled, 0) = 0')
    .bind(await sha256(key), now.getTime())
    .first<string>('account');
}

/** Apunta el último acceso (como mucho cada TOUCH_MINUTES). true si lo ha apuntado. */
export async function touchUser(db: D1Database, id: string, now: Date): Promise<boolean> {
  const result = await db
    .prepare('UPDATE users SET last_seen = ? WHERE id = ? AND last_seen < ?')
    .bind(now.toISOString(), id, new Date(now.getTime() - TOUCH_MINUTES * 60_000).toISOString())
    .run();
  return (result.meta.changes ?? 0) > 0;
}

// ---------- Enlaces de un solo uso ----------

export async function createToken(db: D1Database, userId: string, purpose: 'verify' | 'reset', now: Date): Promise<string> {
  const token = randomKey();
  await db.batch([
    db.prepare('DELETE FROM auth_tokens WHERE expires <= ?').bind(now.getTime()),
    db
      .prepare('INSERT INTO auth_tokens (digest, user_id, purpose, expires) VALUES (?, ?, ?, ?)')
      .bind(await sha256(token), userId, purpose, now.getTime() + TOKEN_HOURS[purpose] * 3_600_000),
  ]);
  return token;
}

/** Gasta el enlace (un solo uso) y devuelve de quién es, o null si no vale. */
async function useToken(db: D1Database, token: string, purpose: 'verify' | 'reset', now: Date): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return db
    .prepare('DELETE FROM auth_tokens WHERE digest = ? AND purpose = ? AND expires > ? RETURNING user_id')
    .bind(await sha256(token), purpose, now.getTime())
    .first<string>('user_id');
}

/** Cambia la contraseña con un enlace de restablecer. Cierra todas las sesiones de la cuenta. */
export async function resetPassword(db: D1Database, token: string, password: unknown, now: Date): Promise<User> {
  const valid = parse(passwordField, password);
  const id = await useToken(db, token, 'reset', now);
  const user = id && (await row(db, 'id = ?', id));
  if (!user) throw new AuthError('token', AUTH_TEXT.token);
  await db.batch([
    db.prepare('UPDATE users SET password = ?, method = ? WHERE id = ?').bind(await hashPassword(valid), withMethod(user.method, 'password'), user.id),
    db.prepare('DELETE FROM sessions WHERE account = ?').bind(user.id),
    db.prepare('DELETE FROM auth_attempts WHERE key = ?').bind(await emailKey(user.email)),
  ]);
  return (await readUser(db, user.id))!;
}

export async function verifyEmail(db: D1Database, token: string, now: Date): Promise<User | null> {
  const id = await useToken(db, token, 'verify', now);
  if (!id) return null;
  await db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').bind(id).run();
  return readUser(db, id);
}

// ---------- Administración ----------

/** Solo los correos del secreto ADMIN_EMAILS (separados por comas) y con el correo verificado. */
export function isAdmin(user: Pick<User, 'email' | 'emailVerified'> | null, adminEmails: string | undefined): boolean {
  if (!user?.emailVerified || !user.email) return false;
  const list = (adminEmails ?? '')
    .split(',')
    .map(email => email.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(user.email.toLowerCase());
}
