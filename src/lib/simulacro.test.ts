import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXAM_STRUCTURES, adaptStructure, type ExamStructure } from './exam-structure.ts';
import type { PauExam, PauExercise, PauSubjectData } from './pau-model.ts';
import { pickExercises, totalScore, SIMULACRO_MAX_EXERCISES } from './simulacro.ts';

const exercise = (id: string, topics: string[], extra: Partial<PauExercise> = {}): PauExercise =>
  ({
    id,
    examId: extra.examId ?? 'e-' + id,
    subject: 'matematicas',
    year: 2026,
    session: 'Ordinaria',
    number: 'Ejercicio 1',
    topics,
    cut: 'ejercicio',
    original: { href: '/x.pdf' },
    images: ['/exercises/' + id + '.png'],
    ...extra,
  }) as PauExercise;

const exam = (id: string, extra: Partial<PauExam> = {}): PauExam => ({ id, subject: 'matematicas', year: 2026, ...extra }) as PauExam;

const mix: ExamStructure = {
  minutes: 90,
  mode: 'mix',
  answer: 'texto',
  review: [],
  parts: [
    { label: 'A', points: 5, topics: ['Álgebra'] },
    { label: 'B', points: 5, topics: ['Análisis'] },
  ],
};

const base = { structure: mix, exams: [], topics: [], count: 2, done: new Set<string>(), seed: 1 };

test('un ejercicio por parte, en el orden del examen, y suma 10', () => {
  const picked = pickExercises({ ...base, exercises: [exercise('b1', ['Análisis']), exercise('a1', ['Álgebra'])] });
  assert.deepEqual(
    picked.map(p => [p.id, p.part, p.points]),
    [
      ['a1', 'A', 5],
      ['b1', 'B', 5],
    ],
  );
});

test('da prioridad a lo que no ha hecho y después a lo que no le ha salido', () => {
  const exercises = [exercise('a1', ['Álgebra']), exercise('a2', ['Álgebra']), exercise('a3', ['Álgebra'])];
  for (let seed = 0; seed < 20; seed++) {
    const picked = pickExercises({ ...base, exercises, count: 1, seed, done: new Set(['a1']), used: new Set(['a2']) });
    assert.equal(picked[0].id, 'a3');
  }
  // Si todo está hecho, igualmente salen (antes lo que no ha salido en otros simulacros).
  const all = pickExercises({ ...base, exercises, count: 1, done: new Set(['a1', 'a2', 'a3']), used: new Set(['a1', 'a2']) });
  assert.equal(all[0].id, 'a3');
});

