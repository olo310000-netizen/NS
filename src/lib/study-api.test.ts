import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { migrate } from './migrations.ts';
import { schemaSql, testDb } from './test-d1.ts';
import { handlePlan, type StudyDeps } from './study-api.ts';
import { AI_LIMITS } from './ai/config.ts';
import type { AssetFetcher } from './ai/exercise.ts';
import { fakeProvider } from './ai/fake.ts';
import { saveLimits } from './ai/limits.ts';
import type { AiProvider } from './ai/provider.ts';
import { LIMIT_MESSAGES } from './ai/shared.ts';
import { planOfEntry, readNotes, sessionNotes } from './study-store.ts';

const WEB = new URL('../../web/', import.meta.url);
const ORIGIN = 'https://norte.test';
// 10 de enero de 2027, domingo, 11:00 en Madrid.
const NOW = new Date('2027-01-10T10:00:00Z');
const DAY = '2027-01-10';
const STUDY = AI_LIMITS.study;
const JPEG = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');

const diskAssets: AssetFetcher = async path => {
  try {
    return new Response(await readFile(new URL('.' + path, WEB)));
  } catch {
    return new Response('', { status: 404 });
  }
};

async function setup(provider: AiProvider | null = fakeProvider(), now = NOW) {
  const db = testDb();
  await migrate(db, schemaSql());
  const clock = { now };
  const deps: StudyDeps = { db, provider, assets: diskAssets, now: () => clock.now };
  const call = async (body: unknown, user = 'ana', origin = ORIGIN) => {
    const response = await handlePlan(
      new Request(ORIGIN + '/api/plan', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      user,
      deps,
    );
    return { status: response.status, body: (await response.json()) as any };
  };
  const get = async (query = '', user = 'ana') => {
    const response = await handlePlan(new Request(ORIGIN + '/api/plan' + query), user, deps);
    return { status: response.status, body: (await response.json()) as any };
  };
  return { db, deps, clock, call, get };
}

const used = (db: D1Database, user = 'ana') =>
  db
    .prepare('SELECT messages, photos, neurons FROM ai_usage WHERE user_id = ? AND day = ?')
    .bind(user, DAY)
    .first<{ messages: number; photos: number; neurons: number }>();

const REQUEST = {
  goal: 'pau',
  subject: 'matematicas',
  topics: ['Derivadas y aplicaciones', 'Integrales y áreas'],
  examDate: '2027-01-24',
  minutesPerDay: 90,
  start: '17:00',
  restDays: [6],
};

test('notas de una sesión: se escriben y se leen igual; el id lleva el plan', () => {
  assert.equal(sessionNotes('teoria', 'Derivadas'), 'Plan de estudio · Teoría · Derivadas');
  assert.deepEqual(readNotes('Plan de estudio · Teoría · Derivadas'), { kind: 'teoria', topic: 'Derivadas' });
  assert.deepEqual(readNotes('Plan de estudio · Repaso'), { kind: 'repaso', topic: '' });
  assert.deepEqual(readNotes('Lo cambió el alumno'), { kind: null, topic: '' });
  assert.equal(planOfEntry('estudio-6f1c2d4e-0000-4000-8000-000000000001-12'), '6f1c2d4e-0000-4000-8000-000000000001');
  assert.equal(planOfEntry('e1'), null);
});

test('proponer: sesiones solo en días disponibles, sin pasar de los minutos; cuesta lo de config.ts', async () => {
  const { db, call } = await setup();
  const { status, body } = await call({ action: 'propose', request: REQUEST });
  assert.equal(status, 200);
  assert.equal(body.fallback, false);
  assert.ok(body.sessions.length >= 10);
  for (const s of body.sessions) {
    assert.ok(s.date >= DAY && s.date < REQUEST.examDate, s.date);
    assert.notEqual(new Date(s.date + 'T12:00:00Z').getUTCDay(), 6, 'sin sábados');
    assert.ok(s.minutes <= REQUEST.minutesPerDay);
  }
  assert.equal(body.remaining, AI_LIMITS.studentDailyMessages - STUDY.planCost);
  const usage = await used(db);
  assert.equal(usage?.messages, STUDY.planCost);
  assert.ok(usage!.neurons > 0 && usage!.neurons < 100, `neuronas: ${usage?.neurons}`);
});

test('proponer con cambios: la IA rehace el plan con lo que pide el alumno', async () => {
  const { call } = await setup();
  const first = await call({ action: 'propose', request: REQUEST });
  const previous = first.body.sessions.map((s: any) => ({ date: s.date, title: s.title }));
  const { status, body } = await call({ action: 'propose', request: REQUEST, changes: 'Más ejercicios y menos teoría', previous });
  assert.equal(status, 200);
  assert.ok(body.sessions.some((s: any) => s.title.includes('(cambiado)')));
});

test('pedir cambios: la IA puede cambiar temas, minutos y descansos, y el plan sale ya con ellos', async () => {
  const { call } = await setup();
  const first = await call({ action: 'propose', request: REQUEST });
  const previous = first.body.sessions.map((s: any) => ({ date: s.date, title: s.title }));
  // Para el proveedor falso, «#temas:…», «#minutos:…» y «#descanso:…» son los ajustes que devuelve.
  const changes = 'Solo integrales, dos horas al día y libres los fines de semana #temas:Integrales y áreas|Astrología #minutos:120 #descanso:0,6';
  const { status, body } = await call({ action: 'propose', request: REQUEST, changes, previous });
  assert.equal(status, 200, JSON.stringify(body));
  assert.deepEqual(body.request.topics, ['Integrales y áreas']);
  assert.equal(body.request.minutesPerDay, 120);
  assert.deepEqual(body.request.restDays, [0, 6]);
  assert.deepEqual(body.adjusted.sort(), ['minutesPerDay', 'restDays', 'topics']);
  const weekend = body.sessions.filter((s: any) => [0, 6].includes(new Date(s.date + 'T12:00:00Z').getUTCDay()));
  assert.deepEqual(weekend, []);
  assert.ok(body.sessions.every((s: any) => s.minutes <= 120));
  assert.ok(body.sessions.some((s: any) => s.minutes > 90), 'con los minutos nuevos');
  // Sin ajustes, el plan de siempre.
  const plain = await call({ action: 'propose', request: REQUEST, changes: 'Más ejercicios', previous });
  assert.equal(plain.body.request, undefined);
});

test('texto libre del plan: va a la IA y se guarda con el plan', async () => {
  const s = await setup();
  const request = { ...REQUEST, notes: 'Solo integrales indefinidas #eco' };
  const proposal = await s.call({ action: 'propose', request });
  assert.equal(proposal.status, 200);
  assert.ok(proposal.body.sessions.some((x: any) => x.title.includes('Solo integrales indefinidas')), 'la IA lo ha recibido');
  const saved = await s.call({ action: 'save', request, sessions: proposal.body.sessions.slice(0, 3) });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.body.plan.notes, 'Solo integrales indefinidas #eco');
  const { body } = await s.get();
  assert.equal(body.plans[0].notes, 'Solo integrales indefinidas #eco');
});

