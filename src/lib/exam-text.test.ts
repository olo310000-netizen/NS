import assert from 'node:assert/strict';
import { test } from 'node:test';
import { examPoints, parseExamText } from './exam-text.ts';

test('cabecera: «EJERCICIO 1. (2,5 puntos)» con sus puntos aparte, y los apartados con los suyos', () => {
  const text =
    'EJERCICIO 1. (2,5 puntos)\nLa producción de gas viene dada por $f(t) = 7 + e^{-(t-4)^2}$.\n\na) [2 puntos] Razona que varía entre 7 y 8.\n\nb) [0,5 puntos] Justifica que se estabiliza.';
  const exam = parseExamText(text);
  assert.equal(exam.instructions, null);
  assert.deepEqual(exam.pieces, [
    { type: 'heading', label: 'Ejercicio 1', points: '2,5 puntos' },
    { type: 'body', text: 'La producción de gas viene dada por $f(t) = 7 + e^{-(t-4)^2}$.' },
    { type: 'part', label: 'a)', text: 'Razona que varía entre 7 y 8.', points: '2 puntos' },
    { type: 'part', label: 'b)', text: 'Justifica que se estabiliza.', points: '0,5 puntos' },
  ]);
});

test('puntos al final del apartado, con punto decimal; y número con letra («2A.») como cabecera', () => {
  const exam = parseExamText('EJERCICIO 3 (2.5 puntos)\nConsidera la función.\na) Determina los intervalos. (1.25 puntos)\nb) Calcula $\\int_0^2 f$. (1.25 puntos)');
  assert.deepEqual(exam.pieces[0], { type: 'heading', label: 'Ejercicio 3', points: '2,5 puntos' });
  assert.deepEqual(exam.pieces[2], { type: 'part', label: 'a)', text: 'Determina los intervalos.', points: '1,25 puntos' });
  const second = parseExamText('2A. Justifique si son verdaderas o falsas:\n\na) Un proceso exotérmico.\nb) La sublimación.');
  assert.deepEqual(second.pieces[0], { type: 'heading', label: '2A', points: null });
  assert.deepEqual(second.pieces[1], { type: 'body', text: 'Justifique si son verdaderas o falsas:' });
  assert.equal(second.pieces.filter(piece => piece.type === 'part').length, 2);
});

test('una pregunta corta numerada: el número de cabecera y los puntos aparte', () => {
  const exam = parseExamText('2. Señale dos características de la corriente literaria citada en la cuestión anterior. (0.5 puntos)');
  assert.deepEqual(exam.pieces, [
    { type: 'heading', label: '2', points: '0,5 puntos' },
    { type: 'body', text: 'Señale dos características de la corriente literaria citada en la cuestión anterior.' },
  ]);
  // Con dos puntuaciones dentro, se quedan en el texto (no se sabe cuál es la del ejercicio).
  const two = parseExamText('2. Explique la intención (0.5 puntos) y comente dos mecanismos. (1 punto)');
  assert.deepEqual(two.pieces, [
    { type: 'heading', label: '2', points: null },
    { type: 'body', text: 'Explique la intención (0,5 puntos) y comente dos mecanismos. (1 punto)' },
  ]);
});

test('instrucciones del examen aparte; los bloques, como nota', () => {
  const text =
    'INSTRUCCIONES:\na) Duración: 1 hora y 30 minutos.\nb) Responde en el papel.\n\nBLOQUE CON OPTATIVIDAD 1. Resuelve sólo uno de los siguientes ejercicios:\n\nEJERCICIO 3. (2,5 puntos)\nSea la función $f$.\n\na) [1,5 puntos] Estudia la derivabilidad de $f$.';
  const exam = parseExamText(text);
  assert.equal(exam.instructions, 'a) Duración: 1 hora y 30 minutos.\nb) Responde en el papel.');
  assert.deepEqual(exam.pieces.slice(0, 2), [
    { type: 'note', text: 'BLOQUE CON OPTATIVIDAD 1. Resuelve sólo uno de los siguientes ejercicios:' },
    { type: 'heading', label: 'Ejercicio 3', points: '2,5 puntos' },
  ]);
});

test('figuras: su sitio en el texto, con su descripción; y una tabla se queda en el apartado', () => {
  const text = 'Ejercicio 5 (2 puntos)\nObserva la gráfica:\n[FIGURA: gráfica de $f$ con máximo en (1, 2)]\na) Calcula el área. (1 punto)\n| x | 1 | 2 |\n|---|---|---|\n| y | 3 | 4 |';
  const exam = parseExamText(text);
  assert.deepEqual(exam.pieces, [
    { type: 'heading', label: 'Ejercicio 5', points: '2 puntos' },
    { type: 'body', text: 'Observa la gráfica:' },
    { type: 'figure', text: 'gráfica de $f$ con máximo en (1, 2)' },
    { type: 'part', label: 'a)', text: 'Calcula el área.\n| x | 1 | 2 |\n|---|---|---|\n| y | 3 | 4 |', points: '1 punto' },
  ]);
  assert.equal(exam.figures, 1);
});

test('apartados con número (b1), b.2)) y opciones de Inglés «(a) … (b) …» que no son apartados', () => {
  const exam = parseExamText('PREGUNTA 4\nb1) Calcula la masa.\nb.2) Calcula el volumen.\n1. According to the text…\n(a) are eager. (b) cannot exercise.');
  assert.deepEqual(
    exam.pieces.map(piece => (piece.type === 'part' ? piece.label : piece.type)),
    ['heading', 'b1)', 'b.2)'],
  );
  assert.equal((exam.pieces[2] as { text: string }).text, 'Calcula el volumen.\n1. According to the text…\n(a) are eager. (b) cannot exercise.');
});

test('sin cabecera ni apartados: todo es cuerpo; sin bloque de código alrededor', () => {
  assert.deepEqual(parseExamText('```\nComenta la obra.\n```').pieces, [{ type: 'body', text: 'Comenta la obra.' }]);
  assert.deepEqual(parseExamText('').pieces, []);
});

test('puntos: con coma decimal y «punto» o «puntos»', () => {
  assert.equal(examPoints('1'), '1 punto');
  assert.equal(examPoints('0.75'), '0,75 puntos');
  assert.equal(examPoints('2,5'), '2,5 puntos');
});

test('cabeceras de otros exámenes: en negrita con «.-», «B5.», «A.1.» con apartados en la misma línea y puntos de Biología', () => {
  const bold = parseExamText('**Ejercicio 1.- [2,5 puntos]** Se sabe que la gráfica de la función');
  assert.deepEqual(bold.pieces, [
    { type: 'heading', label: 'Ejercicio 1', points: '2,5 puntos' },
    { type: 'body', text: 'Se sabe que la gráfica de la función' },
  ]);
  assert.deepEqual(parseExamText('B5. Indique si son verdaderas:').pieces[0], { type: 'heading', label: 'B5', points: null });
  const bio = parseExamText('A.1. a) Indique los tipos de moléculas de un nucleótido [0,5]. b) Cite tres nucleótidos [0,3]. c) En $[0,5]$ no.');
  assert.deepEqual(bio.pieces, [
    { type: 'heading', label: 'A.1', points: null },
    { type: 'part', label: 'a)', text: 'Indique los tipos de moléculas de un nucleótido.', points: '0,5 puntos' },
    { type: 'part', label: 'b)', text: 'Cite tres nucleótidos.', points: '0,3 puntos' },
    { type: 'part', label: 'c)', text: 'En $[0,5]$ no.', points: null },
  ]);
});
