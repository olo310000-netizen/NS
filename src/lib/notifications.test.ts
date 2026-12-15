import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NOTIFICATION_DEFAULTS,
  PUSH_LIMITS,
  buildMessage,
  dueNotifications,
  parseNotificationSettings,
  pushStatus,
  saveNotificationSettings,
  sendDueNotifications,
  subscribePush,
  unsubscribePush,
  type AgendaRow,
} from './notifications.ts';
import { b64urlEncode, generateVapidKeys, type VapidConfig } from './web-push.ts';
import { migrate } from './migrations.ts';
import { schemaSql, testDb } from './test-d1.ts';
import { activityStatement } from './streak.ts';

// 2026-12-14 es lunes; en diciembre Madrid va una hora por delante de UTC.
const madrid = (day: string, time: string, offset = 1) => new Date(Date.parse(`${day}T${time}:00Z`) - offset * 3600_000);

async function db() {
  const d = testDb();
  await migrate(d, schemaSql());
  return d;
}
let vapid: VapidConfig;
async function config() {
  vapid ??= { ...(await generateVapidKeys()), subject: 'mailto:norte@example.com' };
  return vapid;
}
async function browserSubscription(id: string) {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  return {
    endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
    expirationTime: null,
    keys: {
      p256dh: b64urlEncode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
      auth: b64urlEncode(crypto.getRandomValues(new Uint8Array(16))),
    },
  };
}
/** Servicio de notificaciones falso: apunta a quién se manda y responde con el estado que toque. */
function pushService(statusFor: (url: string) => number = () => 201) {
  const calls: string[] = [];
  const fetcher = async (url: string) => {
    calls.push(url);
    return new Response(null, { status: statusFor(url) });
  };
  return { calls, fetcher };
}
async function addEntry(
  d: Awaited<ReturnType<typeof db>>,
  user: string,
  id: string,
  title: string,
  date: string,
  kind: string,
  extra: Partial<Record<string, string>> = {},
) {
  await d
    .prepare('INSERT INTO entries (id,user_id,title,subject,date,start,end,end_date,notes,kind,status,source,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(
      id,
      user,
      title,
      'general',
      date,
      extra.start ?? '',
      '',
      extra.endDate ?? '',
      '',
      kind,
      extra.status ?? 'pending',
      extra.source ?? 'web',
      '2026-12-01T00:00:00Z',
    )
    .run();
}

test('ajustes: por defecto todo activado (examen a las 19:00, tareas a las 08:00) salvo el recordatorio de la racha; se ignora lo que no vale', () => {
  assert.deepEqual(NOTIFICATION_DEFAULTS, { examTomorrow: true, examTime: '19:00', tasksToday: true, tasksTime: '08:00', weekly: true, streak: false });
  assert.deepEqual(parseNotificationSettings(null), NOTIFICATION_DEFAULTS);
  assert.deepEqual(parseNotificationSettings('no es json'), NOTIFICATION_DEFAULTS);
  assert.deepEqual(parseNotificationSettings(JSON.stringify({ tasksTime: '07:30', weekly: false })), {
    ...NOTIFICATION_DEFAULTS,
    tasksTime: '07:30',
    weekly: false,
  });
  assert.deepEqual(parseNotificationSettings(JSON.stringify({ tasksTime: '03:17', examTomorrow: 'sí' })), NOTIFICATION_DEFAULTS);
});

