import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { migrate } from '../migrations.ts';
import type { PauExercise, PauSubjectData } from '../pau-model.ts';
import { subjectIds } from '../subjects.ts';
import { schemaSql, testDb } from '../test-d1.ts';
import type { AssetFetcher } from './exercise.ts';
import { TOOL_NAMES } from './shared.ts';
import { TOOL_DEFS, runTool, type ToolContext } from './tools.ts';

const WEB = new URL('../../../web/', import.meta.url);
const diskAssets: AssetFetcher = async path => {
  try {
    return new Response(await readFile(new URL('.' + path, WEB)));
  } catch {
    return new Response('', { status: 404 });
  }
};
const real = async (subject: string) => JSON.parse(await readFile(new URL(`./pau-data/${subject}.json`, WEB), 'utf8')) as PauSubjectData;
const exists = async (path: string) => (await diskAssets(path)).ok;
const norm = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

async function setup(user = 'ana') {
  const db = testDb();
  await migrate(db, schemaSql());
  const ctx: ToolContext = { db, userId: user, assets: diskAssets };
  return { db, ctx };
}

async function run(name: string, args: unknown, ctx: ToolContext) {
  const out = await runTool(name, typeof args === 'string' ? args : JSON.stringify(args), ctx);
  return { ...out, data: JSON.parse(out.content) };
}

const mark = (db: D1Database, user: string, id: string, status: string) =>
  db.prepare('INSERT INTO progress (user_id, id, status, updated_at) VALUES (?, ?, ?, ?)').bind(user, id, status, '2027-01-01T10:00:00Z').run();

const grade = (db: D1Database, user: string, subject: string, mark: number) =>
  db
    .prepare(
      `INSERT INTO grade_items (user_id, id, subject, kind, term, category, title, date, mark, weight, entry_id, updated_at)
       VALUES (?, ?, ?, 'nota', 1, 'general', 'Examen del tema 3', '2026-11-20', ?, 1, '', '2026-11-20T10:00:00Z')`,
    )
    .bind(user, crypto.randomUUID(), subject, mark)
    .run();

test('las herramientas son las cuatro, con las asignaturas de la PAU', () => {
  assert.deepEqual(
    TOOL_DEFS.map(tool => tool.function.name),
    [...TOOL_NAMES],
  );
  const search = TOOL_DEFS.find(tool => tool.function.name === 'buscar_ejercicios')!;
  const properties = search.function.parameters.properties as Record<string, { enum?: string[] }>;
  assert.deepEqual(
    properties.asignatura.enum,
    subjectIds.filter(id => id !== 'general'),
  );
});

test('buscar_ejercicios: ejercicios reales del tema, como mucho 3, con sus tarjetas', async () => {
  const { ctx } = await setup();
  const out = await run('buscar_ejercicios', { asignatura: 'matematicas', tema: 'integrales' }, ctx);
  const data = await real('matematicas');
  const integral = (e: PauExercise) => e.topics.some(topic => norm(topic).includes('integral'));
  const list = out.data.ejercicios as { id: string; anio: number; numero: string }[];
  assert.ok(list.length >= 1 && list.length <= 3);
  assert.equal(out.data.total, data.exercises.filter(integral).length);
  for (const item of list) {
    const exercise = data.exercises.find(e => e.id === item.id);
    assert.ok(exercise, 'el ejercicio existe: ' + item.id);
    assert.ok(integral(exercise));
    assert.equal(item.anio, exercise.year);
    assert.equal(item.numero, exercise.number);
  }
  assert.deepEqual(
    out.cards.map(card => card.id),
    list.map(item => item.id),
  );
  for (const card of out.cards) {
    const exercise = data.exercises.find(e => e.id === card.id)!;
    assert.equal(card.subject, 'matematicas');
    assert.equal(card.year, exercise.year);
    assert.equal(card.session, exercise.session);
    assert.match(norm(card.topic), /integral/, 'la tarjeta enseña el tema buscado');
    assert.ok(card.image && (await exists(card.image)), 'la miniatura existe');
  }
});

test('buscar_ejercicios: entiende el nombre de la asignatura y el tema con otras palabras', async () => {
  const { ctx } = await setup();
  const out = await run('buscar_ejercicios', { asignatura: 'Química', tema: 'ácido base', cantidad: 2 }, ctx);
  assert.equal(out.data.ejercicios.length, 2);
  for (const item of out.data.ejercicios) assert.ok(item.temas.includes('Ácidos y bases'));
});

