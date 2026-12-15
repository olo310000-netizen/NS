import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSession, parseBlock, cutOf, toExam, toExercise } from './pau-convert.ts';
import type { LegacyExam, LegacyExercise, Extras } from './pau-convert.ts';

const extras = (over: Partial<Extras> = {}): Extras => ({
  current: {},
  literal: new Set(),
  reading: {},
  grammar: {},
  examLinks: {},
  exerciseLinks: {},
  educaia: {},
  texts: new Set(),
  ...over,
});

test('convocatoria: ordinaria y extraordinaria con sus nombres de cada año', () => {
  assert.deepEqual(parseSession('Ordinaria · Suplente'), { call: 'ordinaria', variant: 'suplente' });
  assert.deepEqual(parseSession('Extraordinaria Incidencias'), { call: 'extraordinaria', variant: 'incidencias' });
  assert.deepEqual(parseSession('Ordinaria Incompatibilidad'), { call: 'ordinaria', variant: 'incompatibilidad' });
  assert.deepEqual(parseSession('Titular Septiembre'), { call: 'extraordinaria', variant: 'titular' });
  assert.deepEqual(parseSession('Junio · Titular'), { call: 'ordinaria', variant: 'titular' });
  assert.deepEqual(parseSession('Julio · Titular'), { call: 'extraordinaria', variant: 'titular' });
  assert.deepEqual(parseSession('Extraordinaria'), { call: 'extraordinaria' });
  assert.deepEqual(parseSession('Ordinaria'), { call: 'ordinaria' });
});

test('convocatoria: abreviaturas y mayúsculas de los archivos de inglés', () => {
  assert.deepEqual(parseSession('EXTRA TITULAR -ADMISIαN-JULIO'), { call: 'extraordinaria', variant: 'titular', phase: 'admision' });
  assert.deepEqual(parseSession('ORD RESER G'), { call: 'ordinaria', variant: 'reserva' });
  assert.deepEqual(parseSession('EXTRA-ADMI'), { call: 'extraordinaria', phase: 'admision' });
  assert.deepEqual(parseSession('ORD-TITULAR- acceso'), { call: 'ordinaria', variant: 'titular', phase: 'acceso' });
  assert.deepEqual(parseSession('admision SEPT'), { call: 'extraordinaria', phase: 'admision' });
  assert.deepEqual(parseSession('JUN ADMISION'), { call: 'ordinaria', phase: 'admision' });
  assert.deepEqual(parseSession('Titular-A ADMISIÓN'), { variant: 'titular', phase: 'admision' });
  assert.deepEqual(parseSession('RESERVA X JOKER-ACCESO'), { variant: 'reserva', phase: 'acceso' });
  assert.deepEqual(parseSession('Criterios Suplente1-A'), { variant: 'suplente' });
});

test('convocatoria: si el nombre no lo dice, no se inventa', () => {
  assert.deepEqual(parseSession('Titular A'), { variant: 'titular' });
  assert.deepEqual(parseSession('Reserva 2'), { variant: 'reserva' });
  assert.deepEqual(parseSession('Modelo oficial'), {});
  assert.deepEqual(parseSession('Modelo oficial · Reserva B'), { variant: 'reserva' });
  assert.deepEqual(parseSession('Modelo 3'), { variant: 'modelo' });
  assert.deepEqual(parseSession('Modelo'), { variant: 'modelo' });
  assert.deepEqual(parseSession('E'), {});
});

test('bloque u opción a partir del número', () => {
  assert.equal(parseBlock('Bloque B'), 'B');
  assert.equal(parseBlock('Bloque A · 3'), 'A');
  assert.equal(parseBlock('Opción B · Ejercicio 2'), 'B');
  assert.equal(parseBlock('A.1'), 'A');
  assert.equal(parseBlock('I.3'), 'I');
  assert.equal(parseBlock('C2'), 'C');
  assert.equal(parseBlock('1B'), 'B');
  assert.equal(parseBlock('1A · apartado 1'), 'A');
  assert.equal(parseBlock('Ejercicio 3.1'), undefined);
  assert.equal(parseBlock('Página 2'), undefined);
  assert.equal(parseBlock('Imagen A'), undefined);
  assert.equal(parseBlock('2a–b'), undefined);
});

