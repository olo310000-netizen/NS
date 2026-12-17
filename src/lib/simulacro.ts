/**
 * Simulacros con ejercicios reales de la PAU: qué ejercicios salen (función pura).
 *
 * - Respeta la estructura del examen (src/lib/exam-structure.ts): un ejercicio por parte, en
 *   el orden del examen. Si se piden menos, las primeras partes; si se piden más, otra vuelta.
 * - No repite: ni el mismo ejercicio ni dos recortes iguales (misma imagen o mismo examen y número).
 * - Da prioridad a lo que el alumno no ha hecho, después a lo que no le ha salido en otros
 *   simulacros, después a lo más reciente (modelo nuevo). El resto lo decide una semilla, así
 *   cada simulacro es distinto pero se puede repetir en los tests.
 * - Los temas elegidos mandan: no sale nada de otros temas (ni un ejercicio que mezcla uno elegido
 *   con otro) y la estructura se ajusta a esos temas (adaptStructure); los temas se reparten.
 * - Con tipos pedidos (el texto libre del alumno, typesFromNotes), solo ejercicios de esos tipos.
 * - Nunca saca lo que está fuera del temario actual (Tomás de Aquino) ni ejercicios sin enunciado.
 * Sin dependencias de React ni de cloudflare:workers: se prueba con node:test.
 */
import { adaptStructure, type ExamPart, type ExamStructure } from './exam-structure.ts';
import type { PauExam, PauExercise } from './pau-model.ts';
import type { ExerciseType } from './pau-types.ts';
import { exerciseOutOfSyllabus, NEW_MODEL_FROM } from './pau-syllabus.ts';

export type PickOptions = {
  structure: ExamStructure;
  exercises: readonly PauExercise[];
  exams: readonly PauExam[];
  /** Temas elegidos; vacío = todos. */
  topics: readonly string[];
  /** Tipos de ejercicio pedidos; vacío o sin poner = cualquiera. */
  types?: readonly ExerciseType[];
  /** Ejercicios que se quieren (en modo «exam» manda el examen). */
  count: number;
  /** Ids que el alumno ya ha hecho (tabla progress). */
  done: ReadonlySet<string>;
  /** Ids que ya le salieron en otros simulacros. */
  used?: ReadonlySet<string>;
  seed: number;
};

export type PickedExercise = { id: string; part: string; points: number };

/** Máximo de ejercicios de un simulacro. */
export const SIMULACRO_MAX_EXERCISES = 8;

/** Número aleatorio reproducible (mulberry32). */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tiene algo que enseñar: imagen, texto o PDF. */
const usable = (exercise: PauExercise) => (exercise.images.length > 0 || !!exercise.statement?.text || !!exercise.pdf) && !exerciseOutOfSyllabus(exercise.subject, exercise.topics);

/** Dos recortes son el mismo si comparten imagen, o examen y número (Historia repite la página por tema). */
const sameKey = (exercise: PauExercise) => exercise.images[0] ?? `${exercise.examId}#${exercise.number}`;

function fitsPart(exercise: PauExercise, part: ExamPart): boolean {
  if (part.from && exercise.year < part.from) return false;
  if (part.number && !part.number.test(exercise.number)) return false;
  if (part.topics && !exercise.topics.some(topic => part.topics!.includes(topic))) return false;
  return true;
}

/** Todos sus temas están entre los elegidos (sin temas elegidos, vale cualquiera). */
const insideTopics = (exercise: PauExercise, topics: readonly string[]) =>
  !topics.length || (exercise.topics.length > 0 && exercise.topics.every(topic => topics.includes(topic)));

/** Es de alguno de los tipos pedidos (sin tipos pedidos, vale cualquiera). */
const ofTypes = (exercise: PauExercise, types: readonly ExerciseType[] | undefined) =>
  !types?.length || !!exercise.types?.some(own => types.some(wanted => wanted.topic === own.topic && wanted.type === own.type));

const wanted = (exercise: PauExercise, options: PickOptions) => insideTopics(exercise, options.topics) && ofTypes(exercise, options.types);

/** Cuanto más bajo, antes sale: sin hacer, sin salir antes, de un tema que aún no ha salido, del modelo nuevo. */
function rank(exercise: PauExercise, options: PickOptions, covered?: ReadonlySet<string>): number {
  return (
    (options.done.has(exercise.id) ? 4 : 0) +
    (options.used?.has(exercise.id) ? 2 : 0) +
    (covered?.size && exercise.topics.every(topic => covered.has(topic)) ? 1.5 : 0) +
    (exercise.year >= NEW_MODEL_FROM ? 0 : 1)
  );
}

/** «Ejercicio 1 · Análisis» en el puesto 3 → «Ejercicio 3 · Análisis» (las partes pueden repetirse o saltarse). */
export const numbered = (label: string, index: number) => label.replace(/^Ejercicio \d+/, `Ejercicio ${index + 1}`);

