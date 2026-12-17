import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { PauSubjectData } from './pau-model.ts';
import { EXERCISE_TYPES, MAX_TYPES, parseTypeAnswer, typeListSignature, typeOptions, typeTopics, typesFromNotes, withTypes } from './pau-types.ts';
import { mark, parseTypeBatch, typeParts } from './ai/transcribe.ts';

const data = (subject: string) => JSON.parse(readFileSync(new URL(`../../web/pau-data/${subject}.json`, import.meta.url), 'utf8')) as PauSubjectData;

test('las listas de tipos usan los temas tal como están en la Biblioteca, sin tipos repetidos', () => {
  for (const [subject, lists] of Object.entries(EXERCISE_TYPES)) {
    const topics = new Set(data(subject).exercises.flatMap(exercise => exercise.topics));
    for (const [topic, types] of Object.entries(lists)) {
      assert.ok(topics.has(topic), `${subject}: el tema «${topic}» no está en web/pau-data`);
      assert.ok(types.length >= 2, `${subject} · ${topic}: al menos dos tipos`);
      assert.equal(new Set(types).size, types.length, `${subject} · ${topic}: tipos repetidos`);
    }
  }
});

test('temas que se clasifican: los que tienen lista y no tienen ya un tipo puesto a mano', () => {
  assert.deepEqual(typeTopics('matematicas', { topics: ['Integrales y áreas', 'Tema sin lista'] }), ['Integrales y áreas']);
  assert.deepEqual(
    typeTopics('matematicas', { topics: ['Derivadas y aplicaciones', 'Integrales y áreas'], types: [{ topic: 'Derivadas y aplicaciones', type: 'Optimización' }] }),
    ['Integrales y áreas'],
  );
  assert.deepEqual(typeTopics('asignatura-sin-listas', { topics: ['Algo'] }), []);
  const options = typeOptions('matematicas', ['Integrales y áreas']);
  assert.deepEqual(options[0], { topic: 'Integrales y áreas', type: 'Por partes' });
  assert.ok(options.some(option => option.type === 'Área entre curvas'));
});

test('leer la respuesta: números de la lista, sin repetir y como mucho 3; 0 si no encaja; null si no vale', () => {
  const options = typeOptions('matematicas', ['Integrales y áreas']);
  assert.deepEqual(parseTypeAnswer('2, 5', options), [options[1], options[4]]);
  assert.deepEqual(parseTypeAnswer('Tipos: 1 y 1', options), [options[0]]);
  assert.equal(parseTypeAnswer('1, 2, 3, 4', options)!.length, MAX_TYPES);
  assert.deepEqual(parseTypeAnswer('0', options), []);
  assert.equal(parseTypeAnswer('ninguno', options), null);
  assert.equal(parseTypeAnswer('99', options), null);
});

test('firma de las listas: la misma mientras no cambien', () => {
  assert.match(typeListSignature('matematicas')!, /^[0-9a-f]{8}$/);
  assert.equal(typeListSignature('matematicas'), typeListSignature('matematicas'));
  assert.notEqual(typeListSignature('matematicas'), typeListSignature('fisica'));
  assert.equal(typeListSignature('no-existe'), null);
});

test('petición de clasificar: cada ejercicio con su marca, sus tipos numerados y el enunciado', () => {
  const options = typeOptions('matematicas', ['Integrales y áreas']);
  const [part] = typeParts('matematicas', [
    { options, text: 'Calcula $\\int x e^x\\,dx$.' },
    { options, text: 'x'.repeat(4000) },
  ]);
  const text = (part as { text: string }).text;
  assert.match(text, /Matemáticas II/);
  assert.match(text, /Son 2 ejercicios/);
  assert.ok(text.includes(`${mark(0)}\nTipos posibles:\n1. Integrales y áreas → Por partes\n2. Integrales y áreas → Cambio de variable`));
  assert.ok(text.includes('Calcula $\\int x e^x\\,dx$.'));
  assert.ok(text.length < 7000, 'los enunciados largos se recortan');
  assert.deepEqual(parseTypeBatch(`${mark(1)} 3\n\n${mark(0)}\n1, 2`, 2), ['1, 2', '3']);
  assert.deepEqual(parseTypeBatch('nada', 2), [null, null]);
});

test('con los tipos clasificados: los puestos a mano mandan y solo cuentan los de sus temas', () => {
  const exercise = { topics: ['Integrales y áreas', 'Derivadas y aplicaciones'], types: [{ topic: 'Integrales y áreas', type: 'Por partes' }] };
  const merged = withTypes(exercise, [
    { topic: 'Integrales y áreas', type: 'Racionales' },
    { topic: 'Derivadas y aplicaciones', type: 'Optimización' },
    { topic: 'Otro tema', type: 'Lo que sea' },
  ]);
  assert.deepEqual(merged.types, [
    { topic: 'Integrales y áreas', type: 'Por partes' },
    { topic: 'Derivadas y aplicaciones', type: 'Optimización' },
  ]);
  assert.equal(withTypes(exercise, []), exercise, 'sin tipos, el mismo objeto');
  assert.equal(withTypes(exercise, null), exercise);
});

test('tipos en el texto libre: «solo integrales indefinidas, por partes y cambio de variable»', () => {
  assert.deepEqual(typesFromNotes('matematicas', ['Integrales y áreas'], 'solo integrales indefinidas, por partes y cambio de variable'), [
    { topic: 'Integrales y áreas', type: 'Por partes' },
    { topic: 'Integrales y áreas', type: 'Cambio de variable' },
  ]);
  // Sin tildes ni mayúsculas, y sin temas elegidos busca en todos los de la asignatura.
  assert.deepEqual(typesFromNotes('matematicas', [], 'quiero OPTIMIZACION'), [{ topic: 'Derivadas y aplicaciones', type: 'Optimización' }]);
  assert.deepEqual(typesFromNotes('matematicas', ['Integrales y áreas'], 'quiero optimización'), [], 'solo los de los temas elegidos');
  assert.deepEqual(typesFromNotes('matematicas', [], ''), []);
  assert.deepEqual(typesFromNotes('no-existe', [], 'por partes'), []);
});