test('no repite ejercicios ni recortes con la misma imagen', () => {
  const exercises = [
    exercise('a1', ['Álgebra', 'Análisis'], { images: ['/p.png'] }),
    exercise('a2', ['Álgebra', 'Análisis'], { images: ['/p.png'] }),
    exercise('a3', ['Álgebra', 'Análisis']),
  ];
  for (let seed = 0; seed < 20; seed++) {
    const picked = pickExercises({ ...base, exercises, count: 5, seed });
    const ids = picked.map(p => p.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(!(ids.includes('a1') && ids.includes('a2')), 'a1 y a2 son el mismo recorte');
    assert.equal(picked.length, 2);
  }
});

test('con temas elegidos solo salen esos y las partes sin ejercicios se saltan', () => {
  const exercises = [exercise('a1', ['Álgebra']), exercise('b1', ['Análisis']), exercise('b2', ['Análisis'])];
  const picked = pickExercises({ ...base, exercises, topics: ['Análisis'], count: 2 });
  assert.deepEqual(picked.map(p => p.id).sort(), ['b1', 'b2']);
  assert.deepEqual(
    picked.map(p => p.points),
    [5, 5],
  );
  assert.deepEqual(pickExercises({ ...base, exercises, topics: ['Geometría'] }), []);
});

test('si se piden menos, las primeras partes; nunca más del máximo', () => {
  const exercises = Array.from({ length: 30 }, (_, i) => exercise('x' + i, ['Álgebra', 'Análisis']));
  assert.deepEqual(
    pickExercises({ ...base, exercises, count: 1 }).map(p => p.part),
    ['A'],
  );
  assert.equal(pickExercises({ ...base, exercises, count: 50 }).length, SIMULACRO_MAX_EXERCISES);
});

test('nunca saca lo que está fuera del temario ni ejercicios sin enunciado', () => {
  const structure: ExamStructure = { ...mix, parts: [{ label: 'Autor', points: 10 }] };
  const exercises = [
    exercise('aquino', ['Tomás de Aquino'], { subject: 'filosofia' }),
    exercise('vacio', ['Platón'], { subject: 'filosofia', images: [] }),
    exercise('platon', ['Platón'], { subject: 'filosofia' }),
  ];
  for (let seed = 0; seed < 10; seed++) assert.deepEqual(pickExercises({ ...base, structure, exercises, count: 3, seed }).map(p => p.id), ['platon']);
});

test('modo examen: todas las partes del mismo examen, el menos hecho', () => {
  const structure: ExamStructure = {
    minutes: 90,
    mode: 'exam',
    answer: 'texto',
    review: [],
    parts: [
      { label: '1', points: 6, number: /^1$/ },
      { label: '2', points: 4, number: /^2$/ },
    ],
  };
  const exercises = [
    exercise('x1', ['T'], { examId: 'x', number: '1' }),
    exercise('x2', ['T'], { examId: 'x', number: '2' }),
    exercise('y1', ['T'], { examId: 'y', number: '1' }),
    exercise('y2', ['T'], { examId: 'y', number: '2' }),
  ];
  const picked = pickExercises({ ...base, structure, exercises, exams: [exam('x'), exam('y')], done: new Set(['x1']) });
  assert.deepEqual(
    picked.map(p => [p.id, p.points]),
    [
      ['y1', 6],
      ['y2', 4],
    ],
  );
});

test('modo examen: no sale un examen con algo fuera del temario', () => {
  const structure: ExamStructure = { minutes: 90, mode: 'exam', answer: 'texto', review: [], parts: [{ label: 'P', points: 10, number: /^Página 1$/ }] };
  const exercises = [
    exercise('a', ['Tomás de Aquino'], { subject: 'filosofia', examId: 'viejo', number: 'Página 2' }),
    exercise('b', ['Disertación'], { subject: 'filosofia', examId: 'viejo', number: 'Página 1' }),
  ];
  assert.deepEqual(pickExercises({ ...base, structure, exercises, exams: [exam('viejo')] }), []);
});

test('nota total sobre 10 con un decimal', () => {
  assert.equal(
    totalScore([
      { score: 2, points: 2.5 },
      { score: 2.5, points: 2.5 },
      { score: 1, points: 5 },
    ]),
    5.5,
  );
  // Una nota fuera de rango no pasa de los puntos del ejercicio.
  assert.equal(totalScore([{ score: 9, points: 5 }]), 10);
  assert.equal(totalScore([]), 0);
});

const real = (subject: string) => JSON.parse(readFileSync(new URL(`../../web/pau-data/${subject}.json`, import.meta.url), 'utf8')) as PauSubjectData;

test('con los datos reales, cada asignatura de la PAU tiene simulacro', () => {
  for (const [subject, structure] of Object.entries(EXAM_STRUCTURES)) {
    const data = real(subject);
    const picked = pickExercises({ structure, exercises: data.exercises, exams: data.exams, topics: [], count: structure.parts.length, done: new Set(), seed: 7 });
    assert.ok(picked.length >= Math.ceil(structure.parts.length / 2), `${subject}: ${picked.length} ejercicios`);
    const total = Math.round(picked.reduce((sum, p) => sum + p.points, 0) * 100) / 100;
    assert.equal(total, 10, subject);
    const ids = new Set(data.exercises.map(e => e.id));
    for (const p of picked) assert.ok(ids.has(p.id), p.id);
    if (structure.mode === 'exam') {
      const exams = new Set(picked.map(p => data.exercises.find(e => e.id === p.id)!.examId));
      assert.equal(exams.size, 1, `${subject}: todo del mismo examen`);
    }
  }
});

test('Matemáticas II real: los temas de cada parte y ninguno de Filosofía con Aquino', () => {
  const data = real('matematicas');
  const picked = pickExercises({ structure: EXAM_STRUCTURES.matematicas, exercises: data.exercises, exams: data.exams, topics: [], count: 4, done: new Set(), seed: 3 });
  const topics = picked.map(p => data.exercises.find(e => e.id === p.id)!.topics);
  assert.ok(topics[0].some(t => ['Límites y continuidad', 'Derivadas y aplicaciones', 'Integrales y áreas'].includes(t)));
  assert.ok(topics[3].some(t => ['Geometría espacial', 'Probabilidad y estadística'].includes(t)));
  const filo = real('filosofia');
  for (let seed = 0; seed < 30; seed++) {
    const ids = pickExercises({ structure: EXAM_STRUCTURES.filosofia, exercises: filo.exercises, exams: filo.exams, topics: [], count: 2, done: new Set(), seed }).map(p => p.id);
    const examIds = new Set(ids.map(id => filo.exercises.find(e => e.id === id)!.examId));
    for (const e of filo.exercises.filter(e => examIds.has(e.examId))) assert.ok(!e.topics.includes('Tomás de Aquino'), e.id);
  }
});

// ---------- Los temas elegidos mandan ----------

test('estructura ajustada a los temas: solo sus partes, con solo esos temas; sin temas, la de siempre', () => {
  const real = EXAM_STRUCTURES.matematicas;
  assert.equal(adaptStructure(real, []), real);
  const analysis = adaptStructure(real, ['Límites y continuidad', 'Derivadas y aplicaciones', 'Integrales y áreas']);
  assert.deepEqual(
    analysis.parts.map(part => part.label),
    ['Ejercicio 1 · Análisis', 'Ejercicio 2 · Análisis'],
  );
  const geometry = adaptStructure(real, ['Geometría espacial']);
  assert.deepEqual(
    geometry.parts.map(part => [part.label, part.topics]),
    [
      ['Ejercicio 3 · Geometría espacial', ['Geometría espacial']],
      ['Ejercicio 4 · Geometría espacial', ['Geometría espacial']],
    ],
  );
  // Un tema que no está en ninguna parte: una parte con ese tema.
  assert.deepEqual(adaptStructure(mix, ['Estadística']).parts, [{ label: 'Ejercicio', points: 5, topics: ['Estadística'] }]);
});

test('con temas elegidos no sale nada de otros temas, ni un ejercicio que mezcla uno elegido con otro', () => {
  const exercises = [
    exercise('d1', ['Derivadas y aplicaciones']),
    exercise('i1', ['Integrales y áreas']),
    exercise('l1', ['Límites y continuidad']),
    exercise('mezcla', ['Integrales y áreas', 'Geometría espacial']),
    exercise('g1', ['Geometría espacial']),
    exercise('m1', ['Matrices y sistemas']),
  ];
  const topics = ['Límites y continuidad', 'Derivadas y aplicaciones', 'Integrales y áreas'];
  for (let seed = 0; seed < 20; seed++) {
    const picked = pickExercises({ ...base, structure: EXAM_STRUCTURES.matematicas, exercises, topics, count: 3, seed });
    assert.deepEqual(picked.map(p => p.id).sort(), ['d1', 'i1', 'l1'], 'los tres temas, uno de cada');
    assert.deepEqual(
      picked.map(p => p.part),
      ['Ejercicio 1 · Análisis', 'Ejercicio 2 · Análisis', 'Ejercicio 3 · Análisis'],
      'numerados seguidos',
    );
    assert.equal(Math.round(picked.reduce((sum, p) => sum + p.points, 0) * 100) / 100, 10);
  }
});

test('modo examen con temas: del examen, solo las partes de esos temas', () => {
  const structure: ExamStructure = {
    minutes: 90,
    mode: 'exam',
    answer: 'texto',
    review: [],
    parts: [
      { label: 'Pregunta 1', points: 5, number: /1/ },
      { label: 'Pregunta 2', points: 5, number: /2/ },
    ],
  };
  const exercises = [
    exercise('x1', ['Siglo XIX'], { examId: 'x', number: '1' }),
    exercise('x2', ['Franquismo'], { examId: 'x', number: '2' }),
  ];
  const picked = pickExercises({ ...base, structure, exams: [exam('x')], exercises, topics: ['Franquismo'], count: 2 });
  assert.deepEqual(
    picked.map(p => [p.id, p.points]),
    [['x2', 10]],
  );
});

test('tipos pedidos: solo ejercicios de esos tipos', () => {
  const exercises = [
    exercise('partes', ['Integrales y áreas'], { types: [{ topic: 'Integrales y áreas', type: 'Por partes' }] }),
    exercise('cambio', ['Integrales y áreas'], { types: [{ topic: 'Integrales y áreas', type: 'Cambio de variable' }] }),
    exercise('area', ['Integrales y áreas'], { types: [{ topic: 'Integrales y áreas', type: 'Área entre curvas' }] }),
    exercise('sin', ['Integrales y áreas']),
  ];
  const types = [
    { topic: 'Integrales y áreas', type: 'Por partes' },
    { topic: 'Integrales y áreas', type: 'Cambio de variable' },
  ];
  for (let seed = 0; seed < 10; seed++) {
    const picked = pickExercises({ ...base, structure: EXAM_STRUCTURES.matematicas, exercises, topics: ['Integrales y áreas'], types, count: 4, seed });
    assert.deepEqual(picked.map(p => p.id).sort(), ['cambio', 'partes']);
  }
});
