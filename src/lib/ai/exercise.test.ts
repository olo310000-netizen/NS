import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { migrate } from '../migrations.ts';
import { schemaSql, testDb } from '../test-d1.ts';
import { loadExerciseContext, type AssetFetcher } from './exercise.ts';
import { exerciseContextText } from './prompts.ts';

const WEB = new URL('../../../web/', import.meta.url);

/** Sirve los archivos de web/ como lo haría el binding ASSETS. */
function diskAssets(log: string[] = []): AssetFetcher {
  return async path => {
    log.push(path);
    try {
      return new Response(await readFile(new URL('.' + path, WEB)));
    } catch {
      return new Response('No encontrado', { status: 404 });
    }
  };
}

test('ejercicio con solución oficial: imagen del enunciado y solución marcada como oficial', async () => {
  const context = await loadExerciseContext(diskAssets(), 'biologia', 'biologia-2023-extraordinaria-original-1');
  assert.ok(context);
  assert.equal(context.subjectName, 'Biología');
  assert.equal(context.year, 2023);
  assert.equal(context.wholePage, false);
  assert.equal(context.solution?.official, true);
  assert.equal(context.solution?.source, 'Comisión de Biología de Andalucía');
  assert.deepEqual(
    context.images.map(image => image.kind),
    ['enunciado'],
  );
  assert.match(context.images[0].url, /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/]+=*$/);
});

test('la imagen llega entera en base64', async () => {
  const context = await loadExerciseContext(diskAssets(), 'biologia', 'biologia-2023-extraordinaria-original-1');
  const data = await import('../../../web/pau-data/biologia.json', { with: { type: 'json' } });
  const exercise = data.default.exercises.find((e: { id: string }) => e.id === 'biologia-2023-extraordinaria-original-1')!;
  const bytes = await readFile(new URL('.' + exercise.images[0], WEB));
  const base64 = context!.images[0].url.split(',')[1];
  assert.equal(Buffer.from(base64, 'base64').equals(bytes), true);
});

test('Filosofía: página entera con el texto del examen y de los criterios sacado del PDF', async () => {
  const context = await loadExerciseContext(diskAssets(), 'filosofia', 'filosofia-2026-ea809a8cd0-p1-559a89');
  assert.ok(context);
  assert.equal(context.wholePage, true);
  assert.ok(context.examText && context.examText.length > 200, 'falta el texto del examen');
  assert.ok(context.criteriaText && context.criteriaText.length > 200, 'falta el texto de los criterios');
  assert.equal(context.solution?.official, false);
});

test('Inglés: la clave oficial del examen llega en texto', async () => {
  const context = await loadExerciseContext(diskAssets(), 'ingles', 'ingles-2026-08eef615c8054b-comprension-lectora');
  assert.ok(context);
  assert.match(context.officialKey ?? '', /^A1: C$/m);
  assert.match(context.officialKey ?? '', /^A3: FALSE \(lines 7-8\)$/m);
});

test('Matemáticas: después del enunciado van los recortes de los criterios oficiales', async () => {
  const data = await import('../../../web/pau-data/matematicas.json', { with: { type: 'json' } });
  const exercise = data.default.exercises.find((e: { images: string[]; criteriaImages?: string[] }) => e.images.length === 2 && e.criteriaImages?.length === 2)!;
  const context = await loadExerciseContext(diskAssets(), 'matematicas', exercise.id);
  assert.deepEqual(
    context!.images.map(image => image.kind),
    ['enunciado', 'enunciado', 'criterios', 'criterios'],
  );
});

test('Dibujo: el enunciado en texto llega; la solución en SVG no (los modelos solo leen PNG, JPEG o WebP)', async () => {
  const log: string[] = [];
  const context = await loadExerciseContext(diskAssets(log), 'dibujo', 'dibujo-2026-ordinaria-1A · apartado 1');
  assert.ok(context);
  assert.equal(context.statement?.origin, 'resumen');
  assert.deepEqual(context.images, []);
  assert.equal(context.solution?.official, false);
  assert.equal(log.some(path => path.endsWith('.svg')), false);
});

test('sin solución: no inventa una', async () => {
  const context = await loadExerciseContext(diskAssets(), 'quimica', 'quimica-2023-extraordinaria-original-1');
  assert.ok(context);
  assert.equal(context.solution, undefined);
  assert.equal(context.officialKey, undefined);
});

test('ejercicio que no existe: null', async () => {
  assert.equal(await loadExerciseContext(diskAssets(), 'quimica', 'no-existe'), null);
});

test('asignatura no válida: null sin pedir ningún archivo', async () => {
  const log: string[] = [];
  assert.equal(await loadExerciseContext(diskAssets(log), '../secretos', 'x'), null);
  assert.equal(await loadExerciseContext(diskAssets(log), 'general', 'x'), null);
  assert.deepEqual(log, []);
});

test('los datos de cada asignatura se piden una sola vez', async () => {
  const log: string[] = [];
  const assets = diskAssets(log);
  await loadExerciseContext(assets, 'lengua', 'no-existe-1');
  await loadExerciseContext(assets, 'lengua', 'no-existe-2');
  assert.equal(log.filter(path => path === '/pau-data/lengua.json').length, 1);
});

test('si una imagen falla, sigue sin ella', async () => {
  const base = diskAssets();
  const assets: AssetFetcher = path => (path.endsWith('.png') || path.endsWith('.webp') ? Promise.resolve(new Response('', { status: 404 })) : base(path));
  const context = await loadExerciseContext(assets, 'biologia', 'biologia-2023-extraordinaria-original-1');
  assert.ok(context);
  assert.deepEqual(context.images, []);
});

test('con la transcripción fiable: el enunciado va en texto y sin su imagen; con figuras o dudosa, la imagen sigue', async () => {
  const d = testDb();
  await migrate(d, schemaSql());
  const add = (id: string, subject: string, text: string, status = 'hecho', stage = 'fin') =>
    d
      .prepare("INSERT INTO exercise_transcriptions (exercise_id, subject, queue, images, status, stage, text) VALUES (?, ?, 0, '[]', ?, ?, ?)")
      .bind(id, subject, status, stage, text)
      .run();
  const id = 'biologia-2023-extraordinaria-original-1';
  await add(id, 'biologia', 'A.1. a) Indique los tipos de moléculas [0,5].');
  const context = await loadExerciseContext(diskAssets(), 'biologia', id, d);
  assert.deepEqual(context?.statement, { text: 'A.1. a) Indique los tipos de moléculas [0,5].', origin: 'transcripcion' });
  assert.deepEqual(
    context!.images.map(image => image.kind),
    [],
    'sin la imagen del enunciado',
  );
  assert.match(exerciseContextText(context!), /ENUNCIADO EN TEXTO \(transcripción revisada del original/);

  await d.prepare("UPDATE exercise_transcriptions SET text = 'A.1. Observa: [FIGURA: célula animal]' WHERE exercise_id = ?").bind(id).run();
  const figure = await loadExerciseContext(diskAssets(), 'biologia', id, d);
  assert.deepEqual(
    figure!.images.map(image => image.kind),
    ['enunciado'],
    'con figura, también la imagen',
  );

  await d.prepare("UPDATE exercise_transcriptions SET status = 'dudoso', stage = 'revision' WHERE exercise_id = ?").bind(id).run();
  const doubtful = await loadExerciseContext(diskAssets(), 'biologia', id, d);
  assert.equal(doubtful!.statement, undefined, 'lo dudoso no se usa');
  assert.equal(doubtful!.images.length, 1);
});