test('tipo de recorte', () => {
  assert.equal(cutOf({ id: 'x', number: 'Página 1', snippetType: 'page-section' }), 'pagina');
  assert.equal(cutOf({ id: 'x', number: 'Bloque A', snippetType: 'block' }), 'bloque');
  assert.equal(cutOf({ id: 'x', number: 'Ejercicio 1', snippetType: 'exercise' }), 'ejercicio');
  // Sin tipo: un «Bloque X» es un bloque; lo demás, un ejercicio suelto.
  assert.equal(cutOf({ id: 'x', number: 'Bloque D' }), 'bloque');
  assert.equal(cutOf({ id: 'x', number: 'A.2' }), 'ejercicio');
  assert.throws(() => cutOf({ id: 'x', number: '1', snippetType: 'otra-cosa' }), /otra-cosa/);
});

const exam: LegacyExam = {
  id: 'fisica-2025-abc',
  subject: 'fisica',
  year: 2025,
  session: 'Modelo oficial · Titular A',
  url: '/pau/fisica-2025-abc.pdf',
  criteriaUrl: '/pau/fisica-2025-abc-criterios.pdf',
  sourcePage: 'https://www.juntadeandalucia.es/examenes',
  sourceZip: 'https://www.juntadeandalucia.es/fisica.zip',
  sourceMember: 'Fisica/Titular A.pdf',
  verifiedAt: '2026-10-29',
  topics: ['Campo eléctrico'],
  exercises: [],
};

test('examen: procedencia, convocatoria y enlaces', () => {
  const converted = toExam(exam, extras({ examLinks: { 'fisica-2025-abc': 'https://resueltos.example/fisica' } }));
  assert.deepEqual(converted, {
    id: 'fisica-2025-abc',
    subject: 'fisica',
    year: 2025,
    session: 'Modelo oficial · Titular A',
    variant: 'titular',
    pdf: '/pau/fisica-2025-abc.pdf',
    criteria: '/pau/fisica-2025-abc-criterios.pdf',
    source: {
      page: 'https://www.juntadeandalucia.es/examenes',
      file: 'https://www.juntadeandalucia.es/fisica.zip',
      member: 'Fisica/Titular A.pdf',
      verifiedAt: '2026-10-29',
    },
    topics: ['Campo eléctrico'],
    solvedLink: 'https://resueltos.example/fisica',
  });
});

test('examen: archiveUrl va antes que sourceZip, como en el enlace «Procedencia»', () => {
  const converted = toExam({ ...exam, archiveUrl: 'https://www.juntadeandalucia.es/archivo.zip', archiveEntry: 'a.pdf' }, extras());
  assert.equal(converted.source.file, 'https://www.juntadeandalucia.es/archivo.zip');
  assert.equal(converted.source.member, 'a.pdf');
});

test('examen: texto sacado del PDF del examen y de los criterios, si existe el .txt', () => {
  const texts = new Set(['/pau/fisica-2025-abc.txt']);
  const converted = toExam(exam, extras({ texts }));
  assert.equal(converted.text, '/pau/fisica-2025-abc.txt');
  assert.equal(converted.criteriaText, undefined);
  const both = toExam(exam, extras({ texts: new Set([...texts, '/pau/fisica-2025-abc-criterios.txt']) }));
  assert.equal(both.criteriaText, '/pau/fisica-2025-abc-criterios.txt');
  assert.equal(toExam({ ...exam, url: 'https://farmeandopau.com/x.pdf' }, extras({ texts: new Set(['https://farmeandopau.com/x.txt']) })).text, undefined);
});

