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

/** Cómo se calcula la nota de un trimestre: con categorías y porcentajes, o con criterios de evaluación. */
export type GradingMethod = 'categorias' | 'criterios';

/**
 * Pruebas especiales. subida: «subida por tema» (por criterios: si su nota llega a la media que
 * tenías en sus criterios, todos pasan a tener esa nota). lectura: bonus (con un 5 o más, suma
 * nota/10 al trimestre, hasta 10). no_cuenta: se apunta, pero no entra en la nota.
 */
export type TestSpecial = '' | 'subida' | 'lectura' | 'no_cuenta';

/** Una prueba de la configuración de la asignatura (de una plantilla de clase o del alumno). */
export interface TestDef {
  id: string;
  name: string;
  /** 1–3, o 0 si vale para cualquier trimestre. */
  term: number;
  /** Categoría que se propone al poner la nota (por categorías). */
  category: string;
  /** Criterios de evaluación (por criterios). */
  criteria: string[];
  special: TestSpecial;
  /** Id de la prueba con la que hace media (recuperaciones, subidas…): solo en sus criterios. */
  averageWith: string;
}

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
  /** Por defecto, por categorías. */
  method?: GradingMethod;
  /** Pruebas de la asignatura: de ellas salen los criterios y lo especial de cada nota. */
  tests?: readonly TestDef[];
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
  /** Prueba de la configuración (sus criterios y lo especial mandan sobre los de la nota). */
  test?: string;
  criteria?: readonly string[];
  special?: TestSpecial;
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

export interface CriterionScore {
  id: string;
  mean: number | null;
  /** Pruebas donde sale. */
  count: number;
}

