import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findProblems } from './pau-check.ts';
import type { PauExam, PauExercise, PauIndex, PauSubjectData } from '../src/lib/pau-model.ts';

const exam = (over: Partial<PauExam> = {}): PauExam => ({
  id: 'fisica-2025-a',
  subject: 'fisica',
  year: 2025,
  session: 'Ordinaria · Titular',
  call: 'ordinaria',
  variant: 'titular',
  pdf: '/pau/fisica-2025-a.pdf',
  source: { page: 'https://www.juntadeandalucia.es/examenes' },
  ...over,
});

const exercise = (over: Partial<PauExercise> = {}): PauExercise => ({
  id: 'fisica-2025-a-1',
  examId: 'fisica-2025-a',
  subject: 'fisica',
  year: 2025,
  session: 'Ordinaria · Titular',
  number: 'Ejercicio 1',
  topics: ['Campo eléctrico'],
  cut: 'ejercicio',
  original: '/pau/fisica-2025-a.pdf#page=1',
  images: ['/exercises/fisica-2025-a-1.png'],
  ...over,
});

const subject = (exams: PauExam[], exercises: PauExercise[]): PauSubjectData => ({ version: 1, subject: 'fisica', exams, exercises });

const indexFor = (data: PauSubjectData): PauIndex => ({
  version: 1,
  subjects: [
    {
      subject: data.subject,
      file: `/pau-data/${data.subject}.json`,
      exams: data.exams.length,
      exercises: data.exercises.length,
      years: [Math.min(...data.exams.map(e => e.year)), Math.max(...data.exams.map(e => e.year))],
      topics: [...new Set(data.exercises.flatMap(e => e.topics))].sort(),
    },
  ],
});

const files = new Set(['/pau/fisica-2025-a.pdf', '/pau/fisica-2025-b.pdf', '/exercises/fisica-2025-a-1.png', '/exercises/fisica-2025-a-2.png']);
const exists = (path: string) => files.has(path);

const check = (data: PauSubjectData, index: unknown = indexFor(data)) =>
  findProblems(index, new Map([['fisica.json', data as unknown]]), exists);

test('unos datos correctos no dan problemas', () => {
  const data = subject([exam()], [exercise(), exercise({ id: 'fisica-2025-a-2', number: 'Ejercicio 2', images: ['/exercises/fisica-2025-a-2.png'] })]);
  assert.deepEqual(check(data), []);
});

test('lo que no cumple el esquema se dice con su ruta', () => {
  const data = subject([exam()], [{ ...exercise(), cut: 'trozo' } as unknown as PauExercise]);
  const problems = check(data);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /fisica\.json: exercises\.0\.cut/);
});

test('ids repetidos de exámenes y de ejercicios', () => {
  const data = subject([exam(), exam({ pdf: '/pau/fisica-2025-b.pdf' })], [exercise(), exercise({ number: 'Ejercicio 2', images: ['/exercises/fisica-2025-a-2.png'] })]);
  const problems = check(data).join('\n');
  assert.match(problems, /examen repetido: fisica-2025-a/);
  assert.match(problems, /ejercicio repetido: fisica-2025-a-1/);
});

test('todo ejercicio pertenece a un examen de su asignatura, con su año y convocatoria', () => {
  const orphan = subject([exam()], [exercise({ examId: 'fisica-2024-x' })]);
  assert.match(check(orphan).join('\n'), /fisica-2025-a-1: su examen fisica-2024-x no existe/);
  const mismatch = subject([exam()], [exercise({ year: 2024 })]);
  assert.match(check(mismatch, indexFor(subject([exam()], [exercise()]))).join('\n'), /fisica-2025-a-1: no coincide con su examen en year/);
});

test('las rutas locales tienen que existir; los enlaces externos no se comprueban', () => {
  const data = subject(
    [exam({ criteria: '/pau/no-esta.pdf' })],
    [exercise({ images: ['/exercises/no-esta.png'], solution: { text: 'R', steps: [], source: 'IA', review: '', link: 'https://fuera.example/sol.pdf' } })],
  );
  const problems = check(data).join('\n');
  assert.match(problems, /fisica-2025-a: no existe \/pau\/no-esta\.pdf/);
  assert.match(problems, /fisica-2025-a-1: no existe \/exercises\/no-esta\.png/);
  assert.doesNotMatch(problems, /fuera\.example/);
});

test('el #page del enlace al original no cuenta como parte del archivo', () => {
  const data = subject([exam()], [exercise({ original: '/pau/fisica-2025-a.pdf#page=3' })]);
  assert.deepEqual(check(data), []);
});

test('dos ejercicios iguales salvo el id son un duplicado', () => {
  const data = subject([exam()], [exercise(), exercise({ id: 'fisica-2025-a-1-copia' })]);
  assert.match(check(data).join('\n'), /fisica-2025-a-1-copia: duplica a fisica-2025-a-1/);
});

test('la misma página en dos temas distintos no es un duplicado', () => {
  const page = { number: 'Página 1', cut: 'pagina' as const };
  const data = subject([exam()], [exercise({ ...page }), exercise({ ...page, id: 'fisica-2025-a-1-b', topics: ['Óptica'] })]);
  assert.deepEqual(check(data), []);
});

test('el índice tiene que coincidir con los archivos', () => {
  const data = subject([exam()], [exercise()]);
  const index = indexFor(data);
  index.subjects[0].exercises = 7;
  assert.match(check(data, index).join('\n'), /index\.json: fisica: exercises dice 7 y el archivo tiene 1/);
  const extra = findProblems(indexFor(data), new Map<string, unknown>([['fisica.json', data], ['quimica.json', { ...data, subject: 'quimica' }]]), exists);
  assert.match(extra.join('\n'), /quimica\.json no está en el índice/);
});