test('qué toca mandar según la hora de Madrid', () => {
  const s = NOTIFICATION_DEFAULTS;
  assert.deepEqual(dueNotifications(s, madrid('2026-12-14', '07:59')), []);
  assert.deepEqual(dueNotifications(s, madrid('2026-12-14', '08:00')), [{ kind: 'tasks', ref: '2026-12-14' }]);
  assert.deepEqual(dueNotifications(s, madrid('2026-12-14', '10:30')), [{ kind: 'tasks', ref: '2026-12-14' }]);
  assert.deepEqual(dueNotifications(s, madrid('2026-12-14', '11:00')), [], 'pasadas 3 horas ya no se manda');
  assert.deepEqual(dueNotifications(s, madrid('2026-12-14', '19:00')), [{ kind: 'exam', ref: '2026-12-15' }]);
  // Domingo a las 19:00: examen del lunes y resumen de la semana.
  assert.deepEqual(dueNotifications(s, madrid('2026-12-20', '19:30')), [
    { kind: 'exam', ref: '2026-12-21' },
    { kind: 'weekly', ref: '2026-12-20' },
  ]);
  // En verano Madrid va dos horas por delante.
  assert.deepEqual(dueNotifications(s, madrid('2027-06-01', '19:00', 2)), [{ kind: 'exam', ref: '2027-06-02' }]);
  // Horas elegidas y avisos apagados.
  const custom = { ...s, examTime: '21:00', tasksTime: '07:00', weekly: false };
  assert.deepEqual(dueNotifications(custom, madrid('2026-12-20', '19:00')), []);
  assert.deepEqual(dueNotifications(custom, madrid('2026-12-20', '21:00')), [{ kind: 'exam', ref: '2026-12-21' }]);
  assert.deepEqual(dueNotifications({ ...s, tasksToday: false }, madrid('2026-12-14', '08:30')), []);
});

test('mensajes: examen mañana, tareas de hoy y resumen del domingo', () => {
  const rows: AgendaRow[] = [
    { title: 'Examen Matemáticas', date: '2026-12-15', endDate: '', start: '09:00', kind: 'exam', status: 'pending' },
    { title: 'Examen Inglés', date: '2026-12-15', endDate: '', start: '', kind: 'exam', status: 'pending' },
    { title: 'Resumen tema 4', date: '2026-12-14', endDate: '', start: '16:00', kind: 'task', status: 'pending' },
    { title: 'Vocabulario', date: '2026-12-14', endDate: '', start: '', kind: 'task', status: 'done' },
    { title: 'Trabajo de Biología', date: '2026-12-12', endDate: '2026-12-16', start: '', kind: 'task', status: 'pending' },
    { title: 'Ejercicios', date: '2026-12-14', endDate: '', start: '', kind: 'task', status: 'pending' },
    { title: 'Lectura', date: '2026-12-14', endDate: '', start: '', kind: 'task', status: 'pending' },
    { title: 'Mapa', date: '2026-12-14', endDate: '', start: '', kind: 'task', status: 'pending' },
  ];
  assert.deepEqual(buildMessage({ kind: 'exam', ref: '2026-12-15' }, rows), {
    title: 'Mañana tienes 2 exámenes',
    body: 'Examen Matemáticas a las 9:00 y Examen Inglés',
    tag: 'examen-2026-12-15',
    url: '/',
  });
  assert.equal(buildMessage({ kind: 'exam', ref: '2026-12-15' }, rows.slice(0, 1))?.title, 'Mañana tienes examen');
  assert.equal(buildMessage({ kind: 'exam', ref: '2026-12-16' }, rows), null);
  assert.deepEqual(buildMessage({ kind: 'tasks', ref: '2026-12-14' }, rows), {
    title: 'Hoy tienes 5 tareas',
    body: 'Resumen tema 4, Trabajo de Biología, Ejercicios y 2 más',
    tag: 'tareas-2026-12-14',
    url: '/',
  });
  assert.equal(buildMessage({ kind: 'tasks', ref: '2026-12-16' }, rows)?.body, 'Trabajo de Biología');
  assert.equal(buildMessage({ kind: 'tasks', ref: '2026-12-16' }, rows)?.title, 'Hoy tienes 1 tarea');
  assert.equal(buildMessage({ kind: 'tasks', ref: '2026-12-17' }, rows), null);
  // Semana del lunes 15 al domingo 21.
  assert.deepEqual(buildMessage({ kind: 'weekly', ref: '2026-12-14' }, rows), {
    title: 'Tu semana',
    body: 'Esta semana tienes 2 exámenes y 1 tarea.',
    tag: 'semana-2026-12-14',
    url: '/',
  });
  assert.equal(buildMessage({ kind: 'weekly', ref: '2026-12-13' }, rows)?.body, 'Esta semana tienes 2 exámenes y 5 tareas.');
  assert.equal(buildMessage({ kind: 'weekly', ref: '2026-12-20' }, rows), null);
});