function best(pool: PauExercise[], options: PickOptions, next: () => number, taken: Set<string>, covered?: ReadonlySet<string>): PauExercise | null {
  let chosen: PauExercise | null = null;
  let chosenRank = Infinity;
  let chosenTie = 0;
  for (const exercise of pool) {
    if (taken.has(exercise.id) || taken.has(sameKey(exercise))) continue;
    const value = rank(exercise, options, covered);
    const tie = next();
    if (value < chosenRank || (value === chosenRank && tie < chosenTie)) {
      chosen = exercise;
      chosenRank = value;
      chosenTie = tie;
    }
  }
  return chosen;
}

/** Puntos de cada parte para que el simulacro sume 10. */
function scaled(parts: { part: ExamPart }[]): number[] {
  const total = parts.reduce((sum, { part }) => sum + part.points, 0) || 1;
  const points = parts.map(({ part }) => Math.round((part.points / total) * 10 * 100) / 100);
  // Lo que falte o sobre por redondear, a la última parte.
  const diff = Math.round((10 - points.reduce((sum, p) => sum + p, 0)) * 100) / 100;
  if (points.length) points[points.length - 1] = Math.round((points[points.length - 1] + diff) * 100) / 100;
  return points;
}

function pickMix(options: PickOptions): PickedExercise[] {
  const next = random(options.seed);
  const structure = adaptStructure(options.structure, options.topics);
  const pool = options.exercises.filter(exercise => usable(exercise) && wanted(exercise, options));
  const parts = structure.parts.map(part => ({ part, pool: pool.filter(exercise => fitsPart(exercise, part)) })).filter(({ pool }) => pool.length);
  const count = Math.max(1, Math.min(options.count, SIMULACRO_MAX_EXERCISES));
  const taken = new Set<string>();
  const covered = new Set<string>();
  const picked: { part: ExamPart; exercise: PauExercise }[] = [];
  // Vueltas por las partes, en el orden del examen, hasta tener los que se piden.
  for (let round = 0; picked.length < count && round < count; round++) {
    let added = false;
    for (const { part, pool } of parts) {
      if (picked.length >= count) break;
      const exercise = best(pool, options, next, taken, options.topics.length ? covered : undefined);
      if (!exercise) continue;
      taken.add(exercise.id);
      taken.add(sameKey(exercise));
      for (const topic of exercise.topics) covered.add(topic);
      picked.push({ part, exercise });
      added = true;
    }
    if (!added) break;
  }
  const points = scaled(picked);
  return picked.map(({ part, exercise }, i) => ({ id: exercise.id, part: numbered(part.label, i), points: points[i] }));
}

function pickExam(options: PickOptions): PickedExercise[] {
  const next = random(options.seed);
  const byExam = new Map<string, PauExercise[]>();
  for (const exercise of options.exercises) byExam.set(exercise.examId, [...(byExam.get(exercise.examId) ?? []), exercise]);
  let chosen: { part: ExamPart; exercise: PauExercise }[] = [];
  let chosenScore = Infinity;
  for (const exam of options.exams) {
    const list = byExam.get(exam.id) ?? [];
    // Un examen con algo fuera del temario no sale entero.
    if (!list.length || list.some(exercise => exerciseOutOfSyllabus(exercise.subject, exercise.topics))) continue;
    const parts: { part: ExamPart; exercise: PauExercise }[] = [];
    const taken = new Set<string>();
    const filtered = options.topics.length > 0 || !!options.types?.length;
    for (const part of options.structure.parts) {
      const exercise = list.find(exercise => usable(exercise) && fitsPart(exercise, part) && !taken.has(sameKey(exercise)));
      if (!exercise) continue;
      taken.add(sameKey(exercise));
      // Con temas o tipos elegidos, solo las partes que son de ellos.
      if (filtered && !wanted(exercise, options)) continue;
      parts.push({ part, exercise });
    }
    if (filtered ? !parts.length : parts.length < Math.ceil(options.structure.parts.length / 2)) continue;
    // Mejor: más partes, nada hecho, nada repetido, reciente. Empates: al azar.
    const score =
      (options.structure.parts.length - parts.length) * 100 +
      parts.reduce((sum, { exercise }) => sum + rank(exercise, options), 0) +
      (exam.variant === 'modelo' ? 1 : 0) +
      next();
    if (score < chosenScore) {
      chosen = parts;
      chosenScore = score;
    }
  }
  const points = scaled(chosen);
  return chosen.map(({ part, exercise }, i) => ({ id: exercise.id, part: part.label, points: points[i] }));
}

/** Los ejercicios del simulacro, en orden. Vacío si no hay ninguno de esos temas. */
export function pickExercises(options: PickOptions): PickedExercise[] {
  return options.structure.mode === 'exam' ? pickExam(options) : pickMix(options);
}

/** Nota total sobre 10 (con un decimal) a partir de los puntos de cada ejercicio. */
export function totalScore(results: readonly { score: number; points: number }[]): number {
  const max = results.reduce((sum, r) => sum + r.points, 0);
  if (!max) return 0;
  const got = results.reduce((sum, r) => sum + Math.min(Math.max(r.score, 0), r.points), 0);
  return Math.round((got / max) * 100) / 10;
}