test('buscar_ejercicios: filtra por año y deja fuera lo hecho y lo ya enseñado', async () => {
  const { db, ctx } = await setup();
  const first = await run('buscar_ejercicios', { asignatura: 'biologia', tema: 'genética' }, ctx);
  const [a, b, c] = first.data.ejercicios.map((item: { id: string }) => item.id);
  await mark(db, 'ana', a, 'done');
  await mark(db, 'otro', b, 'done'); // lo de otro alumno no cuenta
  const next = await run('buscar_ejercicios', { asignatura: 'biologia', tema: 'genética', solo_no_hechos: true }, { ...ctx, shown: new Set([c]) });
  const ids = next.data.ejercicios.map((item: { id: string }) => item.id);
  assert.ok(!ids.includes(a), 'no sale el hecho');
  assert.ok(!ids.includes(c), 'no sale el ya enseñado');
  assert.ok(ids.includes(b), 'sale el que hizo otro alumno');
  for (const item of next.data.ejercicios) assert.equal(item.estado, 'sin hacer');

  const year = await run('buscar_ejercicios', { asignatura: 'biologia', tema: 'genética', anio: '2023' }, ctx);
  assert.ok(year.data.ejercicios.length > 0);
  for (const item of year.data.ejercicios) assert.equal(item.anio, 2023);
});

test('buscar_ejercicios: un tema que no hay da cero ejercicios y los temas que sí hay', async () => {
  const { ctx } = await setup();
  const out = await run('buscar_ejercicios', { asignatura: 'fisica', tema: 'astrología china' }, ctx);
  assert.deepEqual(out.data.ejercicios, []);
  assert.deepEqual(out.cards, []);
  assert.ok(out.data.temas_disponibles.includes('Óptica'));
});

test('temas_frecuentes: los mismos números que «Qué cae más» de la Biblioteca, con ejercicios por año y convocatoria', async () => {
  const { ctx } = await setup();
  const out = await run('temas_frecuentes', { asignatura: 'biologia' }, ctx);
  const data = await real('biologia');
  const frequency = data.frequency!;
  assert.equal(out.data.examenes, frequency.exams);
  assert.equal(out.data.aviso, undefined);
  const top = out.data.temas[0];
  const expected = frequency.topics.find(t => !t.generic)!;
  assert.equal(top.tema, expected.topic);
  assert.equal(top.examenes, expected.exams);
  assert.equal(top.porcentaje, `${Math.round((expected.exams / frequency.exams) * 100)} %`);
  assert.equal(top.ultima_vez, expected.last);
  const perYear = Object.values(top.por_anio as Record<string, Record<string, number>>).flatMap(calls => Object.values(calls));
  assert.equal(
    perYear.reduce((sum, n) => sum + n, 0),
    data.exercises.filter(e => e.topics.includes(top.tema)).length,
  );
  const exam2025 = data.exams.find(exam => exam.year === 2025 && exam.call === 'ordinaria')!;
  const topicIn2025 = data.exercises.find(e => e.examId === exam2025.id)!.topics[0];
  const row = out.data.temas.find((t: { tema: string }) => t.tema === topicIn2025);
  assert.ok(row.por_anio['2025'].ordinaria >= 1);
  assert.deepEqual(out.cards, []);
});

test('temas_frecuentes: si los temas no son fiables, lo dice y no da porcentajes', async () => {
  const { ctx } = await setup();
  const out = await run('temas_frecuentes', { asignatura: 'fisica' }, ctx);
  assert.match(out.data.aviso, /no están bien clasificados/);
  assert.ok(out.data.temas.length > 0);
  for (const row of out.data.temas) assert.equal(row.porcentaje, undefined);
});

