// Junta los datos de Notas con las asignaturas del alumno y calcula sus medias.
// Lo usan la sección Notas y la Calculadora PAU.
import { colors, subjects } from './subjects.ts';
import { bachilleratoMean, secondYearMean, subjectScore } from './grades-math.ts';
import type { BachilleratoMean, SecondYearMean, SubjectScore } from './grades-math.ts';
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
  subjects: GradeSubject[];
  second: SecondYearMean;
  bach: BachilleratoMean;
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
 * Asignaturas que se ven en Notas: las de la PAU elegidas en Ajustes (en ese orden)
 * y después las propias, por orden alfabético. Las notas de asignaturas de la PAU
 * que ya no están elegidas se conservan, pero no se muestran ni cuentan.
 */
export function summarizeGrades(data: GradesData, allowed: readonly string[]): GradesSummary {
  const pau = allowed
    .filter(id => id !== 'general' && id in subjects)
    .map(id => ({ id, name: subjects[id], color: colors[id], custom: false, config: data.configs[id] ?? defaultSubjectConfig() }));

  const custom = Object.entries(data.configs)
    .filter(([id]) => isCustomSubject(id))
    .map(([id, config]) => ({ id, name: config.name, color: customColor(id), custom: true, config }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));

  const list: GradeSubject[] = [...pau, ...custom].map(subject => {
    const items = data.items.filter(item => item.subject === subject.id);
    return { ...subject, items, score: subjectScore(subject.config, items) };
  });

  const second = secondYearMean(list.map(subject => ({ score: subject.score.final, countsForMean: subject.config.countsForMean })));
  return { subjects: list, second, bach: bachilleratoMean(data.firstYear, second) };
}