test('proponer sin IA o si la IA falla: el plan de reserva, sin gastar preguntas', async () => {
  const offline = await setup(null);
  const a = await offline.call({ action: 'propose', request: REQUEST });
  assert.equal(a.status, 200);
  assert.equal(a.body.fallback, true);
  assert.ok(a.body.sessions.length > 0);
  assert.equal(await used(offline.db), null);

  const broken: AiProvider = {
    name: 'rota',
    stream: () =>
      (async function* () {
        throw new Error('caída');
      })(),
  };
  const failing = await setup(broken);
  const b = await failing.call({ action: 'propose', request: REQUEST });
  assert.equal(b.status, 200);
  assert.equal(b.body.fallback, true);
  assert.equal((await used(failing.db))?.messages, 0, 'no cuenta');
  // Si pedía cambios, que lo vuelva a intentar (no le cambia el plan por otro).
  const c = await failing.call({ action: 'propose', request: REQUEST, changes: 'Más ejercicios', previous: [{ date: DAY, title: 'Teoría' }] });
  assert.equal(c.status, 502);
});

test('proponer: fechas imposibles', async () => {
  const { call } = await setup();
  assert.equal((await call({ action: 'propose', request: { ...REQUEST, examDate: DAY } })).status, 400);
  const rest = await call({ action: 'propose', request: { ...REQUEST, examDate: '2027-01-11', restDays: [0] } });
  assert.equal(rest.status, 400);
  assert.match(rest.body.error, /descanso/);
});

