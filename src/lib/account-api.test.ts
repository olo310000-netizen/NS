import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACCOUNT_TEXT, handleAccount, handleAuth, handleVerify, type AccountDeps } from './account-api.ts';
import { createToken, googleSignIn, register, sessionAccount } from './accounts.ts';
import type { Mail } from './mail.ts';
import { migrate } from './migrations.ts';
import { schemaSql, testDb } from './test-d1.ts';

const ORIGIN = 'https://norte.test';
const NOW = new Date('2027-02-01T10:00:00Z');

async function setup(withMail = true) {
  const db = testDb();
  await migrate(db, schemaSql());
  const sent: Mail[] = [];
  const pending: Promise<unknown>[] = [];
  const deps: AccountDeps = {
    db,
    now: () => NOW,
    mail: withMail ? async mail => void sent.push(mail) : null,
    waitUntil: promise => pending.push(promise),
    adminEmails: 'profe@gmail.com',
  };
  return { db, deps, sent, settled: () => Promise.all(pending) };
}

const post = (path: string, body: unknown, origin = ORIGIN) =>
  new Request(ORIGIN + path, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.5' },
    body: JSON.stringify(body),
  });
const cookieKey = (response: Response) => /__Host-norte-session=([^;]+)/.exec(response.headers.get('set-cookie') ?? '')?.[1] ?? '';
const linkIn = (mail: Mail) => /https:\/\/norte\.test\/\S+/.exec(mail.text)?.[0] ?? '';

test('crear cuenta: abre la sesión con una cookie segura y manda el correo para verificar', async () => {
  const { db, deps, sent, settled } = await setup();
  const response = await handleAuth(post('/api/auth', { action: 'register', email: 'Ana@Example.com', password: 'una-clave-larga', name: 'Ana' }), deps);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, verify: true });
  const cookie = response.headers.get('set-cookie') ?? '';
  assert.match(cookie, /^__Host-norte-session=[A-Za-z0-9_-]{43}; Secure; HttpOnly; SameSite=Lax; Path=\/; Max-Age=604800$/);
  const account = await sessionAccount(db, cookieKey(response), NOW);
  assert.ok(account?.startsWith('u-'));
  await settled();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'ana@example.com');
  assert.match(linkIn(sent[0]), /^https:\/\/norte\.test\/auth\/verificar\?token=[A-Za-z0-9_-]{43}$/);
  // El enlace del correo verifica la cuenta.
  const verified = await handleVerify(new URL(linkIn(sent[0])), deps);
  assert.equal(verified.status, 302);
  assert.equal(verified.headers.get('location'), '/?correo=verificado');
  const again = await handleVerify(new URL(linkIn(sent[0])), deps);
  assert.equal(again.headers.get('location'), '/entrar?enlace=caducado');
});

test('crear cuenta sin servicio de correo: entra igual y no se manda nada', async () => {
  const { deps } = await setup(false);
  const response = await handleAuth(post('/api/auth', { action: 'register', email: 'ana@example.com', password: 'una-clave-larga', name: 'Ana' }), deps);
  assert.deepEqual(await response.json(), { ok: true, verify: false });
  assert.ok(cookieKey(response));
});

test('entrar: errores claros en español, sin cookie, y límite de intentos con 429', async () => {
  const { db, deps } = await setup();
  await register(db, { email: 'ana@example.com', password: 'una-clave-larga', name: 'Ana' }, '1.1.1.1', NOW);
  const ok = await handleAuth(post('/api/auth', { action: 'login', email: 'ana@example.com', password: 'una-clave-larga' }), deps);
  assert.equal(ok.status, 200);
  assert.ok(cookieKey(ok));
  const wrong = await handleAuth(post('/api/auth', { action: 'login', email: 'ana@example.com', password: 'mala' }), deps);
  assert.equal(wrong.status, 400);
  assert.match(((await wrong.json()) as { error: string }).error, /no son correctos/);
  assert.equal(wrong.headers.get('set-cookie'), null);
  for (let i = 0; i < 5; i++) await handleAuth(post('/api/auth', { action: 'login', email: 'ana@example.com', password: 'mala' }), deps);
  const blocked = await handleAuth(post('/api/auth', { action: 'login', email: 'ana@example.com', password: 'una-clave-larga' }), deps);
  assert.equal(blocked.status, 429);
  assert.match(((await blocked.json()) as { error: string }).error, /Demasiados intentos/);
});

