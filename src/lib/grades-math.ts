// Cálculos de la sección Notas. Módulo puro: sin React, sin base de datos y sin
// dependencias, para poder probarlo con node:test. No redondea nunca: el
// redondeo a 2 decimales se hace solo al mostrar las cifras.

export type Term = 1 | 2 | 3;
export const TERMS: readonly Term[] = [1, 2, 3];

/** "trimestres": media ponderada de los 3 trimestres. "continua": todas las notas del curso juntas. */
export type FinalMode = 'trimestres' | 'continua';

/** Cómo cuenta una recuperación frente a la nota que tenías. */
export type RetakePolicy = 'sustituye' | 'la_mas_alta' | 'maximo_5';

export type EntryKind = 'nota' | 'recuperacion_trimestre' | 'recuperacion_final';

export interface Category {
  id: string;
  name: string;
  /** Porcentaje de la nota (entre todas suman 100). */
  percent: number;
}

export interface GradingRules {
  categories: Category[];
  mode: FinalMode;
  /** Peso relativo de cada trimestre en el modo "trimestres". */
  termWeights: readonly [number, number, number];
  retakePolicy: RetakePolicy;
}

export interface MarkEntry {
  kind: EntryKind;
  /** 1–3 para notas y recuperaciones de trimestre; 0 para la recuperación final. */
  term: number;
  /** Id de la categoría (solo en las notas). */
  category: string;
  mark: number;
  /** Peso dentro de su categoría. */
  weight: number;
  /** AAAA-MM-DD */
  date: string;
}

export interface Score {
  value: number | null;
  /** Hay nota, pero faltan datos (categorías o trimestres sin notas). */
  provisional: boolean;
}

export interface CategoryScore {
  category: Category;
  mean: number | null;
  count: number;
}

export interface TermScore extends Score {
  term: Term;
  categories: CategoryScore[];
  /** Nota del trimestre antes de aplicar la recuperación. */
  beforeRetake: number | null;
  /** Nota de la recuperación del trimestre, si la hay. */
  retake: number | null;
}

export interface FinalScore extends Score {
  beforeRetake: number | null;
  retake: number | null;
}

export interface SubjectScore {
  terms: TermScore[];
  /** Medias de categoría con todas las notas del curso (las usa el modo "continua"). */
  courseCategories: CategoryScore[];
  final: FinalScore;
  hasMarks: boolean;
}

export interface SecondYearMean extends Score {
  /** Asignaturas que entran en la media. */
  count: number;
  /** Suma de sus notas finales. */
  total: number;
}

export interface FirstYear {
  mean: number | null;
  subjects: number | null;
}

export interface BachilleratoMean extends Score {
  /** Media simple de los dos cursos porque falta el número de asignaturas de 1.º. */
  approximate: boolean;
}

const PERCENT_TOLERANCE = 1e-6;

export function weightedMean(marks: readonly { mark: number; weight: number }[]): number | null {
  let sum = 0;
  let weights = 0;
  for (const { mark, weight } of marks) {
    sum += mark * weight;
    weights += weight;
  }
  return weights > 0 ? sum / weights : null;
}

export function percentTotal(categories: readonly Category[]): number {
  return categories.reduce((total, category) => total + category.percent, 0);
}

export function percentsAddUp(categories: readonly Category[]): boolean {
  return Math.abs(percentTotal(categories) - 100) < PERCENT_TOLERANCE;
}

export function applyRetake(policy: RetakePolicy, original: number | null, retake: number): number {
  if (policy === 'sustituye') return retake;
  const counted = policy === 'maximo_5' ? Math.min(retake, 5) : retake;
  return original === null ? counted : Math.max(original, counted);
}

/** Combina las categorías con notas: suma de (porcentaje × media) / suma de esos porcentajes. */
function combineCategories(categories: readonly Category[], notes: readonly MarkEntry[]) {
  const scores: CategoryScore[] = categories.map(category => {
    const own = notes.filter(note => note.category === category.id);
    return { category, mean: weightedMean(own), count: own.length };
  });
  let sum = 0;
  let percents = 0;
  let missing = false;
  for (const score of scores) {
    if (score.mean === null) {
      missing = true;
      continue;
    }
    sum += score.category.percent * score.mean;
    percents += score.category.percent;
  }
  const value = percents > 0 ? sum / percents : null;
  return { scores, value, provisional: value !== null && missing };
}

/** La más reciente por fecha; con la misma fecha, la última de la lista. */
function latest(entries: readonly MarkEntry[]): MarkEntry | null {
  let found: MarkEntry | null = null;
  for (const entry of entries) {
    if (!found || entry.date >= found.date) found = entry;
  }
  return found;
}

const notesOf = (entries: readonly MarkEntry[]) => entries.filter(entry => entry.kind === 'nota');

export function termScore(rules: GradingRules, entries: readonly MarkEntry[], term: Term): TermScore {
  const notes = notesOf(entries).filter(entry => entry.term === term);
  const combined = combineCategories(rules.categories, notes);
  const retakeEntry = latest(entries.filter(entry => entry.kind === 'recuperacion_trimestre' && entry.term === term));

  if (!retakeEntry) {
    return {
      term,
      categories: combined.scores,
      value: combined.value,
      provisional: combined.provisional,
      beforeRetake: combined.value,
      retake: null,
    };
  }
  return {
    term,
    categories: combined.scores,
    value: applyRetake(rules.retakePolicy, combined.value, retakeEntry.mark),
    provisional: false,
    beforeRetake: combined.value,
    retake: retakeEntry.mark,
  };
}