async function savedPlan(s: Awaited<ReturnType<typeof setup>>) {
  const proposed = await s.call({ action: 'propose', request: REQUEST });
  const saved = await s.call({ action: 'save', request: REQUEST, sessions: proposed.body.sessions });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  return saved.body.plan;
}

test('guardar: el plan y sus sesiones en la Agenda (source plan, tipo estudio); se listan con su tipo y tema', async () => {
  const s = await setup();
  const plan = await savedPlan(s);
  assert.equal(plan.subject, 'matematicas');
  const rows = await s.db
    .prepare("SELECT id, kind, source, subject, notes, start, end FROM entries WHERE user_id='ana' ORDER BY date")
    .all<{ id: string; kind: string; source: string; subject: string; notes: string; start: string; end: string }>();
  assert.equal(rows.results.length, plan.sessions.length);
  assert.ok(rows.results.every(r => r.kind === 'study' && r.source === 'plan' && r.subject === 'matematicas' && r.id.startsWith(`estudio-${plan.id}-`)));
  assert.equal(rows.results[0].start, '17:00');
  assert.equal(rows.results[0].end, '18:30');
  assert.equal(plan.sessions[0].kind, 'teoria');
  assert.equal(plan.sessions[0].topic, 'Derivadas y aplicaciones');
  const list = await s.get();
  assert.equal(list.body.plans.length, 1);
  assert.deepEqual(list.body.costs, { plan: STUDY.planCost, generate: STUDY.generateCost, correct: STUDY.correctCost });
  assert.equal(list.body.today, DAY);
  // Lo de Luis, aparte.
  assert.equal((await s.get('', 'luis')).body.plans.length, 0);
});

test('guardar: sesiones fuera de las fechas del plan, no', async () => {
  const { call } = await setup();
  const session = { date: '2027-01-24', start: '17:00', minutes: 60, title: 'El día del examen', topic: '', kind: 'repaso' };
  const r = await call({ action: 'save', request: REQUEST, sessions: [session] });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /víspera/);
  const past = await call({ action: 'save', request: REQUEST, sessions: [{ ...session, date: '2027-01-09' }] });
  assert.equal(past.status, 400);
});

test('reorganizar: lo que no se hizo pasa a partir de hoy, en orden; lo hecho se queda', async () => {
  const s = await setup();
  const plan = await savedPlan(s);
  // Hace el primer día y no los dos siguientes; tres días después, reorganiza.
  await s.db.prepare("UPDATE entries SET status='done' WHERE id=?").bind(plan.sessions[0].id).run();
  s.clock.now = new Date('2027-01-13T10:00:00Z');
  const r = await s.call({ action: 'replan', id: plan.id });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.moved > 0);
  const sessions = r.body.plan.sessions;
  assert.equal(sessions[0].date, '2027-01-10', 'lo hecho no se mueve');
  const pending = sessions.filter((x: any) => x.status !== 'done');
  assert.ok(pending.every((x: any) => x.date >= '2027-01-13' && x.date < REQUEST.examDate));
  assert.equal(pending[0].id, plan.sessions[1].id, 'en el mismo orden');
  // Ya está todo al día: nada que mover.
  assert.equal((await s.call({ action: 'replan', id: plan.id })).status, 422);
});

test('borrar un plan: se van las sesiones sin hacer; las hechas se quedan en la Agenda', async () => {
  const s = await setup();
  const plan = await savedPlan(s);
  await s.db.prepare("UPDATE entries SET status='done' WHERE id=?").bind(plan.sessions[0].id).run();
  assert.equal((await s.call({ action: 'delete', id: plan.id }, 'luis')).status, 404, 'no es suyo');
  assert.equal((await s.call({ action: 'delete', id: plan.id })).status, 200);
  const left = await s.db.prepare("SELECT id FROM entries WHERE user_id='ana'").all<{ id: string }>();
  assert.deepEqual(
    left.results.map(r => r.id),
    [plan.sessions[0].id],
  );
  assert.equal((await s.get()).body.plans.length, 0);
});