test('peticiones de otro origen, sin JSON o con datos de más: no', async () => {
  const { deps } = await setup();
  assert.equal((await handleAuth(post('/api/auth', { action: 'login', email: 'a@b.es', password: 'x' }, 'https://malo.test'), deps)).status, 403);
  assert.equal((await handleAuth(new Request(ORIGIN + '/api/auth', { method: 'POST', headers: { origin: ORIGIN }, body: 'no es json' }), deps)).status, 400);
  assert.equal((await handleAuth(post('/api/auth', { action: 'login', email: 'a@b.es', password: 'x'.repeat(9000) }), deps)).status, 413);
  assert.equal((await handleAuth(post('/api/auth', { action: 'borrar_todo' }), deps)).status, 400);
  assert.equal((await handleAuth(new Request(ORIGIN + '/api/auth'), deps)).status, 405);
});

test('he olvidado mi contraseña: manda el enlace solo si existe la cuenta, sin decir si existe', async () => {
  const { db, deps, sent, settled } = await setup();
  await register(db, { email: 'ana@example.com', password: 'una-clave-larga', name: 'Ana' }, '1.1.1.1', NOW);
  const known = await handleAuth(post('/api/auth', { action: 'forgot', email: 'ana@example.com' }), deps);
  const unknown = await handleAuth(post('/api/auth', { action: 'forgot', email: 'nadie@example.com' }), deps);
  assert.deepEqual(await known.json(), await unknown.json());
  await settled();
  assert.equal(sent.length, 1);
  const link = new URL(linkIn(sent[0]));
  assert.equal(link.pathname, '/restablecer');
  const token = link.searchParams.get('token');
  const reset = await handleAuth(post('/api/auth', { action: 'reset', token, password: 'clave-nueva-larga' }), deps);
  assert.equal(reset.status, 200);
  assert.ok(cookieKey(reset), 'entra con la nueva');
  const old = await handleAuth(post('/api/auth', { action: 'login', email: 'ana@example.com', password: 'una-clave-larga' }), deps);
  assert.equal(old.status, 400);
});

test('he olvidado mi contraseña sin servicio de correo: dice que lo pida a quien le invitó', async () => {
  const { deps } = await setup(false);
  const response = await handleAuth(post('/api/auth', { action: 'forgot', email: 'ana@example.com' }), deps);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: ACCOUNT_TEXT.noMail, noMail: true });
});

test('mi cuenta: datos, si es administrador y en qué paso de la bienvenida está', async () => {
  const { db, deps } = await setup();
  const profe = await googleSignIn(db, { sub: '77', email: 'profe@gmail.com', name: 'Profe', emailVerified: true }, NOW);
  const get = () => handleAccount(new Request(ORIGIN + '/api/account'), profe.id, deps).then(r => r.json() as Promise<any>);
  assert.deepEqual(await get(), { email: 'profe@gmail.com', name: 'Profe', method: 'google', emailVerified: true, admin: true, welcome: 'data', mail: true });
  const name = await handleAccount(post('/api/account', { action: 'name', name: '  Marta ' }), profe.id, deps);
  assert.equal(name.status, 200);
  await handleAccount(post('/api/account', { action: 'welcome', step: 'guide' }), profe.id, deps);
  assert.deepEqual([(await get()).name, (await get()).welcome], ['Marta', 'guide']);
  await handleAccount(post('/api/account', { action: 'welcome', step: 'done' }), profe.id, deps);
  assert.equal((await get()).welcome, 'done');
  assert.equal((await handleAccount(post('/api/account', { action: 'welcome', step: 'otro' }), profe.id, deps)).status, 400);
});

test('quien ya usaba la app (tiene modalidad) no ve la bienvenida; sin fila en users, datos vacíos', async () => {
  const { db, deps } = await setup();
  await db.prepare("INSERT INTO settings (user_id, key, value) VALUES ('viejo', 'bach_track', 'ciencias')").run();
  const response = await handleAccount(new Request(ORIGIN + '/api/account'), 'viejo', deps);
  assert.deepEqual(await response.json(), { email: '', name: '', method: '', emailVerified: false, admin: false, welcome: 'done', mail: true });
});

test('volver a mandar el correo de verificar', async () => {
  const { db, deps, sent, settled } = await setup();
  const ana = await register(db, { email: 'ana@example.com', password: 'una-clave-larga', name: 'Ana' }, '1.1.1.1', NOW);
  const response = await handleAccount(post('/api/account', { action: 'verify_again' }), ana.id, deps);
  assert.deepEqual(await response.json(), { ok: true });
  await settled();
  assert.equal(sent.length, 1);
  await handleVerify(new URL(linkIn(sent[0])), deps);
  const done = await handleAccount(post('/api/account', { action: 'verify_again' }), ana.id, deps);
  assert.equal(done.status, 400, 'ya está verificado');
  // Un enlace de restablecer no verifica.
  const reset = await createToken(db, ana.id, 'reset', NOW);
  assert.equal((await handleVerify(new URL(ORIGIN + '/auth/verificar?token=' + reset), deps)).headers.get('location'), '/entrar?enlace=caducado');
});
