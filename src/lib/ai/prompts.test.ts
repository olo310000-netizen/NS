import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatMessages, exerciseContextText, exerciseMessages, MARKERS, SYSTEM_PROMPT, type ExerciseContext } from './prompts.ts';
import { AI_LIMITS } from './config.ts';
import { MODE_TEXT } from './shared.ts';

const base: ExerciseContext = {
  subjectName: 'Matemáticas II',
  year: 2019,
  session: 'Septiembre · Suplente',
  number: 'Opción A · Ejercicio 1',
  wholePage: false,
  images: [
    { url: 'data:image/png;base64,AAA', kind: 'enunciado' },
    { url: 'data:image/png;base64,BBB', kind: 'criterios' },
  ],
};

test('las instrucciones de sistema cubren tono, pistas, no inventar, solo estudio y menores', () => {
  for (const words of ['de tú', 'paso a paso', 'pistas', 'No inventes', 'Solo ayudas con el estudio', 'menores', 'datos personales', 'LaTeX']) {
    assert.ok(SYSTEM_PROMPT.includes(words), words);
  }
});

test('con solución oficial: basarse en ella y no resolver por su cuenta', () => {
  const text = exerciseContextText({ ...base, solution: { text: 'Respuesta B', steps: [], source: 'Comisión de Biología de Andalucía', official: true } });
  assert.ok(text.includes(MARKERS.official + ' (Comisión de Biología de Andalucía)'));
  assert.match(text, /Basa tu explicación en la solución oficial y en los criterios/);
  assert.match(text, /No resuelvas el ejercicio por tu cuenta/);
  assert.doesNotMatch(text, /no tiene solución oficial/);
});

test('con resolución no oficial: avisar al principio y apoyarse en ella', () => {
  const text = exerciseContextText({ ...base, solution: { text: 'Máximo en (0,1/3)', steps: ['Derivar', 'Igualar a 0'], source: 'IA', official: false } });
  assert.ok(text.includes(MARKERS.reference + '; origen: IA'));
  assert.match(text, /no tiene solución oficial\. Empieza avisándolo/);
  assert.match(text, /1\. Derivar\n2\. Igualar a 0/);
});

test('sin ninguna solución: avisar y decir que puede tener errores', () => {
  const text = exerciseContextText(base);
  assert.match(text, /no tiene solución oficial\. Empieza avisándolo en una frase y di que tu explicación puede tener errores/);
  assert.match(text, /Usa los criterios oficiales/);
});

test('la clave oficial de Inglés cuenta como solución oficial', () => {
  const text = exerciseContextText({ ...base, images: [base.images[0]], officialKey: '1. B\n2. C' });
  assert.match(text, /Basa tu explicación en la solución oficial\./);
});

test('dice qué es cada imagen y en qué orden', () => {
  assert.match(exerciseContextText(base), /Imágenes, en este orden: 1\) enunciado original; 2\) criterios oficiales de corrección\./);
});

test('recorta los textos muy largos', () => {
  const text = exerciseContextText({ ...base, examText: 'x'.repeat(AI_LIMITS.contextChars + 500) });
  assert.ok(text.includes('[…recortado]'));
  assert.ok(text.length < AI_LIMITS.contextChars + 2000);
});

test('primer mensaje: contexto, petición y las imágenes', () => {
  const messages = exerciseMessages(base, [], 'hint');
  assert.equal(messages[0].role, 'system');
  const first = messages[1].content;
  assert.ok(Array.isArray(first));
  assert.equal(first.filter(part => part.type === 'image_url').length, 2);
  const text = first[0].type === 'text' ? first[0].text : '';
  assert.ok(text.includes(MARKERS.exercise));
  assert.ok(text.endsWith(MODE_TEXT.hint));
  assert.equal(messages.length, 2);
});

test('al seguir preguntando, el contexto va con el primer mensaje y la pregunta al final', () => {
  const history = [
    { role: 'user' as const, content: MODE_TEXT.explain },
    { role: 'assistant' as const, content: 'Paso 1…' },
  ];
  const messages = exerciseMessages(base, history, 'ask', '  ¿Y el apartado b?  ');
  assert.deepEqual(
    messages.map(m => m.role),
    ['system', 'user', 'assistant', 'user'],
  );
  assert.equal(messages.at(-1)!.content, '¿Y el apartado b?');
  const first = messages[1].content;
  assert.ok(Array.isArray(first) && first[0].type === 'text' && first[0].text.endsWith(MODE_TEXT.explain));
});

test('el historial se recorta y siempre empieza por el alumno', () => {
  const long = Array.from({ length: 30 }, (_, i) => ({ role: (i % 2 ? 'assistant' : 'user') as 'user' | 'assistant', content: 'm' + i }));
  const messages = chatMessages({ subjects: [] }, long, 'última');
  assert.ok(messages.length <= AI_LIMITS.historyMessages + 2);
  assert.equal(messages[1].role, 'user');
  assert.equal(messages.at(-1)!.content, 'última');
});

test('el chat sabe la modalidad y las asignaturas', () => {
  const [system] = chatMessages({ track: 'Ciencias', subjects: ['Matemáticas II', 'Química'] }, [], 'Hola');
  assert.match(String(system.content), /Modalidad del alumno: Ciencias\.\nAsignaturas del alumno: Matemáticas II, Química\./);
});