test('simulacro con exámenes reales: estructura del examen, sin gastar preguntas, da prioridad a lo no hecho', async () => {
  const s = await setup();
  const data = JSON.parse(await readFile(new URL('./pau-data/matematicas.json', WEB), 'utf8'));
  // Marca como hechos casi todos los de Derivadas: los que salen tienen que ser de los no hechos.
  // Solo de Derivadas (los que mezclan otro tema ya no salen: los temas mandan).
  const derivadas = data.exercises.filter((e: any) => e.topics.length === 1 && e.topics[0] === 'Derivadas y aplicaciones').map((e: any) => e.id);
  const keep = new Set(derivadas.slice(0, 4));
  for (const id of derivadas)
    if (!keep.has(id)) await s.db.prepare("INSERT INTO progress (user_id,id,status,updated_at) VALUES ('ana',?,'done','x')").bind(id).run();
  const r = await s.call({ action: 'simulacro', subject: 'matematicas', topics: ['Derivadas y aplicaciones'], origin: 'real', count: 2, minutes: 45 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const sim = r.body.simulacro;
  assert.equal(sim.origin, 'real');
  assert.equal(sim.exercises.length, 2);
  assert.ok(sim.exercises.every((e: any) => e.kind === 'real' && keep.has(e.id)));
  assert.equal(
    sim.exercises.reduce((sum: number, e: any) => sum + e.points, 0),
    10,
  );
  assert.equal(await used(s.db), null, 'no gasta preguntas');
  // El siguiente no repite los que ya le salieron.
  const again = await s.call({ action: 'simulacro', subject: 'matematicas', topics: ['Derivadas y aplicaciones'], origin: 'real', count: 2, minutes: 45 });
  const before = new Set(sim.exercises.map((e: any) => e.id));
  assert.ok(again.body.simulacro.exercises.every((e: any) => !before.has(e.id)));
});

test('simulacro con exámenes reales: asignaturas sin PAU y temas sin ejercicios', async () => {
  const { call } = await setup();
  const first = await call({ action: 'simulacro', subject: 'matematicas-1', topics: [], origin: 'real', count: 3, minutes: 60 });
  assert.equal(first.status, 422);
  assert.match(first.body.error, /Generados por IA/);
  const none = await call({ action: 'simulacro', subject: 'matematicas', topics: ['Un tema que no existe'], origin: 'real', count: 2, minutes: 60 });
  assert.equal(none.status, 422);
});

test('simulacro generado por IA: cuesta lo de config.ts, partes del examen y sin soluciones hasta corregir', async () => {
  const s = await setup();
  const r = await s.call({ action: 'simulacro', subject: 'matematicas', topics: ['Derivadas y aplicaciones'], origin: 'ia', count: 4, minutes: 90, level: 8 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const sim = r.body.simulacro;
  assert.equal(sim.origin, 'ia');
  assert.equal(sim.level, 8);
  assert.equal(sim.exercises.length, 4);
  // Los temas mandan: las cuatro partes, de Derivadas (nada de álgebra ni geometría).
  assert.deepEqual(
    sim.exercises.map((e: any) => e.part),
    [1, 2, 3, 4].map(n => `Ejercicio ${n} · Derivadas y aplicaciones`),
  );
  assert.ok(sim.exercises.every((e: any) => e.kind === 'ia' && e.statement.includes('$') && e.solution === '' && e.criteria === ''));
  assert.equal((await used(s.db))?.messages, STUDY.generateCost);
  const stored = await s.db.prepare('SELECT exercises FROM simulacros WHERE id=?').bind(sim.id).first<string>('exercises');
  assert.ok(JSON.parse(stored!)[0].solution.length > 10, 'la solución se guarda para corregir');
  const read = await s.get('?simulacro=' + sim.id);
  assert.equal(read.body.simulacro.exercises[0].solution, '');
  assert.equal((await s.get('?simulacro=' + sim.id, 'luis')).status, 404);
  // Más de los que se pueden generar: los de config.ts.
  const big = await s.call({ action: 'simulacro', subject: 'fisica-quimica-1', topics: [], origin: 'ia', count: 8, minutes: 90, level: 5 });
  assert.equal(big.body.simulacro.exercises.length, STUDY.maxGenerated);
  assert.equal(big.body.simulacro.exercises[0].part, 'Ejercicio 1');
});

test('simulacro real con temas: nada de otros temas; con el texto libre, solo los tipos que pide', async () => {
  const s = await setup();
  const topics = ['Límites y continuidad', 'Derivadas y aplicaciones', 'Integrales y áreas'];
  for (let i = 0; i < 5; i++) {
    const r = await s.call({ action: 'simulacro', subject: 'matematicas', topics, origin: 'real', count: 4, minutes: 90 });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const data = JSON.parse(await readFile(new URL('./pau-data/matematicas.json', WEB), 'utf8'));
    const byId = new Map(data.exercises.map((e: any) => [e.id, e]));
    for (const e of r.body.simulacro.exercises) assert.ok((byId.get(e.id) as any).topics.every((t: string) => topics.includes(t)), e.id);
  }
  // Tipos clasificados (D1) de dos integrales: «por partes» solo saca esas.
  const data = JSON.parse(await readFile(new URL('./pau-data/matematicas.json', WEB), 'utf8'));
  const integrales = data.exercises.filter((e: any) => e.topics.length === 1 && e.topics[0] === 'Integrales y áreas' && !e.types?.length).slice(0, 3);
  const types = [[{ topic: 'Integrales y áreas', type: 'Por partes' }], [{ topic: 'Integrales y áreas', type: 'Por partes' }], [{ topic: 'Integrales y áreas', type: 'Racionales' }]];
  for (const [i, e] of integrales.entries()) {
    await s.db
      .prepare("INSERT INTO exercise_transcriptions (exercise_id, subject, queue, images, status, stage, text, types) VALUES (?, 'matematicas', ?, '[]', 'hecho', 'fin', 'x', ?)")
      .bind(e.id, i, JSON.stringify(types[i]))
      .run();
  }
  const r = await s.call({
    action: 'simulacro',
    subject: 'matematicas',
    topics: ['Integrales y áreas'],
    notes: 'Solo integrales por partes',
    origin: 'real',
    count: 4,
    minutes: 60,
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.simulacro.exercises.map((e: any) => e.id).sort(), [integrales[0].id, integrales[1].id].sort());
  const none = await s.call({ action: 'simulacro', subject: 'matematicas', topics: ['Integrales y áreas'], notes: 'cambio de variable', origin: 'real', count: 2, minutes: 60 });
  assert.equal(none.status, 422);
  assert.match(none.body.error, /lo que pides/);
});

async function realSimulacro(s: Awaited<ReturnType<typeof setup>>) {
  const r = await s.call({ action: 'simulacro', subject: 'matematicas', topics: [], origin: 'real', count: 4, minutes: 90 });
  assert.equal(r.status, 200);
  return r.body.simulacro;
}

test('corregir: nota del ejercicio con qué está bien y qué falla; una vez corregido no vuelve a gastar', async () => {
  const s = await setup();
  const sim = await realSimulacro(s);
  const r = await s.call({ action: 'correct', id: sim.id, index: 0, answer: 'Derivo y igualo a cero: x = 1.' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.result.score, 1.3);
  assert.ok(r.body.result.good && r.body.result.wrong && r.body.result.tip);
  assert.equal(r.body.result.answer, 'Derivo y igualo a cero: x = 1.');
  assert.equal((await used(s.db))?.messages, STUDY.correctCost);
  const again = await s.call({ action: 'correct', id: sim.id, index: 0, answer: 'Otra cosa #perfecto' });
  assert.deepEqual(again.body.result, r.body.result);
  assert.equal((await used(s.db))?.messages, STUDY.correctCost, 'no vuelve a gastar');
  // Con foto: gasta además una foto del cupo; la foto no se guarda.
  const photo = await s.call({ action: 'correct', id: sim.id, index: 1, answer: '', photo: JPEG });
  assert.equal(photo.status, 200, JSON.stringify(photo.body));
  assert.equal(photo.body.result.photo, true);
  assert.match(photo.body.result.wrong, /foto/);
  assert.equal((await used(s.db))?.photos, 1);
  const stored = await s.db.prepare('SELECT results FROM simulacros WHERE id=?').bind(sim.id).first<string>('results');
  assert.ok(!stored!.includes('base64'));
  // Sin respuesta: un 0, sin IA.
  const blank = await s.call({ action: 'correct', id: sim.id, index: 2, answer: '   ' });
  assert.equal(blank.body.result.score, 0);
  assert.equal((await used(s.db))?.messages, 2 * STUDY.correctCost);
  assert.equal((await s.call({ action: 'correct', id: sim.id, index: 7, answer: 'x' })).status, 400);
});

test('corregir: si la IA falla, no cuenta; sin preguntas, aviso de límite', async () => {
  const s = await setup();
  const sim = await realSimulacro(s);
  const r = await s.call({ action: 'correct', id: sim.id, index: 0, answer: 'Mi respuesta #fallo' });
  assert.equal(r.status, 502);
  assert.equal((await used(s.db))?.messages, 0);
  await saveLimits(s.db, { studentDailyMessages: 1 });
  assert.equal((await s.call({ action: 'correct', id: sim.id, index: 0, answer: 'Bien' })).status, 200);
  const out = await s.call({ action: 'correct', id: sim.id, index: 1, answer: 'Bien' });
  assert.equal(out.status, 429);
  assert.equal(out.body.limit, true);
  assert.equal(out.body.error, LIMIT_MESSAGES.student);
});

// Para el proveedor falso, «SIN2» en la foto es que el ejercicio 2 no está en la hoja.
const SHEET = 'data:image/jpeg;base64,/9j/4AAA';
const SHEET_WITHOUT_2 = 'data:image/jpeg;base64,/9j/4ASIN2AA';

test('hoja entera: corrige de una vez lo que falta (no lo ya corregido); lo que no está en la foto no gasta', async () => {
  const s = await setup();
  const sim = await realSimulacro(s);
  // El 1 ya se ha corregido en el chat: no se vuelve a corregir ni a pagar.
  const first = await s.call({ action: 'correct', id: sim.id, index: 0, answer: 'Todo #perfecto' });
  assert.equal(first.status, 200);
  const r = await s.call({ action: 'correct_sheet', id: sim.id, photos: [SHEET, SHEET_WITHOUT_2] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(Object.keys(r.body.results).sort(), ['2', '3']);
  assert.deepEqual(r.body.missing, [1]);
  assert.equal(r.body.results['2'].photo, true);
  assert.ok(r.body.results['2'].read, 'lo leído en la foto');
  assert.ok(r.body.results['2'].score <= sim.exercises[2].points);
  // 1 del chat + 2 de la hoja; las 2 fotos, del cupo.
  assert.equal((await used(s.db))?.messages, 3 * STUDY.correctCost);
  assert.equal((await used(s.db))?.photos, 2);
  const stored = await s.db.prepare('SELECT results FROM simulacros WHERE id=?').bind(sim.id).first<string>('results');
  assert.ok(!stored!.includes('base64'), 'las fotos no se guardan');
  // El que faltaba se puede responder después en el chat.
  assert.equal((await s.call({ action: 'correct', id: sim.id, index: 1, answer: 'x = 3' })).status, 200);
  // Ya no queda nada: no gasta.
  const again = await s.call({ action: 'correct_sheet', id: sim.id, photos: [SHEET] });
  assert.deepEqual(again.body, { results: {}, missing: [] });
  assert.equal((await used(s.db))?.photos, 2);
});

test('hoja entera: como mucho 2 fotos; si la IA falla o no encuentra nada, no gasta', async () => {
  const s = await setup();
  const sim = await realSimulacro(s);
  assert.equal((await s.call({ action: 'correct_sheet', id: sim.id, photos: [] })).status, 400);
  assert.equal((await s.call({ action: 'correct_sheet', id: sim.id, photos: [SHEET, SHEET, SHEET] })).status, 400);
  const nothing = await s.call({ action: 'correct_sheet', id: sim.id, photos: ['data:image/jpeg;base64,/9j/SIN1SIN2SIN3SIN4'] });
  assert.equal(nothing.status, 422);
  assert.match(nothing.body.error, /foto/);
  assert.equal((await used(s.db))?.messages ?? 0, 0);
  assert.equal((await used(s.db))?.photos ?? 0, 0);
  const broken = await setup({ ...fakeProvider(), complete: async () => Promise.reject(new Error('caída')) });
  const other = await realSimulacro(broken);
  assert.equal((await broken.call({ action: 'correct_sheet', id: other.id, photos: [SHEET] })).status, 502);
  assert.equal((await used(broken.db))?.messages ?? 0, 0);
});

test('hoja entera: dos fotos grandes caben, más no', async () => {
  const s = await setup();
  const sim = await realSimulacro(s);
  const big = SHEET + 'A'.repeat(Math.floor((AI_LIMITS.photo.maxChars - SHEET.length) / 4) * 4);
  const r = await s.call({ action: 'correct_sheet', id: sim.id, photos: [big, big] });
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
  const tooBig = await s.call({ action: 'correct_sheet', id: sim.id, photos: [big + 'AAAA', big] });
  assert.equal(tooBig.status, 400);
});

test('terminar: nota sobre 10, lo no respondido con 0, ejercicios hechos y racha; después ya no se corrige', async () => {
  const s = await setup();
  const sim = await realSimulacro(s);
  await s.call({ action: 'correct', id: sim.id, index: 0, answer: 'Todo #perfecto' });
  await s.call({ action: 'correct', id: sim.id, index: 1, answer: 'La mitad' });
  // Alguien ya tenía uno marcado «para repasar»: no se le cambia.
  await s.db.prepare("INSERT INTO progress (user_id,id,status,updated_at) VALUES ('ana',?,'review','x')").bind(sim.exercises[1].id).run();
  const r = await s.call({ action: 'finish', id: sim.id, seconds: 1800 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const points = sim.exercises.map((e: any) => e.points);
  const expected = Math.round(((points[0] + Math.round((points[1] / 2) * 10) / 10) / 10) * 100) / 10;
  assert.equal(r.body.simulacro.score, expected);
  assert.equal(r.body.simulacro.results['3'].wrong, 'Sin respuesta.');
  const progress = await s.db.prepare("SELECT id,status FROM progress WHERE user_id='ana' ORDER BY id").all<{ id: string; status: string }>();
  assert.deepEqual(Object.fromEntries(progress.results.map(p => [p.id, p.status])), { [sim.exercises[0].id]: 'done', [sim.exercises[1].id]: 'review' });
  assert.equal(await s.db.prepare("SELECT count(*) AS n FROM activity_days WHERE user_id='ana'").first<number>('n'), 1);
  assert.equal((await s.call({ action: 'correct', id: sim.id, index: 2, answer: 'Tarde' })).status, 409);
  assert.equal((await s.call({ action: 'finish', id: sim.id, seconds: 10 })).status, 409);
  const history = (await s.get()).body.simulacros;
  assert.equal(history.length, 1);
  assert.equal(history[0].status, 'corregido');
  assert.equal(history[0].count, 4);
  assert.equal(history[0].corrected, 4);
  assert.equal(history[0].seconds, 1800);
});

test('terminar un simulacro generado: ya se ven las soluciones', async () => {
  const s = await setup();
  const r = await s.call({ action: 'simulacro', subject: 'fisica', topics: [], origin: 'ia', count: 2, minutes: 45, level: 9 });
  const sim = r.body.simulacro;
  await s.call({ action: 'correct', id: sim.id, index: 0, answer: 'Respuesta' });
  const done = await s.call({ action: 'finish', id: sim.id, seconds: 60 });
  assert.ok(done.body.simulacro.exercises[0].solution.length > 10);
  assert.ok((await s.get('?simulacro=' + sim.id)).body.simulacro.exercises[0].criteria.length > 10);
  assert.equal((await s.call({ action: 'delete_simulacro', id: sim.id })).status, 200);
  assert.equal((await s.get('?simulacro=' + sim.id)).status, 404);
});

test('peticiones: otro origen, demasiado grandes o no válidas', async () => {
  const { call, deps } = await setup();
  assert.equal((await call({ action: 'delete', id: crypto.randomUUID() }, 'ana', 'https://otra.web')).status, 403);
  assert.equal((await call({ action: 'nada' })).status, 400);
  assert.equal((await call({ action: 'simulacro', subject: 'general', topics: [], origin: 'ia', count: 2, minutes: 60 })).status, 400);
  const huge = await handlePlan(
    new Request(ORIGIN + '/api/plan', {
      method: 'POST',
      headers: { origin: ORIGIN },
      body: JSON.stringify({ action: 'propose', request: REQUEST, changes: 'x'.repeat(40_000) }),
    }),
    'ana',
    deps,
  );
  assert.equal(huge.status, 413);
});