function finalFromTerms(rules: GradingRules, terms: readonly TermScore[]): Score {
  let sum = 0;
  let weights = 0;
  let provisional = false;
  terms.forEach((score, index) => {
    const weight = rules.termWeights[index];
    if (weight <= 0) return;
    if (score.value === null) {
      provisional = true;
      return;
    }
    if (score.provisional) provisional = true;
    sum += weight * score.value;
    weights += weight;
  });
  const value = weights > 0 ? sum / weights : null;
  return { value, provisional: value !== null && provisional };
}

export function subjectScore(rules: GradingRules, entries: readonly MarkEntry[]): SubjectScore {
  const terms = TERMS.map(term => termScore(rules, entries, term));
  const course = combineCategories(rules.categories, notesOf(entries));

  let base: Score;
  if (rules.mode === 'continua') {
    const missingTerm = TERMS.some(term => !notesOf(entries).some(entry => entry.term === term));
    base = { value: course.value, provisional: course.value !== null && (course.provisional || missingTerm) };
  } else {
    base = finalFromTerms(rules, terms);
  }

  const retakeEntry = latest(entries.filter(entry => entry.kind === 'recuperacion_final'));
  const final: FinalScore = retakeEntry
    ? {
        value: applyRetake(rules.retakePolicy, base.value, retakeEntry.mark),
        provisional: false,
        beforeRetake: base.value,
        retake: retakeEntry.mark,
      }
    : { ...base, beforeRetake: base.value, retake: null };

  return { terms, courseCategories: course.scores, final, hasMarks: entries.length > 0 };
}

/** Media aritmética de las notas finales de las asignaturas con notas que cuentan para la media. */
export function secondYearMean(subjects: readonly { score: Score; countsForMean: boolean }[]): SecondYearMean {
  let total = 0;
  let count = 0;
  let provisional = false;
  for (const { score, countsForMean } of subjects) {
    if (!countsForMean) continue;
    if (score.value === null) {
      provisional = true;
      continue;
    }
    if (score.provisional) provisional = true;
    total += score.value;
    count += 1;
  }
  const value = count > 0 ? total / count : null;
  return { value, provisional: value !== null && provisional, count, total };
}

/**
 * En Andalucía la media de Bachillerato es la media de todas las materias de los dos cursos.
 * Con el número de asignaturas de 1.º se pondera por asignaturas; sin él, media simple (aproximada).
 */
export function bachilleratoMean(firstYear: FirstYear, second: SecondYearMean): BachilleratoMean {
  if (firstYear.mean === null || second.value === null) {
    return { value: null, provisional: false, approximate: false };
  }
  if (firstYear.subjects !== null && firstYear.subjects > 0) {
    const value = (firstYear.mean * firstYear.subjects + second.total) / (firstYear.subjects + second.count);
    return { value, provisional: second.provisional, approximate: false };
  }
  return { value: (firstYear.mean + second.value) / 2, provisional: second.provisional, approximate: true };
}

// --- ¿Qué nota necesito? ---

export type NeededMark =
  | { status: 'needed'; mark: number }
  /** Haría falta un 0 o menos: ya lo tienes. */
  | { status: 'reached' }
  /** Haría falta más de un 10. */
  | { status: 'unreachable' };

/** El próximo examen: en qué trimestre, de qué categoría y con qué peso dentro de ella. */
export interface NextNote {
  term: Term;
  category: string;
  weight: number;
}

const NEEDED_TOLERANCE = 1e-9;

/** Categoría con más porcentaje: la que se usa para "el próximo examen" si no se elige otra. */
export function mainCategory(categories: readonly Category[]): Category | null {
  let best: Category | null = null;
  for (const category of categories) if (!best || category.percent > best.percent) best = category;
  return best;
}

function withNextNote(entries: readonly MarkEntry[], next: NextNote, mark: number): MarkEntry[] {
  return [...entries, { kind: 'nota', term: next.term, category: next.category, mark, weight: next.weight, date: '9999-12-31' }];
}

/**
 * Resuelve qué nota hace falta. La nota (del trimestre o final) en función de la
 * nota del próximo examen es max(recta creciente, mínimo fijo) o una constante
 * (recuperación que sustituye), así que basta con evaluarla: con un 0 se ve si ya
 * se tiene; con un 10 si se puede llegar; y con 10 y 20 (en la parte recta) sale
 * la pendiente para despejar la nota exacta.
 */
function solveNeeded(valueWith: (mark: number) => number | null, target: number): NeededMark {
  const at = (mark: number) => valueWith(mark) ?? -Infinity;
  if (at(0) >= target - NEEDED_TOLERANCE) return { status: 'reached' };
  const withTen = at(10);
  if (withTen < target - NEEDED_TOLERANCE) return { status: 'unreachable' };
  const slope = (at(20) - withTen) / 10;
  if (!(slope > 0)) return { status: 'needed', mark: 10 };
  const mark = 10 - (withTen - target) / slope;
  return { status: 'needed', mark: Math.min(10, Math.max(0, mark)) };
}

/** Nota del próximo examen para llegar al objetivo del trimestre de ese examen. */
export function neededForTerm(rules: GradingRules, entries: readonly MarkEntry[], next: NextNote, target: number): NeededMark {
  return solveNeeded(mark => termScore(rules, withNextNote(entries, next, mark), next.term).value, target);
}

/** Nota del próximo examen para llegar al objetivo del curso (nota final). */
export function neededForCourse(rules: GradingRules, entries: readonly MarkEntry[], next: NextNote, target: number): NeededMark {
  return solveNeeded(mark => subjectScore(rules, withNextNote(entries, next, mark)).final.value, target);
}