export interface TermScore extends Score {
  term: Term;
  categories: CategoryScore[];
  /** Por criterios: la nota de cada criterio (vacío por categorías). */
  criteria: CriterionScore[];
  /** Lo que suma el bonus de lectura (0 si no hay). */
  bonus: number;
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
  /** Por criterios: la nota de cada criterio con todas las notas del curso (modo "continua"). */
  courseCriteria: CriterionScore[];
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

/** La nota con lo que dice su prueba de la configuración (criterios, lo especial y con qué hace media). */
type Resolved = MarkEntry & { criteria: string[]; special: TestSpecial; averageWith: string; test: string };
function resolve(rules: GradingRules, entry: MarkEntry): Resolved {
  const def = entry.test ? rules.tests?.find(test => test.id === entry.test) : undefined;
  return {
    ...entry,
    test: entry.test ?? '',
    // Los criterios propios de la nota mandan (la subida elige sus temas); si no, los de su prueba.
    criteria: [...new Set(entry.criteria?.length ? entry.criteria : (def?.criteria ?? []))],
    special: def?.special ?? entry.special ?? '',
    averageWith: def?.averageWith ?? '',
  };
}

const mean = (values: readonly number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);

/**
 * Por criterios: cada criterio es la media de las pruebas donde sale (una vez por prueba); una
 * prueba que hace media con otra (recuperación) no cuenta aparte en los criterios de las dos: allí
 * esa otra vale la media de las dos. Después, las subidas por tema, por fecha. La nota es la media
 * de todos los criterios, con el mismo peso.
 */
function combineCriteria(notes: readonly Resolved[]): { criteria: CriterionScore[]; value: number | null } {
  const tests = notes.filter(note => note.special === '' && note.criteria.length);
  const values = new Map<string, number[]>();
  const order: string[] = [];
  const add = (criterion: string, value: number) => {
    if (!values.has(criterion)) {
      values.set(criterion, []);
      order.push(criterion);
    }
    values.get(criterion)!.push(value);
  };
  for (const note of tests) {
    for (const criterion of note.criteria) {
      if (note.averageWith) {
        // Hace media con su prueba: si esa prueba está y tiene el criterio, va dentro de ella.
        const joined = tests.some(other => other !== note && other.test === note.averageWith && other.criteria.includes(criterion));
        if (joined) continue;
        add(criterion, note.mark);
        continue;
      }
      const partners = tests.filter(other => other.averageWith && other.averageWith === note.test && other !== note && other.criteria.includes(criterion));
      add(criterion, mean([note.mark, ...partners.map(other => other.mark)])!);
    }
  }
  const grades = new Map(order.map(criterion => [criterion, mean(values.get(criterion)!)!]));
  const counts = new Map(order.map(criterion => [criterion, values.get(criterion)!.length]));
  // Subidas por tema, por fecha: si llegan a la media que tenías en sus criterios, todos pasan a su nota.
  const raises = notes.filter(note => note.special === 'subida' && note.criteria.length).sort((a, b) => a.date.localeCompare(b.date));
  for (const raise of raises) {
    const before = mean(raise.criteria.flatMap(criterion => (grades.has(criterion) ? [grades.get(criterion)!] : [])));
    if (before !== null && raise.mark < before) continue;
    for (const criterion of raise.criteria) {
      if (!grades.has(criterion)) {
        order.push(criterion);
        counts.set(criterion, 0);
      }
      grades.set(criterion, raise.mark);
    }
  }
  const criteria = order.map(id => ({ id, mean: grades.get(id) ?? null, count: counts.get(id) ?? 0 }));
  return { criteria, value: mean(criteria.flatMap(c => (c.mean === null ? [] : [c.mean]))) };
}

/** Bonus de lectura: cada lectura con un 5 o más suma nota/10. */
const readingBonus = (notes: readonly Resolved[]) =>
  notes.filter(note => note.special === 'lectura' && note.mark >= 5).reduce((sum, note) => sum + note.mark / 10, 0);

/** La nota de un grupo de notas (un trimestre o todo el curso), según el método de la asignatura. */
function combineNotes(rules: GradingRules, notes: readonly MarkEntry[]) {
  const resolved = notes.map(note => resolve(rules, note));
  if (rules.method === 'criterios') {
    const combined = combineCriteria(resolved);
    const scores = rules.categories.map(category => ({ category, mean: null, count: 0 }));
    return { scores, criteria: combined.criteria, value: combined.value, provisional: false, resolved };
  }
  // Por categorías, las pruebas especiales no entran en las categorías (una subida cuenta como una nota más).
  const counted = resolved.filter(note => note.special === '' || note.special === 'subida');
  return { ...combineCategories(rules.categories, counted), criteria: [] as CriterionScore[], resolved };
}

export function termScore(rules: GradingRules, entries: readonly MarkEntry[], term: Term): TermScore {
  const notes = notesOf(entries).filter(entry => entry.term === term);
  const combined = combineNotes(rules, notes);
  const bonus = combined.value === null ? 0 : readingBonus(combined.resolved);
  // Con bonus, como mucho un 10 (sin bonus no se recorta: «¿Qué nota necesito?» prueba notas de más de 10).
  const value = combined.value === null ? null : bonus > 0 ? Math.min(10, combined.value + bonus) : combined.value;
  const retakeEntry = latest(entries.filter(entry => entry.kind === 'recuperacion_trimestre' && entry.term === term));
  const base = { term, categories: combined.scores, criteria: combined.criteria, bonus: value === null ? 0 : value - combined.value! };

  if (!retakeEntry) {
    return { ...base, value, provisional: combined.provisional, beforeRetake: value, retake: null };
  }
  return {
    ...base,
    value: applyRetake(rules.retakePolicy, value, retakeEntry.mark),
    provisional: false,
    beforeRetake: value,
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
  // Evaluación continua: todo el curso junto (el bonus de lectura es de cada trimestre: aquí no entra).
  const course = combineNotes(rules, notesOf(entries));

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

  return { terms, courseCategories: course.scores, courseCriteria: course.criteria, final, hasMarks: entries.length > 0 };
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
  /** Por criterios: su prueba de la configuración, o sus criterios. */
  test?: string;
  criteria?: string[];
}

const NEEDED_TOLERANCE = 1e-9;

/** Categoría con más porcentaje: la que se usa para "el próximo examen" si no se elige otra. */
export function mainCategory(categories: readonly Category[]): Category | null {
  let best: Category | null = null;
  for (const category of categories) if (!best || category.percent > best.percent) best = category;
  return best;
}

function withNextNote(entries: readonly MarkEntry[], next: NextNote, mark: number): MarkEntry[] {
  const extra = { ...(next.test ? { test: next.test } : {}), ...(next.criteria ? { criteria: next.criteria } : {}) };
  return [...entries, { kind: 'nota', term: next.term, category: next.category, mark, weight: next.weight, date: '9999-12-31', ...extra }];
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
