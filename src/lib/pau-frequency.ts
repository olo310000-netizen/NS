/**
 * «Qué cae más»: en cuántos exámenes de la PAU ha salido cada tema de una asignatura.
 * Lo calcula `npm run build:pau` y se guarda en el archivo de cada asignatura (campo `frequency`),
 * así que se actualiza solo cuando cambian los datos. Explicado en docs/PAU-DATOS.md.
 *
 * Puro y sin dependencias de React: lo usan los scripts, los tests y la Biblioteca.
 */
import type { PauExam, PauExercise, PauFrequency, PauFrequencyWarning } from './pau-model.ts';
import { subjects } from './subjects.ts';
import { NEW_MODEL_FROM, isOutOfSyllabus, topicGroup } from './pau-syllabus.ts';

export const FREQUENCY_RULES = {
  /** Con menos exámenes que cuenten, no se enseñan porcentajes. */
  minExams: 10,
  /** Parte de las entradas con temas puestos por palabras clave (topicsAuto) a partir de la cual no son fiables. */
  maxAutoShare: 0.25,
  /** Con menos temas concretos (no genéricos), la asignatura está sin clasificar. */
  minTopics: 3,
  /** Si todos los temas salen en al menos esta parte de los exámenes, son las partes fijas del examen. */
  examPartShare: 0.9,
};

/**
 * Asignaturas con errores conocidos en los temas: no se enseñan porcentajes hasta limpiarlos.
 * Quita la asignatura de aquí cuando se arreglen sus temas en las fuentes.
 */
export const TOPICS_UNDER_REVIEW: Record<string, string> = {
  tecnologia:
    'Los nombres de los temas de 2024 y 2025 no coinciden del todo con los de 2026 (p. ej., «Máquinas y energía» y «Máquinas térmicas»). Los temas de Matemáticas que tenían algunos ejercicios ya están corregidos (src/data/pau-topics.json).',
};

/**
 * Exámenes que cuentan: los que se pusieron en una convocatoria de la PAU (ordinaria o extraordinaria;
 * titular, suplente, reserva, incidencias o incompatibilidad; también si el nombre no lo dice).
 * No cuentan los modelos (orientaciones publicadas antes del curso) ni las entradas que son solo criterios.
 */
export const countsAsExam = (exam: PauExam) => exam.variant !== 'modelo' && !/^criterios\b/i.test(exam.session.trim());

const plain = (text = '') => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Tema que agrupa preguntas de varios temas («Cuestiones de química», «Láminas de examen»…) o que es la propia asignatura. */
export const isGenericTopic = (topic: string, subjectName?: string) =>
  /^(cuestiones|problemas|laminas|desarrollo de temas)\b/.test(plain(topic)) || (!!subjectName && plain(topic) === plain(subjectName));

export function pauFrequency(subject: string, exams: readonly PauExam[], exercises: readonly PauExercise[]): PauFrequency {
  const counted = new Map(exams.filter(countsAsExam).map(exam => [exam.id, exam]));
  const entries = exercises.filter(exercise => counted.has(exercise.examId) && exercise.topics.length > 0);
  const examIds = new Set(entries.map(exercise => exercise.examId));
  const total = examIds.size;
  if (!total) return { exams: 0, warning: 'pocos-examenes', topics: [] };

  type Row = { exams: Set<string>; recent: Set<string>; last: number; types: Map<string, Row> };
  const row = () => ({ exams: new Set<string>(), recent: new Set<string>(), last: 0, types: new Map<string, Row>() });
  const add = (target: Row, examId: string, year: number, outside: boolean) => {
    target.exams.add(examId);
    if (year >= NEW_MODEL_FROM && !outside) target.recent.add(examId);
    target.last = Math.max(target.last, year);
  };
  const byTopic = new Map<string, Row>();
  for (const exercise of entries) {
    const year = counted.get(exercise.examId)!.year;
    for (const topic of exercise.topics) {
      const outside = isOutOfSyllabus(subject, topic);
      const current = byTopic.get(topic) ?? row();
      add(current, exercise.examId, year, outside);
      for (const { type } of (exercise.types ?? []).filter(t => t.topic === topic)) {
        const typeRow = current.types.get(type) ?? row();
        add(typeRow, exercise.examId, year, outside);
        current.types.set(type, typeRow);
      }
      byTopic.set(topic, current);
    }
  }
  const recentIds = [...examIds].filter(id => counted.get(id)!.year >= NEW_MODEL_FROM);
  const recentYears = recentIds.map(id => counted.get(id)!.year);
  const withRecent = recentIds.length > 0;
  const name = subjects[subject];
  const byCount = <T extends { exams: number; last: number; recent?: number }>(a: T, b: T) => b.exams - a.exams || b.last - a.last || (b.recent ?? 0) - (a.recent ?? 0);
  const topics = [...byTopic]
    .map(([topic, data]) => {
      const outside = isOutOfSyllabus(subject, topic);
      const group = topicGroup(subject, topic);
      const types = [...data.types]
        .map(([type, t]) => ({ type, exams: t.exams.size, last: t.last, ...(withRecent && !outside ? { recent: t.recent.size } : {}) }))
        .sort((a, b) => byCount(a, b) || a.type.localeCompare(b.type, 'es'));
      return {
        topic,
        exams: data.exams.size,
        last: data.last,
        ...(withRecent && !outside ? { recent: data.recent.size } : {}),
        ...(isGenericTopic(topic, name) ? { generic: true as const } : {}),
        ...(group ? { group } : {}),
        ...(outside ? { outOfSyllabus: true as const } : {}),
        ...(types.length ? { types } : {}),
      };
    })
    .sort((a, b) => Number(!!a.outOfSyllabus) - Number(!!b.outOfSyllabus) || byCount(a, b) || a.topic.localeCompare(b.topic, 'es'));
  const years = [...examIds].map(id => counted.get(id)!.year);

  const specific = topics.filter(topic => !topic.generic);
  const autoShare = entries.filter(exercise => exercise.topicsAuto).length / entries.length;
  const warning: PauFrequencyWarning | undefined =
    total < FREQUENCY_RULES.minExams
      ? 'pocos-examenes'
      : TOPICS_UNDER_REVIEW[subject]
        ? 'en-revision'
        : autoShare >= FREQUENCY_RULES.maxAutoShare
          ? 'temas-automaticos'
          : specific.length < FREQUENCY_RULES.minTopics
            ? 'sin-temas'
            : specific.every(topic => topic.exams / total >= FREQUENCY_RULES.examPartShare)
              ? 'partes-del-examen'
              : undefined;

  const recent = { from: NEW_MODEL_FROM, exams: recentIds.length, ...(withRecent ? { years: [Math.min(...recentYears), Math.max(...recentYears)] as [number, number] } : {}) };
  return { exams: total, years: [Math.min(...years), Math.max(...years)], ...(warning ? { warning } : {}), topics, recent };
}

/** Porcentaje entero de exámenes en que ha salido un tema. */
export const topicShare = (topicExams: number, total: number) => (total ? Math.round((topicExams / total) * 100) : 0);

/** Por qué no hay porcentajes, dicho para el alumno. */
export function frequencyWarningText(warning: PauFrequencyWarning, subjectName: string) {
  if (warning === 'pocos-examenes') return `Aún hay pocos exámenes de ${subjectName} para sacar porcentajes.`;
  if (warning === 'partes-del-examen') return `Todos los exámenes de ${subjectName} tienen las mismas partes: por eso no hay porcentajes.`;
  return `Los temas de ${subjectName} todavía no están bien clasificados: por eso no hay porcentajes.`;
}