const exercise = (over: Partial<LegacyExercise> = {}): LegacyExercise => ({
  id: 'fisica-2025-abc-p1-1',
  number: 'Bloque A',
  topic: 'Campo gravitatorio',
  page: 1,
  url: '/pau/fisica-2025-abc.pdf#page=1',
  imageUrls: ['/exercises/fisica-1.png'],
  answerImageUrls: [],
  snippetType: 'block',
  ...over,
});

test('ejercicio: copia examen, número, bloque, tema y recorte', () => {
  const converted = toExercise(exam, exercise(), extras());
  assert.deepEqual(converted, {
    id: 'fisica-2025-abc-p1-1',
    examId: 'fisica-2025-abc',
    subject: 'fisica',
    year: 2025,
    session: 'Modelo oficial · Titular A',
    number: 'Bloque A',
    block: 'A',
    topics: ['Campo gravitatorio'],
    cut: 'bloque',
    page: 1,
    original: '/pau/fisica-2025-abc.pdf#page=1',
    images: ['/exercises/fisica-1.png'],
  });
});

test('ejercicio: sin enlace propio usa el PDF del examen', () => {
  assert.equal(toExercise(exam, exercise({ url: undefined }), extras()).original, '/pau/fisica-2025-abc.pdf');
});

test('ejercicio: enunciado en texto según su origen', () => {
  assert.deepEqual(toExercise(exam, exercise({ extractedText: 'a) Calcule…' }), extras()).statement, { text: 'a) Calcule…', origin: 'automatica' });
  assert.deepEqual(toExercise(exam, exercise({ prompt: 'Resumen del enunciado.' }), extras()).statement, { text: 'Resumen del enunciado.', origin: 'resumen' });
  const literal = extras({ literal: new Set(['fisica-2025-abc-p1-1']) });
  assert.deepEqual(toExercise(exam, exercise({ prompt: '¿Qué es…?' }), literal).statement, { text: '¿Qué es…?', origin: 'literal' });
});

test('ejercicio: la solución revisada manda sobre la antigua y lo marca como destacado', () => {
  const old = { source: 'Clave oficial', result: 'Antigua', steps: [], review: '' };
  const current = { 'fisica-2025-abc-p1-1': { topics: ['Energía'], solution: { source: 'IA', result: 'Nueva', steps: ['Paso 1'], review: 'Revisada', referenceUrl: 'https://x.example/sol' } } };
  const converted = toExercise(exam, exercise({ solution: old }), extras({ current }));
  assert.deepEqual(converted.topics, ['Energía']);
  assert.deepEqual(converted.solution, { text: 'Nueva', steps: ['Paso 1'], source: 'IA', review: 'Revisada', link: 'https://x.example/sol' });
  assert.equal(converted.featured, true);
});

test('ejercicio: recortes de criterios, figura en PDF y temas automáticos', () => {
  const converted = toExercise(
    exam,
    exercise({
      answerImageUrls: ['/exercises/criterios-1.png'],
      classification: 'Clasificación por términos del enunciado; revisar si un ejercicio combina temas.',
      topics: ['Óptica', 'Ondas'],
      topic: undefined,
      solution: { source: 'Academia', result: 'Ver figura', steps: [], review: '', figurePdf: 'https://academia.example/l1.pdf' },
    }),
    extras(),
  );
  assert.deepEqual(converted.criteriaImages, ['/exercises/criterios-1.png']);
  assert.deepEqual(converted.topics, ['Óptica', 'Ondas']);
  assert.equal(converted.topicsAuto, true);
  assert.equal(converted.solution?.pdf, 'https://academia.example/l1.pdf');
});

test('ejercicio: clave oficial de inglés solo si el examen la tiene', () => {
  const key = { answers: { A1: 'C' }, url: '/pau/ingles.pdf' };
  const id = 'ingles-2026-x-comprension-lectora';
  const withKey = extras({ reading: { 'fisica-2025-abc': key } });
  assert.equal(toExercise(exam, exercise({ id }), withKey).officialKey, 'reading');
  assert.equal(toExercise(exam, exercise({ id }), extras()).officialKey, undefined);
});