test('activar: valida la suscripción, manda una de prueba la primera vez y se guarda por dispositivo', async () => {
  const d = await db();
  const v = await config();
  const service = pushService();
  const sub = await browserSubscription('movil');
  await assert.rejects(subscribePush(d, 'ana', { ...sub, endpoint: 'https://evil.example.com/x' }, new Date(), v, service.fetcher), /navegador/);
  await assert.rejects(subscribePush(d, 'ana', { ...sub, keys: { p256dh: 'corta', auth: sub.keys.auth } }, new Date(), v, service.fetcher), /navegador/);
  await assert.rejects(subscribePush(d, 'ana', sub, new Date(), null, service.fetcher), /aún no están activadas/);

  assert.deepEqual(await subscribePush(d, 'ana', sub, new Date(), v, service.fetcher), { devices: 1, test: true });
  assert.deepEqual(service.calls, [sub.endpoint], 'notificación de prueba');
  assert.deepEqual(await subscribePush(d, 'ana', sub, new Date(), v, service.fetcher), { devices: 1, test: false }, 'la segunda vez no se repite');
  assert.equal(service.calls.length, 1);
  await subscribePush(d, 'ana', await browserSubscription('ipad'), new Date(), v, service.fetcher);
  assert.equal((await pushStatus(d, 'ana', v)).devices, 2);
  assert.equal((await pushStatus(d, 'luis', v)).devices, 0);

  // El mismo navegador con otra cuenta pasa a ser de esa cuenta.
  await subscribePush(d, 'luis', sub, new Date(), v, service.fetcher);
  assert.equal((await pushStatus(d, 'ana', v)).devices, 1);
  // Desactivar solo quita la suya.
  await unsubscribePush(d, 'ana', sub.endpoint);
  assert.equal((await pushStatus(d, 'luis', v)).devices, 1);
  await unsubscribePush(d, 'luis', sub.endpoint);
  assert.equal((await pushStatus(d, 'luis', v)).devices, 0);

  // Si el navegador ya no acepta la suscripción, no se guarda.
  const gone = pushService(() => 410);
  await assert.rejects(subscribePush(d, 'eva', await browserSubscription('roto'), new Date(), v, gone.fetcher), /navegador/);
  assert.equal((await pushStatus(d, 'eva', v)).devices, 0);
});

test(`como mucho ${PUSH_LIMITS.maxDevices} dispositivos por alumno (se quitan los más antiguos)`, async () => {
  const d = await db();
  const v = await config();
  const service = pushService();
  for (let i = 0; i < PUSH_LIMITS.maxDevices + 2; i++) {
    await subscribePush(d, 'ana', await browserSubscription('d' + i), new Date(Date.UTC(2026, 11, 1, 0, i)), v, service.fetcher);
  }
  const { results } = await d.prepare('SELECT endpoint FROM push_subscriptions WHERE user_id=? ORDER BY created_at').bind('ana').all<{ endpoint: string }>();
  assert.equal(results.length, PUSH_LIMITS.maxDevices);
  assert.ok(results[0].endpoint.endsWith('/d2'));
});

test('estado y ajustes guardados', async () => {
  const d = await db();
  const v = await config();
  assert.deepEqual(await pushStatus(d, 'ana', null, ['VAPID_SUBJECT']), { enabled: false, publicKey: '', devices: 0, settings: NOTIFICATION_DEFAULTS, missing: ['VAPID_SUBJECT'] });
  await saveNotificationSettings(d, 'ana', { ...NOTIFICATION_DEFAULTS, examTime: '20:30', weekly: false });
  assert.deepEqual((await pushStatus(d, 'ana', v)).settings, { ...NOTIFICATION_DEFAULTS, examTime: '20:30', weekly: false });
  assert.equal((await pushStatus(d, 'ana', v)).publicKey, v.publicKey);
  await assert.rejects(saveNotificationSettings(d, 'ana', { ...NOTIFICATION_DEFAULTS, examTime: '04:00' }));
});

