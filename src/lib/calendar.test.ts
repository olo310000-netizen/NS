import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CALENDAR_LIMITS,
  calendarStatus,
  checkGoogleUrl,
  connectGoogle,
  disconnectGoogle,
  downloadCalendar,
  ensureFeed,
  feedFor,
  manualSync,
  syncDueCalendars,
} from './calendar.ts';
import { migrate } from './migrations.ts';
import { schemaSql, testDb } from './test-d1.ts';

const KEY = Buffer.alloc(32, 3).toString('base64');
const URL_A = 'https://calendar.google.com/calendar/ical/ana%40gmail.com/private-0123456789abcdef/basic.ics';
const NOW = new Date('2026-12-14T10:00:00Z');
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

async function db() {
  const d = testDb();
  await migrate(d, schemaSql());
  return d;
}
const cal = (...events: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events, 'END:VCALENDAR'].join('\r\n');
const ev = (uid: string, day: string, title: string) =>
  ['BEGIN:VEVENT', `UID:${uid}`, `DTSTART;VALUE=DATE:${day}`, `SUMMARY:${title}`, 'END:VEVENT'].join('\r\n');
const serve =
  (body: string, status = 200) =>
  async () =>
    new Response(body, { status });
const rows = async (d: Awaited<ReturnType<typeof db>>, user = 'ana') =>
  (
    await d
      .prepare('SELECT id,title,date,source,kind,subject,external_id AS externalId FROM entries WHERE user_id=? ORDER BY date')
      .bind(user)
      .all<Record<string, string>>()
  ).results;
const appEntry = (d: Awaited<ReturnType<typeof db>>, id: string, kind: string, date: string, source = 'web', user = 'ana') =>
  d
    .prepare(
      "INSERT INTO entries (user_id,id,title,subject,date,start,end,end_date,notes,kind,status,source,external_id,updated_at) VALUES (?,?,?,?,?,'09:00','10:00','','',?,'pending',?,'',?)",
    )
    .bind(user, id, 'Bloque ' + id, 'fisica', date, kind, source, NOW.toISOString())
    .run();

// ---------- Enlace iCal personal ----------

test('el enlace personal se crea una vez y al regenerarlo el anterior deja de valer', async () => {
  const d = await db();
  const first = await ensureFeed(d, 'ana', NOW);
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(await ensureFeed(d, 'ana', NOW), first);
  const second = await ensureFeed(d, 'ana', NOW, true);
  assert.notEqual(second, first);
  assert.equal(await feedFor(d, first, NOW), null);
  assert.ok((await feedFor(d, second, NOW))?.startsWith('BEGIN:VCALENDAR'));
});

test('el enlace lleva solo exámenes y tareas del alumno, no lo importado de Google', async () => {
  const d = await db();
  await appEntry(d, 'ex', 'exam', '2026-12-17');
  await appEntry(d, 'ta', 'task', '2026-12-18');
  await appEntry(d, 'st', 'study', '2026-12-18');
  await appEntry(d, 'go', 'exam', '2026-12-19', 'google');
  await appEntry(d, 'old', 'exam', '2026-01-10');
  await appEntry(d, 'luis', 'exam', '2026-12-17', 'web', 'luis');
  const ics = (await feedFor(d, await ensureFeed(d, 'ana', NOW), NOW))!;
  assert.deepEqual(
    [...ics.matchAll(/UID:(\w+)@/g)].map(m => m[1]),
    ['ex', 'ta'],
  );
  assert.match(ics, /DESCRIPTION:Examen · Física/);
});

test('un token con formato raro no se busca', async () => {
  assert.equal(await feedFor(await db(), "x' OR 1=1 --", NOW), null);
});

// ---------- Dirección de Google ----------

test('solo valen direcciones https de calendar.google.com en formato iCal', () => {
  assert.equal(checkGoogleUrl('  ' + URL_A + ' '), URL_A);
  for (const bad of [
    URL_A.replace('https', 'http'),
    URL_A.replace('calendar.google.com', 'calendar.google.com.evil.com'),
    URL_A.replace('calendar.google.com', 'evil.com'),
    URL_A + '?x=1',
    'https://user:pass@calendar.google.com/calendar/ical/a/private-b/basic.ics',
    'https://calendar.google.com:8443/calendar/ical/a/private-b/basic.ics',
    'https://calendar.google.com/calendar/embed?src=ana',
    'no es una url',
  ])
    assert.throws(() => checkGoogleUrl(bad), /Dirección secreta en formato iCal/, bad);
});

test('descarga: errores de Google, tiempo, tamaño y contenido', async () => {
  await assert.rejects(downloadCalendar(URL_A, serve('', 404)), /no reconoce esa dirección/);
  await assert.rejects(downloadCalendar(URL_A, serve('', 302)), /no reconoce esa dirección/);
  await assert.rejects(downloadCalendar(URL_A, serve('', 500)), /No se ha podido conectar/);
  await assert.rejects(downloadCalendar(URL_A, serve('<html>login</html>')), /no devuelve un calendario/);
  await assert.rejects(downloadCalendar(URL_A, serve(cal() + 'x'.repeat(2000)), { ...CALENDAR_LIMITS, maxBytes: 1000 }), /demasiado grande/);
  const slow = (_: unknown, init?: RequestInit) =>
    new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('abort'))));
  await assert.rejects(downloadCalendar(URL_A, slow, { ...CALENDAR_LIMITS, timeoutMs: 20 }), /no ha respondido a tiempo/);
  assert.match(await downloadCalendar(URL_A, serve(cal())), /BEGIN:VCALENDAR/);
});