test('mi_progreso: lo hecho, lo que hay que repetir, temas flojos y notas, solo del alumno que pregunta', async () => {
  const { db, ctx } = await setup();
  const data = await real('quimica');
  const byTopic = (topic: string) => data.exercises.filter(e => e.topics[0] === topic);
  const [done1, done2] = byTopic('Formulación');
  const [review] = byTopic('Equilibrio químico');
  await mark(db, 'ana', done1.id, 'done');
  await mark(db, 'ana', done2.id, 'done');
  await mark(db, 'ana', review.id, 'review');
  await mark(db, 'ana', 'matematicas-2026-cb77dd179f-p1-1', 'done'); // de otra asignatura
  const [other] = byTopic('Electroquímica');
  await mark(db, 'otro', other.id, 'review');
  await grade(db, 'ana', 'quimica', 4.25);
  await grade(db, 'otro', 'quimica', 9.5);

  const out = await run('mi_progreso', { asignatura: 'quimica' }, ctx);
  assert.equal(out.data.hechos, 2);
  assert.equal(out.data.a_repetir, 1);
  assert.equal(out.data.temas_flojos[0].tema, 'Equilibrio químico');
  const practice = out.data.para_practicar as { id: string; estado: string }[];
  assert.equal(practice[0].id, review.id);
  assert.ok(practice.length <= 3);
  assert.ok(practice.every(item => item.estado !== 'hecho'));
  assert.ok(!practice.some(item => item.id === other.id && item.estado === 'a repetir'));
  assert.deepEqual(
    out.cards.map(card => card.id),
    practice.map(item => item.id),
  );
  assert.deepEqual(
    out.data.notas.notas.map((n: { nota: number }) => n.nota),
    [4.25],
  );
  assert.equal(out.data.notas.media, 4.25);
  assert.ok(!out.content.includes('9.5'), 'no ve las notas de otro alumno');
});

test('mi_progreso sin nada marcado: recomienda ejercicios de los temas que más caen', async () => {
  const { ctx } = await setup();
  const out = await run('mi_progreso', { asignatura: 'fisica' }, ctx);
  assert.equal(out.data.hechos, 0);
  assert.equal(out.data.notas.notas.length, 0);
  assert.ok(out.data.para_practicar.length > 0);
  assert.equal(out.cards.length, out.data.para_practicar.length);
});

test('abrir_ejercicio: los datos de un ejercicio y sus imágenes', async () => {
  const { ctx } = await setup();
  const out = await run('abrir_ejercicio', { id: 'matematicas-2026-cb77dd179f-p1-1' }, ctx);
  assert.equal(out.data.asignatura, 'Matemáticas II');
  assert.equal(out.data.numero, 'Ejercicio 1');
  assert.match(out.data.enunciado, /jardinero/);
  assert.equal(out.cards.length, 1);
  assert.equal(out.cards[0].id, 'matematicas-2026-cb77dd179f-p1-1');
  assert.ok(out.images.length >= 1);
  for (const path of out.images) assert.ok(await exists(path));

  const missing = await run('abrir_ejercicio', { id: 'quimica-1999-no-existe' }, ctx);
  assert.ok(missing.data.error);
  assert.deepEqual(missing.cards, []);
});

test('datos que no valen: un error para la IA, sin romper nada', async () => {
  const { ctx } = await setup();
  for (const [name, args] of [
    ['buscar_ejercicios', { asignatura: 'astrologia' }],
    ['temas_frecuentes', {}],
    ['mi_progreso', 'esto no es JSON'],
    ['borrar_mis_datos', {}],
  ] as const) {
    const out = await run(name, args, ctx);
    assert.equal(typeof out.data.error, 'string', name);
    assert.deepEqual(out.cards, []);
  }
});

test('las herramientas solo leen: la base de datos no cambia', async () => {
  const { db, ctx } = await setup();
  await mark(db, 'ana', 'quimica-2023-extraordinaria-original-1', 'review');
  await grade(db, 'ana', 'quimica', 6);
  const snapshot = async () => {
    const tables = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all<{ name: string }>()).results;
    const dump: Record<string, unknown[]> = {};
    for (const { name } of tables) dump[name] = (await db.prepare(`SELECT * FROM "${name}"`).all()).results;
    return JSON.stringify(dump);
  };
  const before = await snapshot();
  await run('buscar_ejercicios', { asignatura: 'quimica', solo_no_hechos: true }, ctx);
  await run('temas_frecuentes', { asignatura: 'quimica' }, ctx);
  await run('mi_progreso', { asignatura: 'quimica' }, ctx);
  await run('abrir_ejercicio', { id: 'quimica-2023-extraordinaria-original-1' }, ctx);
  assert.equal(await snapshot(), before);
});
