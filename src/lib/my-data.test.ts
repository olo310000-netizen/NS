import { test } from 'node:test';
import assert from 'node:assert/strict';
import { USER_TABLES, deleteUserData, exportUserData } from './my-data.ts';
import { migrate } from './migrations.ts';
import { schemaSql, testDb } from './test-d1.ts';

const NOW = new Date('2026-12-15T09:00:00Z');

async function db() {
  const d = testDb();
  await migrate(d, schemaSql());
  return d;
}

/** Una fila de cada tabla para cada alumno (y la fila '*' de uso de la IA, que es de la app). */
async function fill(d: Awaited<ReturnType<typeof db>>) {
  for (const user of ['ana', 'luis']) {
    const run = (sql: string, ...values: (string | number)[]) =>
      d
        .prepare(sql)
        .bind(...values)
        .run();
    await run(
      "INSERT INTO entries (id,user_id,title,subject,date,kind,updated_at) VALUES ('e1',?,?, 'fisica','2026-12-16','exam','2026-12-01T00:00:00Z')",
      user,
      `Examen de ${user}`,
    );
    await run("INSERT INTO progress (user_id,id,status,updated_at) VALUES (?,'fisica-2024-1','done','2026-12-01T00:00:00Z')", user);
    await run("INSERT INTO settings (user_id,key,value) VALUES (?,'theme','dark')", user);
    await run("INSERT INTO settings (user_id,key,value) VALUES (?,'selected_subjects','[\"fisica\"]')", user);
    await run('INSERT INTO sessions (digest,account,expires) VALUES (?,?,?)', 'digest-' + user, user, 9e12);
    await run(
      "INSERT INTO grade_items (user_id,id,subject,term,title,date,mark,updated_at) VALUES (?,'g1','fisica',1,'Examen 1','2026-11-10',7.5,'2026-11-10T00:00:00Z')",
      user,
    );
    await run("INSERT INTO subject_grading (user_id,subject,config,updated_at) VALUES (?,'fisica','{\"mode\":\"final\"}','2026-11-10T00:00:00Z')", user);
    await run("INSERT INTO ai_usage (user_id,day,messages,neurons) VALUES (?,'2026-12-15',3,40)", user);
    await run(
      "INSERT INTO ai_conversations (user_id,id,title,created_at,updated_at) VALUES (?,'c1','Derivadas','2026-12-14T10:00:00Z','2026-12-14T10:05:00Z')",
      user,
    );
    await run(
      "INSERT INTO ai_messages (user_id,conversation_id,seq,role,content,created_at) VALUES (?,'c1',0,'user','¿Cómo derivo x²?','2026-12-14T10:00:00Z')",
      user,
    );
    await run(
      "INSERT INTO ai_messages (user_id,conversation_id,seq,role,content,created_at) VALUES (?,'c1',1,'assistant','Piensa en la regla de la potencia.','2026-12-14T10:00:05Z')",
      user,
    );
    await run("INSERT INTO calendar_feeds (user_id,token,created_at) VALUES (?,?,'2026-12-01T00:00:00Z')", user, 'token-secreto-' + user);
    await run(
      "INSERT INTO calendar_imports (user_id,url,events,synced_at,created_at) VALUES (?,'v1.cifrada',4,'2026-12-15T08:30:00Z','2026-12-01T00:00:00Z')",
      user,
    );
    await run(
      "INSERT INTO push_subscriptions (endpoint,user_id,p256dh,auth,created_at) VALUES (?,?,'clave','auth','2026-12-02T00:00:00Z')",
      'https://fcm.googleapis.com/fcm/send/' + user,
      user,
    );
    await run("INSERT INTO push_sent (user_id,kind,ref,sent_at) VALUES (?,'tasks','2026-12-15','2026-12-15T07:00:00Z')", user);
    await run(
      "INSERT INTO focus_sessions (user_id,id,subject,minutes,started_at,ended_at,day,created_at) VALUES (?,'f1','fisica',25,'2026-12-14T16:00:00.000Z','2026-12-14T16:25:00.000Z','2026-12-14','2026-12-14T16:25:01.000Z')",
      user,
    );
    await run(
      "INSERT INTO study_plans (user_id,id,goal,subject,topics,exam_date,minutes_per_day,start,rest_days,created_at) VALUES (?,'p1','pau','fisica','[\"Ondas\"]','2027-06-01',60,'17:00','[]','2026-12-10T00:00:00Z')",
      user,
    );
    await run(
      "INSERT INTO simulacros (user_id,id,plan_id,subject,topics,origin,level,minutes,exercises,results,status,score,created_at) VALUES (?,'s1','p1','fisica','[]','real',8,90,'[{\"id\":\"fisica-2024-1\"}]','{\"0\":{\"score\":2}}','corregido',6.5,'2026-12-11T00:00:00Z')",
      user,
    );
    await run("INSERT INTO activity_days (user_id,day,first_at) VALUES (?,'2026-12-14','2026-12-14T16:25:01.000Z')", user);
    await run("INSERT INTO auth_tokens (digest,user_id,purpose,expires) VALUES (?,?,'verify',9e12)", 'token-digest-' + user, user);
    await run(
      "INSERT INTO users (id,email,name,method,password,email_verified,created_at,last_seen) VALUES (?,?,?,'password','pbkdf2-sha256$1$c2Fs$aGFzaA==',0,'2026-12-01T00:00:00Z','2026-12-15T08:00:00Z')",
      user,
      user + '@example.com',
      user === 'ana' ? 'Ana' : 'Luis',
    );
  }
  await d.prepare("INSERT INTO ai_usage (user_id,day,messages,neurons) VALUES ('*','2026-12-15',6,80)").run();
}

