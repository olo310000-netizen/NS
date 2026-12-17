import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADMIN_TEXT, handleAdmin, type AdminDeps } from './admin.ts';
import { createSession, googleSignIn, login, register, sessionAccount } from './accounts.ts';
import { readLimits } from './ai/limits.ts';
import { migrate } from './migrations.ts';
import { schemaSql, testDb } from './test-d1.ts';

const ORIGIN = 'https://norte.test';
const NOW = new Date('2027-02-10T10:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

async function setup() {
  const db = testDb();
  await migrate(db, schemaSql());
  const profe = await googleSignIn(db, { sub: '77', email: 'profe@gmail.com', name: 'Profe', emailVerified: true }, daysAgo(40));
  const ana = await register(db, { email: 'ana@example.com', password: 'una-clave-larga', name: 'Ana' }, '1.1.1.1', daysAgo(2));
  const luis = await googleSignIn(db, { sub: '88', email: 'luis@gmail.com', name: 'Luis', emailVerified: true }, daysAgo(20));
  const run = (sql: string, ...values: (string | number)[]) =>
    db
      .prepare(sql)
      .bind(...values)
      .run();
  await run("INSERT INTO settings (user_id, key, value) VALUES (?, 'course', '2')", ana.id);
  await run("INSERT INTO ai_usage (user_id, day, messages, neurons, photos) VALUES (?, '2027-02-10', 4, 30, 1)", ana.id);
  await run("INSERT INTO ai_usage (user_id, day, messages, neurons, photos) VALUES ('*', '2027-02-10', 4, 30, 1)");
  await run(
    "INSERT INTO entries (id, user_id, title, subject, date, kind, updated_at) VALUES ('e1', ?, 'Examen secreto de Ana', 'fisica', '2027-02-11', 'exam', '2027-02-01')",
    ana.id,
  );
  await run(
    "INSERT INTO ai_conversations (user_id, id, title, created_at, updated_at) VALUES (?, 'c1', 'Mi duda privada', '2027-02-09', '2027-02-09')",
    ana.id,
  );
  await run("INSERT INTO settings (user_id, key, value) VALUES ('antiguo', 'bach_track', 'ciencias')");
  const deps: AdminDeps = { db, now: () => NOW, env: { ADMIN_EMAILS: 'profe@gmail.com', GOOGLE_CLIENT_ID: 'valor-secreto-123' } };
  return { db, deps, profe, ana, luis };
}

const get = (query = '') => new Request(ORIGIN + '/api/admin' + query);
const post = (body: unknown) => new Request(ORIGIN + '/api/admin', { method: 'POST', headers: { origin: ORIGIN }, body: JSON.stringify(body) });

test('solo entra quien está en ADMIN_EMAILS con el correo verificado', async () => {
  const { deps, ana, luis, profe } = await setup();
  assert.equal((await handleAdmin(get(), luis.id, deps)).status, 403);
  assert.equal((await handleAdmin(get(), ana.id, { ...deps, env: { ADMIN_EMAILS: 'ana@example.com' } })).status, 403, 'sin verificar no');
  const noSecret = await handleAdmin(get(), profe.id, { ...deps, env: {} });
  assert.equal(noSecret.status, 503);
  assert.match(((await noSecret.json()) as { error: string }).error, /ADMIN_EMAILS/);
  assert.equal((await handleAdmin(get(), profe.id, deps)).status, 200);
});

test('resumen: usuarios, altas por día, activos, uso de la IA de hoy, límites y secretos', async () => {
  const { deps, profe } = await setup();
  const data: any = await (await handleAdmin(get(), profe.id, deps)).json();
  assert.deepEqual(data.users, { total: 3, active7: 1, active30: 2, google: 2, password: 1, unverified: 1, disabled: 0, legacy: 1 });
  assert.equal(data.signups.length, 30);
  assert.deepEqual(data.signups.at(-3), { day: '2027-02-08', count: 1 });
  assert.equal(
    data.signups.reduce((sum: number, d: { count: number }) => sum + d.count, 0),
    2,
    'en los últimos 30 días',
  );
  assert.deepEqual(data.aiToday, { day: '2027-02-10', questions: 4, photos: 1, neurons: 30 });
  assert.equal(data.limits.studentDailyMessages, 50);
  assert.deepEqual(
    data.secrets.find((s: { name: string }) => s.name === 'GOOGLE_CLIENT_ID'),
    { name: 'GOOGLE_CLIENT_ID', purpose: 'Entrar con Google', set: true, optional: false },
  );
  assert.ok(data.transcription.total);
  assert.equal(JSON.stringify(data).includes('valor-secreto'), false, 'nunca el valor de un secreto');
});

test('lista de usuarios: solo números de uso, nunca el contenido', async () => {
  const { deps, profe } = await setup();
  const data: any = await (await handleAdmin(get('?lista=1'), profe.id, deps)).json();
  assert.equal(data.total, 3);
  assert.deepEqual(
    data.users.map((u: { email: string }) => u.email),
    ['ana@example.com', 'luis@gmail.com', 'profe@gmail.com'],
    'los más nuevos primero',
  );
  const ana = data.users[0];
  assert.deepEqual(ana.usage, { aiToday: 4, ai30: 4, photos30: 1, entries: 1, exercises: 0, grades: 0, focusMinutes: 0, conversations: 1 });
  assert.equal(ana.course, '2');
  assert.equal(ana.emailVerified, false);
  const text = JSON.stringify(data);
  assert.ok(!text.includes('Examen secreto') && !text.includes('duda privada') && !text.includes('pbkdf2'));
  const found: any = await (await handleAdmin(get('?lista=1&q=LUIS'), profe.id, deps)).json();
  assert.deepEqual(
    found.users.map((u: { name: string }) => u.name),
    ['Luis'],
  );
});

test('desactivar y volver a activar una cuenta', async () => {
  const { db, deps, profe, ana } = await setup();
  const key = await createSession(db, ana.id, NOW);
  assert.equal((await handleAdmin(post({ action: 'disable', id: ana.id, disabled: true }), profe.id, deps)).status, 200);
  assert.equal(await sessionAccount(db, key, NOW), null);
  await assert.rejects(login(db, { email: 'ana@example.com', password: 'una-clave-larga' }, '1.1.1.1', NOW));
  await handleAdmin(post({ action: 'disable', id: ana.id, disabled: false }), profe.id, deps);
  assert.equal((await login(db, { email: 'ana@example.com', password: 'una-clave-larga' }, '1.1.1.1', NOW)).id, ana.id);
  const self = await handleAdmin(post({ action: 'disable', id: profe.id, disabled: true }), profe.id, deps);
  assert.equal(self.status, 400);
});

test('borrar una cuenta: hay que escribir su correo; se borra todo lo suyo', async () => {
  const { db, deps, profe, ana } = await setup();
  const wrong = await handleAdmin(post({ action: 'delete', id: ana.id, confirm: 'otra@example.com' }), profe.id, deps);
  assert.equal(wrong.status, 400);
  assert.equal(((await wrong.json()) as { error: string }).error, ADMIN_TEXT.confirm);
  const done = await handleAdmin(post({ action: 'delete', id: ana.id, confirm: 'ANA@example.com' }), profe.id, deps);
  assert.equal(done.status, 200);
  for (const table of ['users', 'entries', 'ai_conversations', 'settings']) {
    const column = table === 'users' ? 'id' : 'user_id';
    assert.equal(await db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`).bind(ana.id).first<number>('n'), 0, table);
  }
  assert.equal(await db.prepare("SELECT messages FROM ai_usage WHERE user_id = '*'").first<number>('messages'), 4, 'el total de la app se queda');
  assert.equal((await handleAdmin(post({ action: 'delete', id: profe.id, confirm: 'profe@gmail.com' }), profe.id, deps)).status, 400, 'la propia no');
});

test('enlace para cambiar la contraseña: lo da el administrador y vale una vez', async () => {
  const { deps, profe, ana } = await setup();
  const response = await handleAdmin(post({ action: 'reset_link', id: ana.id }), profe.id, deps);
  const { link } = (await response.json()) as { link: string };
  assert.match(link, /^https:\/\/norte\.test\/restablecer\?token=[A-Za-z0-9_-]{43}$/);
  assert.equal((await handleAdmin(post({ action: 'reset_link', id: 'no-existe' }), profe.id, deps)).status, 404);
});

test('límites de la IA editables desde /admin, con topes', async () => {
  const { db, deps, profe } = await setup();
  const saved = await handleAdmin(post({ action: 'limits', limits: { studentDailyMessages: 30, photoDailyLimit: 5 } }), profe.id, deps);
  assert.equal(saved.status, 200);
  assert.equal((await readLimits(db)).studentDailyMessages, 30);
  assert.equal((await handleAdmin(post({ action: 'limits', limits: { studentDailyMessages: -3 } }), profe.id, deps)).status, 400);
  assert.equal((await handleAdmin(post({ action: 'limits', limits: { reserveNeurons: 1 } }), profe.id, deps)).status, 400);
});

test('POST de otro origen: no', async () => {
  const { deps, profe } = await setup();
  const response = await handleAdmin(
    new Request(ORIGIN + '/api/admin', { method: 'POST', headers: { origin: 'https://malo.test' }, body: '{"action":"limits","limits":{}}' }),
    profe.id,
    deps,
  );
  assert.equal(response.status, 403);
});

test('plantillas de clase: listar, crear, cambiar (sube la versión) y borrar', async () => {
  const { deps, profe, ana } = await setup();
  const list = async () => ((await (await handleAdmin(get('?plantillas'), profe.id, deps)).json()) as any).templates;
  assert.deepEqual(
    (await list()).map((t: { code: string; version: number }) => [t.code, t.version]),
    [['2BA', 1]],
  );
  // Un alumno no puede.
  assert.equal((await handleAdmin(post({ action: 'template_save', code: 'X1', data: {} }), ana.id, deps)).status, 403);

  const data = { name: 'Clase X', subjects: [{ subject: 'fisica', config: { categories: [{ id: 'general', name: 'General', percent: 100 }] } }] };
  const created: any = await (await handleAdmin(post({ action: 'template_save', code: 'x1', data }), profe.id, deps)).json();
  assert.deepEqual(created, { code: 'X1', version: 1 });
  const changed = { ...data, note: 'Con nota' };
  assert.equal(((await (await handleAdmin(post({ action: 'template_save', code: 'X1', data: changed }), profe.id, deps)).json()) as any).version, 2);

  // Los errores de la plantilla se explican.
  const bad = await handleAdmin(
    post({ action: 'template_save', code: 'X2', data: { name: 'Mal', subjects: [{ subject: 'fisica', config: { categories: [{ id: 'a', name: 'A', percent: 50 }] } }] } }),
    profe.id,
    deps,
  );
  assert.equal(bad.status, 400);
  assert.match(((await bad.json()) as { error: string }).error, /suman 50/);

  assert.equal((await handleAdmin(post({ action: 'template_delete', code: 'X1' }), profe.id, deps)).status, 200);
  assert.deepEqual(
    (await list()).map((t: { code: string }) => t.code),
    ['2BA'],
  );
});
