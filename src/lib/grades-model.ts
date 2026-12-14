// Junta los datos de Notas con las asignaturas del alumno y calcula sus medias.
// Lo usan la sección Notas y la Calculadora PAU.
import { colors, subjects } from './subjects.ts';
import { bachilleratoMean, secondYearMean, subjectScore } from './grades-math.ts';
import type { BachilleratoMean, FirstYear, SecondYearMean, SubjectScore } from './grades-math.ts';
import { defaultSubjectConfig, isCustomSubject } from './grades-schema.ts';
import type { GradeItem, GradesData, SubjectConfig } from './grades-schema.ts';

export interface GradeSubject {
  id: string;
  name: string;
  color: string;
  /** Asignatura propia (no de la PAU). */
  custom: boolean;
  config: SubjectConfig;
  items: GradeItem[];
  score: SubjectScore;
}

export interface GradesSummary {
  /** Curso que se ve en Notas. */
  course: 1 | 2;
  /** Asignaturas de ese curso. */
  subjects: GradeSubject[];
  /** Media de 2.º (asignaturas de 2.º). */
  second: SecondYearMean;
  /** Media de 1.º calculada con las notas de 1.º (sin notas, value null). */
  firstMean: SecondYearMean;
  /** La media de 1.º que entra en la de Bachillerato: la de las notas de 1.º si las hay; si no, la escrita a mano. */
  firstYear: FirstYear & { auto: boolean; provisional: boolean };
  bach: BachilleratoMean;
}

export interface SummaryOptions {
  /** Curso que se ve (por defecto, 2.º). */
  course?: 1 | 2;
  /** Asignaturas de 1.º elegidas en Ajustes. */
  firstAllowed?: readonly string[];
}

const CUSTOM_PALETTE = Object.entries(colors)
  .filter(([id]) => id !== 'general')
  .map(([, color]) => color);

/** El color de una asignatura propia sale de su id, así no cambia al añadir otras. */
function customColor(id: string): string {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return CUSTOM_PALETTE[hash % CUSTOM_PALETTE.length];
}

/**
 * Asignaturas de cada curso en Notas: las elegidas en Ajustes (en ese orden) y después las
 * propias de ese curso, por orden alfabético. Las notas de asignaturas que ya no están elegidas
 * se conservan, pero no se muestran ni cuentan. Las de 1.º y 2.º van separadas.
 */
export function summarizeGrades(data: GradesData, allowed: readonly string[], options: SummaryOptions = {}): GradesSummary {
  const course = options.course ?? 2;
  const listFor = (ids: readonly string[], year: 1 | 2): GradeSubject[] => {
    const chosen = ids
      .filter(id => id !== 'general' && id in subjects)
      .map(id => ({ id, name: subjects[id], color: colors[id], custom: false, config: data.configs[id] ?? defaultSubjectConfig() }));
    const custom = Object.entries(data.configs)
      .filter(([id, config]) => isCustomSubject(id) && config.course === year)
      .map(([id, config]) => ({ id, name: config.name, color: customColor(id), custom: true, config }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    return [...chosen, ...custom].map(subject => {
      const items = data.items.filter(item => item.subject === subject.id);
      return { ...subject, items, score: subjectScore(subject.config, items) };
    });
  };
  const meanOf = (list: GradeSubject[]) =>
    secondYearMean(list.map(subject => ({ score: subject.score.final, countsForMean: subject.config.countsForMean })));

  const secondList = listFor(allowed, 2);
  const firstList = listFor(options.firstAllowed ?? [], 1);
  const second = meanOf(secondList);
  const firstMean = meanOf(firstList);
  const firstYear =
    firstMean.value !== null
      ? { mean: firstMean.value, subjects: firstMean.count, auto: true, provisional: firstMean.provisional }
      : { ...data.firstYear, auto: false, provisional: false };
  const bach = bachilleratoMean(firstYear, second);
  if (bach.value !== null && firstYear.provisional) bach.provisional = true;
  return { course, subjects: course === 1 ? firstList : secondList, second, firstMean, firstYear, bach };
}