test('la descarga no sigue redirecciones', async () => {
  let redirect: string | undefined;
  await downloadCalendar(URL_A, async (_: unknown, init?: RequestInit) => {
    redirect = init?.redirect;
    return new Response(cal());
  });
  assert.equal(redirect, 'manual');
});

// ---------- Importar ----------

test('conectar importa los eventos y guarda la dirección cifrada', async () => {
  const d = await db();
  await appEntry(d, 'mio', 'exam', '2026-12-17');
  const status = await connectGoogle(
    d,
    'ana',
    URL_A,
    KEY,
    serve(cal(ev('a1', '20261218', 'Cumpleaños'), ev('a2', '20261220', 'Cena'), ev('old', '20250101', 'Viejo'))),
    NOW,
  );
  assert.equal(status.google?.status, 'ok');
  assert.equal(status.google?.events, 2);
  const list = await rows(d);
  assert.deepEqual(
    list.map(r => [r.title, r.source, r.kind, r.subject, r.externalId]),
    [
      ['Bloque mio', 'web', 'exam', 'fisica', ''],
      ['Cumpleaños', 'google', 'personal', 'general', 'a1'],
      ['Cena', 'google', 'personal', 'general', 'a2'],
    ],
  );
  const stored = await d.prepare('SELECT url FROM calendar_imports WHERE user_id=?').bind('ana').first<string>('url');
  assert.ok(stored && !stored.includes('google.com'));
});

test('conectar sin clave o con una dirección que falla no guarda nada', async () => {
  const d = await db();
  await assert.rejects(connectGoogle(d, 'ana', URL_A, '', serve(cal()), NOW), /aún no está activada/);
  await assert.rejects(connectGoogle(d, 'ana', URL_A, KEY, serve('', 404), NOW), /no reconoce/);
  assert.equal((await calendarStatus(d, 'ana', true)).google, null);
});

test('sincronizar crea, cambia y borra para que coincida, sin tocar lo de la app', async () => {
  const d = await db();
  await appEntry(d, 'mio', 'exam', '2026-12-17');
  await connectGoogle(d, 'ana', URL_A, KEY, serve(cal(ev('a1', '20261218', 'Cumpleaños'), ev('a2', '20261220', 'Cena'))), NOW);
  const synced = await syncDueCalendars(d, KEY, serve(cal(ev('a1', '20261219', 'Cumpleaños (cambiado)'), ev('a3', '20261222', 'Nuevo'))), later(31));
  assert.deepEqual(synced, { synced: 1, failed: 0 });
  assert.deepEqual(
    (await rows(d)).map(r => [r.title, r.date]),
    [
      ['Bloque mio', '2026-12-17'],
      ['Cumpleaños (cambiado)', '2026-12-19'],
      ['Nuevo', '2026-12-22'],
    ],
  );
});

test('si falla la sincronización, se queda lo importado y se apunta el error', async () => {
  const d = await db();
  await connectGoogle(d, 'ana', URL_A, KEY, serve(cal(ev('a1', '20261218', 'Cumpleaños'))), NOW);
  assert.deepEqual(await syncDueCalendars(d, KEY, serve('', 404), later(31)), { synced: 0, failed: 1 });
  assert.equal((await rows(d)).length, 1);
  const status = await calendarStatus(d, 'ana', true);
  assert.equal(status.google?.status, 'error');
  assert.match(status.google!.error, /no reconoce/);
});

test('el cron solo revisa a quien le toca, los más antiguos primero y con tope', async () => {
  const d = await db();
  for (const user of ['ana', 'luis', 'eva']) await connectGoogle(d, user, URL_A, KEY, serve(cal(ev('a1', '20261218', 'X'))), NOW);
  assert.deepEqual(await syncDueCalendars(d, KEY, serve(cal()), later(10)), { synced: 0, failed: 0 });
  assert.deepEqual(await syncDueCalendars(d, KEY, serve(cal()), later(31), { ...CALENDAR_LIMITS, usersPerRun: 2 }), { synced: 2, failed: 0 });
  assert.deepEqual(await syncDueCalendars(d, KEY, serve(cal()), later(32), { ...CALENDAR_LIMITS, usersPerRun: 2 }), { synced: 1, failed: 0 });
});

test('«Sincronizar ahora» espera un minuto entre una y otra', async () => {
  const d = await db();
  await assert.rejects(manualSync(d, 'ana', KEY, serve(cal()), NOW), /ningún Google Calendar/);
  await connectGoogle(d, 'ana', URL_A, KEY, serve(cal()), NOW);
  await assert.rejects(manualSync(d, 'ana', KEY, serve(cal()), later(0.5)), /Espera un minuto/);
  const status = await manualSync(d, 'ana', KEY, serve(cal(ev('a1', '20261218', 'Cumpleaños'))), later(2));
  assert.equal(status.google?.events, 1);
});

test('desconectar borra la dirección y lo importado, y nada más', async () => {
  const d = await db();
  await appEntry(d, 'mio', 'exam', '2026-12-17');
  await connectGoogle(d, 'ana', URL_A, KEY, serve(cal(ev('a1', '20261218', 'Cumpleaños'))), NOW);
  await connectGoogle(d, 'luis', URL_A, KEY, serve(cal(ev('a1', '20261218', 'Cumpleaños'))), NOW);
  await disconnectGoogle(d, 'ana');
  assert.deepEqual(
    (await rows(d)).map(r => r.title),
    ['Bloque mio'],
  );
  assert.equal((await calendarStatus(d, 'ana', true)).google, null);
  assert.equal((await rows(d, 'luis')).length, 1);
});
