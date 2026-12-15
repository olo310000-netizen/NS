import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ATTEMPTS,
  AuthError,
  PASSWORD,
  createSession,
  createToken,
  googleSignIn,
  hashPassword,
  isAdmin,
  login,
  needsRehash,
  readUser,
  register,
  resetPassword,
  sessionAccount,
  sha256,
  touchUser,
  verifyEmail,
  verifyPassword,
} from './accounts.ts';
import { migrate } from './migrations.ts';
import { schemaSql, testDb } from './test-d1.ts';

const NOW = new Date('2027-02-01T10:00:00Z');
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const IP = '203.0.113.5';

async function db() {
  const d = testDb();
  await migrate(d, schemaSql());
  return d;
}

const code = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AuthError) return error.code;
    throw error;
  }
  return 'ok';
};

test('contraseñas con PBKDF2: sal distinta cada vez, se comprueban y guardan sus iteraciones', async () => {
  const one = await hashPassword('caballo-bateria-grapa', 1000);
  const two = await hashPassword('caballo-bateria-grapa', 1000);
  assert.match(one, /^pbkdf2-sha256\$1000\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  assert.notEqual(one, two);
  assert.equal(await verifyPassword('caballo-bateria-grapa', one), true);
  assert.equal(await verifyPassword('caballo-bateria-grap', one), false);
  assert.equal(await verifyPassword('lo que sea', ''), false);
  assert.equal(await verifyPassword('lo que sea', 'basura'), false);
  assert.equal(needsRehash(one), true, 'menos iteraciones que las de ahora');
  assert.equal(needsRehash(await hashPassword('x'.repeat(8))), false);
  assert.ok(PASSWORD.iterations >= 50_000);
});

test('registro con correo y contraseña: correo en minúsculas, sin verificar y con su sesión', async () => {
  const d = await db();
  const user = await register(d, { email: '  Ana.Lopez@Example.COM ', password: 'una-clave-larga', name: ' Ana ' }, IP, NOW);
  assert.equal(user.email, 'ana.lopez@example.com');
  assert.equal(user.name, 'Ana');
  assert.equal(user.method, 'password');
  assert.equal(user.emailVerified, false);
  assert.ok(user.id.startsWith('u-'));
  const stored = await d.prepare('SELECT password FROM users WHERE id = ?').bind(user.id).first<string>('password');
  assert.match(stored ?? '', /^pbkdf2-sha256\$/);
  assert.ok(!stored?.includes('una-clave-larga'));
  assert.equal(await code(register(d, { email: 'ana.lopez@example.com', password: 'otra-clave-larga', name: 'Otra' }, IP, NOW)), 'exists');
  assert.equal(await code(register(d, { email: 'no-es-un-correo', password: 'una-clave-larga', name: 'X' }, IP, NOW)), 'invalid');
  assert.equal(await code(register(d, { email: 'b@example.com', password: 'corta', name: 'X' }, IP, NOW)), 'invalid');
});

test('si el correo ya es de una cuenta de Google, el registro lo dice', async () => {
  const d = await db();
  await googleSignIn(d, { sub: '1234', email: 'luis@gmail.com', name: 'Luis', emailVerified: true }, NOW);
  assert.equal(await code(register(d, { email: 'luis@gmail.com', password: 'una-clave-larga', name: 'Luis' }, IP, NOW)), 'google');
});

test('entrar: la contraseña buena entra; la mala, el mismo mensaje que un correo que no existe', async () => {
  const d = await db();
  const ana = await register(d, { email: 'ana@example.com', password: 'una-clave-larga', name: 'Ana' }, IP, NOW);
  const back = await login(d, { email: 'ANA@example.com', password: 'una-clave-larga' }, IP, later(1));
  assert.equal(back.id, ana.id);
  assert.equal(back.lastSeen, later(1).toISOString());
  const wrong = await login(d, { email: 'ana@example.com', password: 'otra-clave' }, IP, NOW).catch(error => error);
  const nobody = await login(d, { email: 'nadie@example.com', password: 'otra-clave' }, IP, NOW).catch(error => error);
  assert.equal(wrong.code, 'credentials');
  assert.equal(wrong.message, nobody.message);
});

test('límite de intentos: tras 5 fallos con un correo, ni la buena entra durante 15 minutos', async () => {
  const d = await db();
  await register(d, { email: 'ana@example.com', password: 'una-clave-larga', name: 'Ana' }, IP, NOW);
  for (let i = 0; i < ATTEMPTS.perEmail; i++) assert.equal(await code(login(d, { email: 'ana@example.com', password: 'mala-' + i }, IP, NOW)), 'credentials');
  assert.equal(await code(login(d, { email: 'ana@example.com', password: 'una-clave-larga' }, '198.51.100.7', later(1))), 'too-many');
  assert.equal(await code(login(d, { email: 'ana@example.com', password: 'una-clave-larga' }, IP, later(ATTEMPTS.windowMinutes + 1))), 'ok');
});

test('límite de intentos por dirección IP, aunque cambie el correo', async () => {
  const d = await db();
  for (let i = 0; i < ATTEMPTS.perIp; i++) await code(login(d, { email: `x${i}@example.com`, password: 'mala-clave' }, IP, NOW));
  assert.equal(await code(login(d, { email: 'otro@example.com', password: 'mala-clave' }, IP, later(1))), 'too-many');
  assert.equal(await code(login(d, { email: 'otro@example.com', password: 'mala-clave' }, '198.51.100.7', later(1))), 'credentials');
});

test('una cuenta desactivada no entra ni conserva su sesión', async () => {
  const d = await db();
  const ana = await register(d, { email: 'ana@example.com', password: 'una-clave-larga', name: 'Ana' }, IP, NOW);
  const key = await createSession(d, ana.id, NOW);
  assert.equal(await sessionAccount(d, key, NOW), ana.id);
  await d.prepare('UPDATE users SET disabled = 1 WHERE id = ?').bind(ana.id).run();
  assert.equal(await sessionAccount(d, key, NOW), null);
  assert.equal(await code(login(d, { email: 'ana@example.com', password: 'una-clave-larga' }, IP, NOW)), 'disabled');
});

test('las sesiones de antes de la tabla users (cuentas de Google) siguen valiendo', async () => {
  const d = await db();
  await d
    .prepare('INSERT INTO sessions VALUES (?, ?, ?)')
    .bind(await sha256('cookie-vieja'), '1234', NOW.getTime() + 60_000)
    .run();
  assert.equal(await sessionAccount(d, 'cookie-vieja', NOW), '1234');
  assert.equal(await sessionAccount(d, 'cookie-vieja', later(2)), null, 'caducada');
});

test('Google: alta en el primer acceso con el id de siempre (sub), nombre y último acceso', async () => {
  const d = await db();
  // Datos de antes de que existiera la tabla users, guardados con el sub de Google.
  await d.prepare("INSERT INTO settings (user_id, key, value) VALUES ('1234', 'course', '2')").run();
  const luis = await googleSignIn(d, { sub: '1234', email: 'Luis@Gmail.com', name: 'Luis García', emailVerified: true }, NOW);
  assert.deepEqual(
    { id: luis.id, email: luis.email, name: luis.name, method: luis.method, verified: luis.emailVerified },
    { id: '1234', email: 'luis@gmail.com', name: 'Luis García', method: 'google', verified: true },
  );
  assert.equal(luis.createdAt, NOW.toISOString());
  // Si el alumno ha cambiado su nombre en la app, Google no lo pisa.
  await d.prepare("UPDATE users SET name = 'Luisito' WHERE id = '1234'").run();
  const again = await googleSignIn(d, { sub: '1234', email: 'luis@gmail.com', name: 'Luis García', emailVerified: true }, later(60));
  assert.equal(again.name, 'Luisito');
  assert.equal(again.lastSeen, later(60).toISOString());
  assert.equal(again.createdAt, NOW.toISOString());
});

test('Google con el correo de una cuenta con contraseña verificada: es la misma cuenta', async () => {
  const d = await db();
  const ana = await register(d, { email: 'ana@gmail.com', password: 'una-clave-larga', name: 'Ana' }, IP, NOW);
  await verifyEmail(d, await createToken(d, ana.id, 'verify', NOW), NOW);
  const same = await googleSignIn(d, { sub: '999', email: 'ana@gmail.com', name: 'Ana G', emailVerified: true }, NOW);
  assert.equal(same.id, ana.id);
  assert.equal(same.method, 'google,password');
  assert.equal((await login(d, { email: 'ana@gmail.com', password: 'una-clave-larga' }, IP, NOW)).id, ana.id);
});

test('Google con el correo de una cuenta sin verificar: Google demuestra el correo y la contraseña deja de valer', async () => {
  const d = await db();
  // Alguien registró el correo de Ana con su propia contraseña.
  const fake = await register(d, { email: 'ana@gmail.com', password: 'clave-del-intruso', name: 'Ana' }, IP, NOW);
  const key = await createSession(d, fake.id, NOW);
  const ana = await googleSignIn(d, { sub: '999', email: 'ana@gmail.com', name: 'Ana', emailVerified: true }, NOW);
  assert.equal(ana.id, fake.id);
  assert.equal(ana.method, 'google');
  assert.equal(ana.emailVerified, true);
  assert.equal(await sessionAccount(d, key, NOW), null, 'se cierran sus sesiones');
  assert.equal(await code(login(d, { email: 'ana@gmail.com', password: 'clave-del-intruso' }, IP, NOW)), 'credentials');
});

test('Google sin correo verificado no entra', async () => {
  const d = await db();
  assert.equal(await code(googleSignIn(d, { sub: '1', email: 'a@gmail.com', name: 'A', emailVerified: false }, NOW)), 'unverified');
});

test('restablecer la contraseña con un enlace de un solo uso que caduca; cierra las sesiones', async () => {
  const d = await db();
  const ana = await register(d, { email: 'ana@example.com', password: 'una-clave-larga', name: 'Ana' }, IP, NOW);
  const key = await createSession(d, ana.id, NOW);
  const token = await createToken(d, ana.id, 'reset', NOW);
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  const stored = await d.prepare('SELECT digest FROM auth_tokens').first<string>('digest');
  assert.notEqual(stored, token, 'solo se guarda el resumen');
  assert.equal(await code(resetPassword(d, token, 'corta', NOW)), 'invalid');
  await resetPassword(d, token, 'nueva-clave-larga', later(5));
  assert.equal(await sessionAccount(d, key, later(5)), null);
  assert.equal((await login(d, { email: 'ana@example.com', password: 'nueva-clave-larga' }, IP, later(6))).id, ana.id);
  assert.equal(await code(resetPassword(d, token, 'otra-clave-larga', later(7))), 'token');
  const old = await createToken(d, ana.id, 'reset', NOW);
  assert.equal(await code(resetPassword(d, old, 'otra-clave-larga', later(25 * 60))), 'token', 'caducado');
  // Un enlace de verificar no sirve para cambiar la contraseña.
  const verify = await createToken(d, ana.id, 'verify', NOW);
  assert.equal(await code(resetPassword(d, verify, 'otra-clave-larga', NOW)), 'token');
});

test('verificar el correo', async () => {
  const d = await db();
  const ana = await register(d, { email: 'ana@example.com', password: 'una-clave-larga', name: 'Ana' }, IP, NOW);
  const token = await createToken(d, ana.id, 'verify', NOW);
  assert.equal((await verifyEmail(d, token, NOW))?.emailVerified, true);
  assert.equal(await verifyEmail(d, token, NOW), null, 'un solo uso');
  assert.equal(await verifyEmail(d, 'inventado', NOW), null);
});

test('último acceso: se apunta como mucho cada 10 minutos', async () => {
  const d = await db();
  const ana = await register(d, { email: 'ana@example.com', password: 'una-clave-larga', name: 'Ana' }, IP, NOW);
  assert.equal(await touchUser(d, ana.id, later(5)), false);
  assert.equal(await touchUser(d, ana.id, later(11)), true);
  assert.equal((await readUser(d, ana.id))?.lastSeen, later(11).toISOString());
});

test('administradores: solo los correos de ADMIN_EMAILS y con el correo verificado', async () => {
  const d = await db();
  const ana = await register(d, { email: 'ana@example.com', password: 'una-clave-larga', name: 'Ana' }, IP, NOW);
  const luis = await googleSignIn(d, { sub: '1', email: 'luis@gmail.com', name: 'Luis', emailVerified: true }, NOW);
  const list = ' Luis@gmail.com, ana@example.com ';
  assert.equal(isAdmin(luis, list), true);
  assert.equal(isAdmin(ana, list), false, 'sin verificar no');
  assert.equal(isAdmin(luis, ''), false);
  assert.equal(isAdmin(luis, undefined), false);
  assert.equal(isAdmin(null, list), false);
});