test('ejercicio: un campo desconocido en la solución es un error, no se pierde en silencio', () => {
  const solution = { source: 'IA', result: 'R', steps: [], review: '', nueva: 'x' } as never;
  assert.throws(() => toExercise(exam, exercise({ solution }), extras()), /nueva/);
});

// ---------- Arreglos de temas (src/data/pau-topics.json) ----------
import { applyTopicFixes, buildPauData, type TopicFixes } from './pau-convert.ts';

const fixes: TopicFixes = {
  rename: { matematicas: { Límites: 'Límites y continuidad', Optimización: { topic: 'Derivadas y aplicaciones', type: 'Optimización' } } },
  exercises: { 'mat-3': ['Integrales y áreas'] },
  types: { 'mat-4': [{ topic: 'Integrales y áreas', type: 'Área entre curvas' }] },
  instructions: ['mat-cabecera'],
};

test('temas: se renombran los duplicados y un tema antiguo puede pasar a tipo de ejercicio', () => {
  assert.deepEqual(applyTopicFixes('matematicas', 'mat-1', ['Límites'], fixes), { topics: ['Límites y continuidad'] });
  assert.deepEqual(applyTopicFixes('matematicas', 'mat-2', ['Optimización', 'Derivadas y aplicaciones'], fixes), {
    topics: ['Derivadas y aplicaciones'],
    types: [{ topic: 'Derivadas y aplicaciones', type: 'Optimización' }],
  });
  // Los de un ejercicio concreto mandan; los tipos sueltos se añaden.
  assert.deepEqual(applyTopicFixes('matematicas', 'mat-3', ['Problemas de examen'], fixes), { topics: ['Integrales y áreas'] });
  assert.deepEqual(applyTopicFixes('matematicas', 'mat-4', ['Integrales y áreas'], fixes), { topics: ['Integrales y áreas'], types: [{ topic: 'Integrales y áreas', type: 'Área entre curvas' }] });
  // Otra asignatura no se toca.
  assert.deepEqual(applyTopicFixes('fisica', 'fis-1', ['Límites'], fixes), { topics: ['Límites'] });
});

test('build: exámenes del más nuevo al más viejo y sin las instrucciones del examen', () => {
  const legacy = (id: string, year: number, session: string, exercises: LegacyExercise[] = []): LegacyExam => ({
    id,
    subject: 'matematicas',
    year,
    session,
    url: `/pau/${id}.pdf`,
    sourcePage: 'https://example.org',
    exercises,
  });
  const ej = (id: string, number: string): LegacyExercise => ({ id, number, title: number, topics: ['Límites'], imageUrls: [`/x/${id}.webp`] });
  const catalog = [
    legacy('m-2024-o', 2024, 'Ordinaria', [ej('mat-1', 'Ejercicio 1')]),
    legacy('m-2026-modelo', 2026, 'Modelo'),
    legacy('m-2026-o', 2026, 'Ordinaria · Titular', [ej('mat-cabecera', 'Ejercicio 1'), ej('mat-5', 'Ejercicio 1.1')]),
    legacy('m-2026-e', 2026, 'Extraordinaria · Titular'),
    legacy('m-2026-os', 2026, 'Ordinaria · Suplente'),
  ];
  const { subjects } = buildPauData(catalog, extras({ topicFixes: fixes }), ['matematicas']);
  assert.deepEqual(
    subjects[0].exams.map(exam => exam.id),
    ['m-2026-e', 'm-2026-o', 'm-2026-os', 'm-2026-modelo', 'm-2024-o'],
  );
  assert.deepEqual(
    subjects[0].exercises.map(exercise => exercise.id),
    ['mat-5', 'mat-1'],
  );
  assert.deepEqual(subjects[0].exercises[0].topics, ['Límites y continuidad']);
});