async function countFor(d: Awaited<ReturnType<typeof db>>, user: string) {
  const counts: Record<string, number> = {};
  for (const [table, column] of USER_TABLES) {
    counts[table] = (await d.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${column}=?`).bind(user).first<number>('n')) ?? 0;
  }
  return counts;
}

test('todas las tablas con datos de alumnos están en la lista (si se añade una, hay que ponerla)', async () => {
  const d = await db();
  const { results: tables } = await d.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all<{ name: string }>();
  const listed = new Map<string, string>(USER_TABLES.map(([table, column]) => [table, column]));
  for (const { name } of tables) {
    const { results: columns } = await d.prepare(`SELECT name FROM pragma_table_info('${name}')`).all<{ name: string }>();
    const owner = name === 'users' ? 'id' : columns.find(c => c.name === 'user_id' || c.name === 'account')?.name;
    if (owner) assert.equal(listed.get(name), owner, `falta la tabla ${name} en USER_TABLES`);
  }
  assert.equal(listed.size, USER_TABLES.length, 'sin repetidas');
});

test('descargar: todo lo del alumno, nada de otros, y sin secretos', async () => {
  const d = await db();
  await fill(d);
  const data = (await exportUserData(d, 'ana', NOW)) as Record<string, any>;
  const text = JSON.stringify(data);
  assert.equal(data.app, 'Norte Student');
  assert.equal(data.exportado, NOW.toISOString());
  assert.equal(data.agenda.length, 1);
  assert.equal(data.agenda[0].title, 'Examen de ana');
  assert.equal(data.agenda[0].user_id, undefined, 'sin la columna de usuario');
  assert.equal(data.notas.length, 1);
  assert.equal(data.notas[0].mark, 7.5);
  assert.deepEqual(data.configuracion_de_notas, [{ subject: 'fisica', config: { mode: 'final' }, updated_at: '2026-11-10T00:00:00Z' }]);
  assert.deepEqual(data.ajustes, { theme: 'dark', selected_subjects: ['fisica'] });
  assert.equal(data.progreso[0].id, 'fisica-2024-1');
  assert.equal(data.chats.length, 1);
  assert.deepEqual(
    data.chats[0].mensajes.map((m: { role: string }) => m.role),
    ['user', 'assistant'],
  );
  assert.equal(data.uso_de_la_ia.length, 1, 'sin la fila * de la app');
  assert.deepEqual(data.calendario, {
    enlace_ical_creado: '2026-12-01T00:00:00Z',
    google: { estado: 'ok', error: '', eventos: 4, sincronizado: '2026-12-15T08:30:00Z', conectado_desde: '2026-12-01T00:00:00Z' },
  });
  assert.deepEqual(data.notificaciones.dispositivos, [{ servicio: 'fcm.googleapis.com', activadas: '2026-12-02T00:00:00Z' }]);
  assert.equal(data.notificaciones.enviadas.length, 1);
  assert.deepEqual(data.concentracion, [
    { id: 'f1', subject: 'fisica', minutes: 25, started_at: '2026-12-14T16:00:00.000Z', ended_at: '2026-12-14T16:25:00.000Z', day: '2026-12-14' },
  ]);
  assert.deepEqual(data.dias_de_racha, ['2026-12-14']);
  assert.deepEqual(data.planes_de_estudio[0].topics, ['Ondas']);
  assert.equal(data.simulacros[0].score, 6.5);
  assert.deepEqual(data.simulacros[0].results, { 0: { score: 2 } });
  assert.deepEqual(data.cuenta, {
    correo: 'ana@example.com',
    nombre: 'Ana',
    acceso: 'password',
    correo_verificado: false,
    alta: '2026-12-01T00:00:00Z',
    ultimo_acceso: '2026-12-15T08:00:00Z',
  });
  assert.ok(!text.includes('pbkdf2') && !text.includes('token-digest'), 'sin la contraseña ni los enlaces');
  assert.ok(!text.includes('luis'), 'nada de otro alumno');
  assert.ok(!text.includes('token-secreto') && !text.includes('v1.cifrada') && !text.includes('digest-'), 'sin enlaces secretos ni sesiones');
});

test('borrar: quita todo lo del alumno de todas las tablas y no toca lo de los demás', async () => {
  const d = await db();
  await fill(d);
  const before = await countFor(d, 'ana');
  assert.ok(
    Object.values(before).every(n => n > 0),
    'la prueba llena todas las tablas',
  );
  const { deleted } = await deleteUserData(d, 'ana');
  assert.equal(
    deleted,
    Object.values(before).reduce((a, b) => a + b, 0),
  );
  assert.ok(Object.values(await countFor(d, 'ana')).every(n => n === 0));
  assert.deepEqual(await countFor(d, 'luis'), before, 'lo de Luis sigue igual');
  assert.equal(await d.prepare("SELECT messages FROM ai_usage WHERE user_id='*'").first<number>('messages'), 6, 'el total de la app se queda');
  await assert.rejects(deleteUserData(d, '*'));
  await assert.rejects(deleteUserData(d, ''));
});