test('cron: manda lo que toca a cada dispositivo una sola vez y borra las suscripciones caducadas', async () => {
  const d = await db();
  const v = await config();
  const setup = pushService();
  const [ana1, ana2, luis, eva] = await Promise.all(['ana-movil', 'ana-ipad', 'luis', 'eva'].map(browserSubscription));
  await subscribePush(d, 'ana', ana1, new Date(), v, setup.fetcher);
  await subscribePush(d, 'ana', ana2, new Date(), v, setup.fetcher);
  await subscribePush(d, 'luis', luis, new Date(), v, setup.fetcher);
  await subscribePush(d, 'eva', eva, new Date(), v, setup.fetcher);
  await saveNotificationSettings(d, 'eva', { ...NOTIFICATION_DEFAULTS, examTomorrow: false });
  await addEntry(d, 'ana', 'e1', 'Examen Física', '2026-12-15', 'exam', { start: '09:00' });
  await addEntry(d, 'luis', 'e2', 'Examen Inglés', '2026-12-15', 'exam');
  await addEntry(d, 'eva', 'e3', 'Examen Historia', '2026-12-15', 'exam');
  await addEntry(d, 'ana', 'g1', 'Cumpleaños', '2026-12-15', 'personal', { source: 'google' });

  const at19 = madrid('2026-12-14', '19:00');
  // El móvil de Ana caducó; el servicio de Luis falla una vez.
  let luisFails = true;
  const service = pushService(url => (url === ana1.endpoint ? 410 : url === luis.endpoint && luisFails ? 503 : 201));
  assert.deepEqual(await sendDueNotifications(d, v, service.fetcher, at19), { sent: 1, gone: 1, failed: 1 });
  assert.deepEqual(service.calls.sort(), [ana1.endpoint, ana2.endpoint, luis.endpoint].sort(), 'Eva tiene apagado el aviso de examen');
  assert.equal((await pushStatus(d, 'ana', v)).devices, 1, 'se borra la suscripción caducada');

  // Media hora después: a Ana no se le repite; a Luis se le vuelve a intentar.
  luisFails = false;
  service.calls.length = 0;
  assert.deepEqual(await sendDueNotifications(d, v, service.fetcher, madrid('2026-12-14', '19:30')), { sent: 1, gone: 0, failed: 0 });
  assert.deepEqual(service.calls, [luis.endpoint]);
  service.calls.length = 0;
  assert.deepEqual(await sendDueNotifications(d, v, service.fetcher, madrid('2026-12-14', '20:00')), { sent: 0, gone: 0, failed: 0 });
  assert.deepEqual(service.calls, []);
});

test('cron: sin nada que contar no se manda nada, ni sin claves VAPID', async () => {
  const d = await db();
  const v = await config();
  const setup = pushService();
  await subscribePush(d, 'ana', await browserSubscription('a'), new Date(), v, setup.fetcher);
  const service = pushService();
  assert.deepEqual(await sendDueNotifications(d, v, service.fetcher, madrid('2026-12-14', '08:00')), { sent: 0, gone: 0, failed: 0 });
  await addEntry(d, 'ana', 't1', 'Resumen', '2026-12-14', 'task');
  // Ya se miró a las 08:00: una tarea añadida después no hace que se mande a las 08:30.
  assert.deepEqual(await sendDueNotifications(d, v, service.fetcher, madrid('2026-12-14', '08:30')), { sent: 0, gone: 0, failed: 0 });
  assert.deepEqual(await sendDueNotifications(d, null, service.fetcher, madrid('2026-12-15', '08:00')), { sent: 0, gone: 0, failed: 0 });
  assert.deepEqual(service.calls, []);
});

test(`cron: como mucho ${PUSH_LIMITS.maxSends} envíos por pasada; el resto, en la siguiente`, async () => {
  const d = await db();
  const v = await config();
  const setup = pushService();
  const users = PUSH_LIMITS.maxSends + 5;
  for (let i = 0; i < users; i++) {
    await subscribePush(d, 'u' + i, await browserSubscription('u' + i), new Date(), v, setup.fetcher);
    await addEntry(d, 'u' + i, 't' + i, 'Tarea', '2026-12-14', 'task');
  }
  const service = pushService();
  const first = await sendDueNotifications(d, v, service.fetcher, madrid('2026-12-14', '08:00'));
  assert.equal(first.sent, PUSH_LIMITS.maxSends);
  const second = await sendDueNotifications(d, v, service.fetcher, madrid('2026-12-14', '08:30'));
  assert.equal(second.sent, 5);
  assert.equal(new Set(service.calls).size, users);
});

