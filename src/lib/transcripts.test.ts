import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrate } from './migrations.ts';
import { schemaSql, testDb } from './test-d1.ts';
import { clearTranscriptCache, handleTranscripts, needsImage, readTranscript } from './transcripts.ts';

async function seeded() {
  const d = testDb();
  await migrate(d, schemaSql());
  const rows: [string, string, string, string, string | null, string | null, string | null][] = [
    // id, asignatura, estado, etapa, primera, segunda, tipos
    ['l1', 'lengua', 'hecho', 'fin', 'Primera', 'Segunda', '[{"topic":"Sintaxis","type":"Funciones sintácticas"}]'],
    ['l2', 'lengua', 'dudoso', 'fin', 'Dudosa', null, null],
    ['l3', 'lengua', 'hecho', 'segunda', 'Aún sin comparar', null, null],
    ['l4', 'lengua', 'hecho', 'fin', 'Sin tipo', null, '[]'],
    ['m1', 'matematicas', 'hecho', 'fin', 'De otra asignatura', null, null],
  ];
  for (const [id, subject, status, stage, text, text2, types] of rows) {
    await d
      .prepare("INSERT INTO exercise_transcriptions (exercise_id, subject, queue, images, status, stage, text, text2, types) VALUES (?, ?, 0, '[]', ?, ?, ?, ?, ?)")
      .bind(id, subject, status, stage, text, text2, types)
      .run();
  }
  return d;
}

const get = (query: string) => new Request('https://norte.test/api/enunciados' + query);

test('/api/enunciados: solo lo revisado y fiable de la asignatura, con la mejor transcripción y sus tipos', async () => {
  clearTranscriptCache();
  const d = await seeded();
  const response = await handleTranscripts(get('?asignatura=lengua'), d, new Date());
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Cache-Control')!, /private/);
  assert.deepEqual(await response.json(), {
    l1: { texto: 'Segunda', tipos: [{ topic: 'Sintaxis', type: 'Funciones sintácticas' }] },
    l4: { texto: 'Sin tipo', tipos: [] },
  });
  assert.deepEqual(await (await handleTranscripts(get('?asignatura=dibujo'), d, new Date())).json(), {});
});

test('/api/enunciados: una asignatura que no existe, error; y solo GET', async () => {
  const d = await seeded();
  assert.equal((await handleTranscripts(get('?asignatura=../x'), d, new Date())).status, 400);
  assert.equal((await handleTranscripts(get('?asignatura=general'), d, new Date())).status, 400);
  assert.equal((await handleTranscripts(new Request('https://norte.test/api/enunciados?asignatura=lengua', { method: 'POST' }), d, new Date())).status, 405);
});

test('/api/enunciados: se guarda unos minutos (la Biblioteca lo pide cada vez que se entra)', async () => {
  clearTranscriptCache();
  const d = await seeded();
  const at = new Date('2027-01-15T12:00:00Z');
  await handleTranscripts(get('?asignatura=lengua'), d, at);
  await d.prepare("UPDATE exercise_transcriptions SET review = 'Revisada' WHERE exercise_id = 'l1'").run();
  const soon: any = await (await handleTranscripts(get('?asignatura=lengua'), d, new Date(at.getTime() + 60_000))).json();
  assert.equal(soon.l1.texto, 'Segunda');
  const later: any = await (await handleTranscripts(get('?asignatura=lengua'), d, new Date(at.getTime() + 11 * 60_000))).json();
  assert.equal(later.l1.texto, 'Revisada');
});

test('un ejercicio: su transcripción fiable o null; la imagen va siempre en Arte, Dibujo y con figuras', async () => {
  const d = await seeded();
  assert.equal(await readTranscript(d, 'l1'), 'Segunda');
  assert.equal(await readTranscript(d, 'l2'), null);
  assert.equal(await readTranscript(d, 'l3'), null);
  assert.equal(await readTranscript(d, 'no-existe'), null);
  assert.equal(needsImage('arte', 'Comenta la obra.'), true);
  assert.equal(needsImage('matematicas', 'Observa [FIGURA: gráfica]'), true);
  assert.equal(needsImage('matematicas', 'Calcula la integral.'), false);
});
