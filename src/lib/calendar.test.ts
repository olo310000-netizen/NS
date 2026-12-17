import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
const URL_PUBLIC = 'https://calendar.google.com/calendar/ical/ana%40gmail.com/public/basic.ics';
// Cada sincronización deja una línea en el registro del Worker: aquí se guardan para comprobarlas.
const logged: string[] = [];
console.log = (...args: unknown[]) => void logged.push(args.map(String).join(' '));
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

// ---------- Protección: Google devuelve el calendario vacío o con muchos menos eventos ----------

const many = (count: number, from = 0) => Array.from({ length: count }, (_, i) => ev('e' + (from + i), '202612' + String(18 + (i % 10)), 'Evento ' + (from + i)));

test('si Google devuelve el calendario vacío, no se borra nada y se avisa', async () => {
  const d = await db();
  await connectGoogle(d, 'ana', URL_A, KEY, serve(cal(ev('a1', '20261218', 'Cumpleaños'), ev('a2', '20261220', 'Cena'))), NOW);
  assert.deepEqual(await syncDueCalendars(d, KEY, serve(cal()), later(31)), { synced: 1, failed: 0 });
  assert.deepEqual(
    (await rows(d)).map(r => r.title),
    ['Cumpleaños', 'Cena'],
  );
  const google = (await calendarStatus(d, 'ana', true)).google!;
  assert.equal(google.status, 'aviso');
  assert.equal(google.held, 2);
  assert.equal(google.events, 2);
  assert.match(google.error, /sin ningún evento/);
  assert.match(google.error, /Dirección secreta en formato iCal/);
  assert.match(google.error, /no se ha quitado ninguno/);
});

test('con muchos menos eventos de golpe, no se borra nada, pero lo nuevo y lo cambiado sí entra', async () => {
  const d = await db();
  await connectGoogle(d, 'ana', URL_A, KEY, serve(cal(...many(12))), NOW);
  await syncDueCalendars(d, KEY, serve(cal(ev('e0', '20261218', 'Evento 0 (cambiado)'), ev('e1', '20261219', 'Evento 1'), ev('nuevo', '20261230', 'Nuevo'))), later(31));
  const list = await rows(d);
  assert.equal(list.length, 13);
  assert.ok(list.some(r => r.title === 'Evento 0 (cambiado)'));
  assert.ok(list.some(r => r.title === 'Nuevo'));
  const google = (await calendarStatus(d, 'ana', true)).google!;
  assert.equal(google.status, 'aviso');
  assert.equal(google.held, 10);
  assert.equal(google.events, 13);
  assert.match(google.error, /muchos menos eventos que antes \(3 de 12\)/);
});

test('lo que se va poco a poco se borra como siempre', async () => {
  const d = await db();
  await connectGoogle(d, 'ana', URL_A, KEY, serve(cal(...many(12))), NOW);
  await syncDueCalendars(d, KEY, serve(cal(...many(8))), later(31));
  assert.equal((await rows(d)).length, 8);
  const google = (await calendarStatus(d, 'ana', true)).google!;
  assert.deepEqual([google.status, google.error, google.held, google.events], ['ok', '', 0, 8]);
});

test('«Quitar los que ya no están» vuelve a mirar Google y borra sin esperar el minuto', async () => {
  const d = await db();
  await connectGoogle(d, 'ana', URL_A, KEY, serve(cal(...many(12))), NOW);
  await syncDueCalendars(d, KEY, serve(cal(...many(2))), later(31));
  assert.equal((await rows(d)).length, 12);
  await assert.rejects(manualSync(d, 'ana', KEY, serve(cal(...many(2))), later(31.2)), /Espera un minuto/);
  const status = await manualSync(d, 'ana', KEY, serve(cal(...many(2))), later(31.2), CALENDAR_LIMITS, true);
  assert.deepEqual([status.google?.status, status.google?.held, status.google?.events], ['ok', 0, 2]);
  assert.equal((await rows(d)).length, 2);
  // Sin nada retenido, vuelve a esperar el minuto.
  await assert.rejects(manualSync(d, 'ana', KEY, serve(cal()), later(31.4), CALENDAR_LIMITS, true), /Espera un minuto/);
});

test('conectar otro calendario lo sustituye, salvo que venga vacío', async () => {
  const d = await db();
  await connectGoogle(d, 'ana', URL_A, KEY, serve(cal(...many(12))), NOW);
  let status = await connectGoogle(d, 'ana', URL_A, KEY, serve(cal(...many(3, 100))), later(5));
  assert.deepEqual([status.google?.status, status.google?.held, status.google?.events], ['ok', 0, 3]);
  status = await connectGoogle(d, 'ana', URL_A, KEY, serve(cal()), later(10));
  assert.deepEqual([status.google?.status, status.google?.held, status.google?.events], ['aviso', 3, 3]);
  assert.equal((await rows(d)).length, 3);
});

test('la dirección pública de un calendario que no es público llega vacía: el aviso lo dice', async () => {
  const d = await db();
  const status = await connectGoogle(d, 'ana', URL_PUBLIC, KEY, serve(cal()), NOW);
  assert.equal(status.google?.status, 'aviso');
  assert.equal(status.google?.held, 0);
  assert.match(status.google!.error, /dirección pública/);
  assert.match(status.google!.error, /Dirección secreta en formato iCal/);
});

test('si hay eventos pero ninguno en las fechas que se importan, también se avisa', async () => {
  const d = await db();
  const status = await connectGoogle(d, 'ana', URL_A, KEY, serve(cal(ev('old', '20250101', 'Viejo'))), NOW);
  assert.equal(status.google?.status, 'aviso');
  assert.match(status.google!.error, /ninguno entre hace 30 días y dentro de 6 meses/);
});

test('cada sincronización deja en el registro solo números, nunca la dirección ni el alumno', async () => {
  const d = await db();
  logged.length = 0;
  await connectGoogle(d, 'ana', URL_A, KEY, serve(cal(ev('a1', '20261218', 'Cumpleaños'), ev('old', '20250101', 'Viejo'))), NOW);
  await syncDueCalendars(d, KEY, serve(cal()), later(31));
  const lines = logged.filter(line => line.startsWith('calendario'));
  assert.equal(lines.length, 2);
  assert.match(lines[0], /"found":2,"incoming":1,"before":0,"gone":0,"held":0,"status":"ok"/);
  assert.match(lines[1], /"found":0,"incoming":0,"before":1,"gone":1,"held":1,"status":"aviso"/);
  assert.match(lines[0], /"parsed":2/);
  for (const line of lines) assert.doesNotMatch(line, /ana|google\.com|Cumpleaños/);
});

test('los registros del Worker están activados, para poder investigar la próxima vez', () => {
  const wrangler = JSON.parse(readFileSync(new URL('../../wrangler.json', import.meta.url), 'utf8'));
  assert.equal(wrangler.observability?.enabled, true);
});