test('cron: borra el registro de envíos de hace más de dos semanas', async () => {
  const d = await db();
  const v = await config();
  await d.prepare("INSERT INTO push_sent (user_id,kind,ref,sent_at) VALUES ('ana','tasks','2026-11-01','2026-11-01T07:00:00.000Z')").run();
  await d.prepare("INSERT INTO push_sent (user_id,kind,ref,sent_at) VALUES ('ana','tasks','2026-12-10','2026-12-10T07:00:00.000Z')").run();
  await sendDueNotifications(d, v, pushService().fetcher, madrid('2026-12-14', '12:00'));
  const { results } = await d.prepare('SELECT ref FROM push_sent').all<{ ref: string }>();
  assert.deepEqual(
    results.map(r => r.ref),
    ['2026-12-10'],
  );
});

test('racha: el recordatorio toca a las 21:00 (hora de Madrid) solo si está activado', () => {
  const s = { ...NOTIFICATION_DEFAULTS, examTomorrow: false, weekly: false, streak: true };
  assert.deepEqual(dueNotifications(s, madrid('2026-12-14', '20:59')), []);
  assert.deepEqual(dueNotifications(s, madrid('2026-12-14', '21:00')), [{ kind: 'streak', ref: '2026-12-14' }]);
  assert.deepEqual(dueNotifications(s, madrid('2026-12-14', '23:30')), [{ kind: 'streak', ref: '2026-12-14' }]);
  assert.deepEqual(dueNotifications({ ...s, streak: false }, madrid('2026-12-14', '21:00')), []);
  // En verano también a las 21:00 de Madrid.
  assert.deepEqual(dueNotifications(s, madrid('2027-06-01', '21:00', 2)), [{ kind: 'streak', ref: '2027-06-01' }]);
  // Guardado sin el campo (versiones de antes): apagado.
  assert.equal(parseNotificationSettings(JSON.stringify({ weekly: false })).streak, false);
});

test('racha: mensaje solo si hoy aún no cuenta, sin culpa', () => {
  const due = { kind: 'streak' as const, ref: '2026-12-14' };
  assert.equal(buildMessage(due, [], { days: 5, today: true }), null);
  assert.deepEqual(buildMessage(due, [], { days: 5, today: false }), {
    title: 'Tu racha: 🔥 5 días',
    body: 'Un ejercicio, una tarea o una sesión de concentración y hoy también cuenta.',
    tag: 'racha-2026-12-14',
    url: '/',
  });
  assert.equal(buildMessage(due, [], { days: 0, today: false })?.body, 'Un ejercicio, una tarea o una sesión de concentración y hoy empieza tu racha.');
  assert.equal(buildMessage(due, []), null, 'sin datos de racha no se manda');
});

test('cron: recordatorio de la racha a quien lo tiene activado y aún no ha hecho nada hoy', async () => {
  const d = await db();
  const v = await config();
  const setup = pushService();
  const [ana, luis, eva] = await Promise.all(['ana', 'luis', 'eva'].map(browserSubscription));
  await subscribePush(d, 'ana', ana, new Date(), v, setup.fetcher);
  await subscribePush(d, 'luis', luis, new Date(), v, setup.fetcher);
  await subscribePush(d, 'eva', eva, new Date(), v, setup.fetcher);
  const only = { ...NOTIFICATION_DEFAULTS, examTomorrow: false, tasksToday: false, weekly: false, streak: true };
  await saveNotificationSettings(d, 'ana', only);
  await saveNotificationSettings(d, 'luis', only);
  await saveNotificationSettings(d, 'eva', { ...only, streak: false });
  const at21 = madrid('2026-12-14', '21:00');
  await activityStatement(d, 'ana', '2026-12-13', at21).run(); // ayer sí, hoy aún no
  await activityStatement(d, 'luis', '2026-12-14', at21).run(); // hoy ya cuenta
  await activityStatement(d, 'eva', '2026-12-13', at21).run(); // no lo quiere
  const service = pushService();
  assert.deepEqual(await sendDueNotifications(d, v, service.fetcher, at21), { sent: 1, gone: 0, failed: 0 });
  assert.deepEqual(service.calls, [ana.endpoint]);
  // No se repite en la siguiente pasada.
  service.calls.length = 0;
  assert.deepEqual(await sendDueNotifications(d, v, service.fetcher, madrid('2026-12-14', '21:30')), { sent: 0, gone: 0, failed: 0 });
  assert.deepEqual(service.calls, []);
});
