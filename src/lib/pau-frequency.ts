/**
 * «Qué cae más»: en cuántos exámenes de la PAU ha salido cada tema de una asignatura.
 * Lo calcula `npm run build:pau` y se guarda en el archivo de cada asignatura (campo `frequency`),
 * así que se actualiza solo cuando cambian los datos. Explicado en docs/PAU-DATOS.md.
 *
 * Puro y sin dependencias de React: lo usan los scripts, los tests y la Biblioteca.
 */
import type { PauExam, PauExercise, PauFrequency, PauFrequencyWarning } from './pau-model.ts';
import { subjects } from './subjects.ts';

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
    'En 2024 y 2025 muchos ejercicios tienen temas de Matemáticas II («Funciones y derivadas», «Integrales», «Geometría») y otros nombres que no coinciden con los de 2026.',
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

  const byTopic = new Map<string, { exams: Set<string>; last: number }>();
  for (const exercise of entries) {
    const year = counted.get(exercise.examId)!.year;
    for (const topic of exercise.topics) {
      const row = byTopic.get(topic) ?? { exams: new Set<string>(), last: year };
      row.exams.add(exercise.examId);
      row.last = Math.max(row.last, year);
      byTopic.set(topic, row);
    }
  }
  const name = subjects[subject];
  const topics = [...byTopic]
    .map(([topic, row]) => ({ topic, exams: row.exams.size, last: row.last, ...(isGenericTopic(topic, name) ? { generic: true as const } : {}) }))
    .sort((a, b) => b.exams - a.exams || b.last - a.last || a.topic.localeCompare(b.topic, 'es'));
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

  return { exams: total, years: [Math.min(...years), Math.max(...years)], ...(warning ? { warning } : {}), topics };
}

/** Porcentaje entero de exámenes en que ha salido un tema. */
export const topicShare = (topicExams: number, total: number) => (total ? Math.round((topicExams / total) * 100) : 0);

/** Por qué no hay porcentajes, dicho para el alumno. */
export function frequencyWarningText(warning: PauFrequencyWarning, subjectName: string) {
  if (warning === 'pocos-examenes') return `Aún hay pocos exámenes de ${subjectName} para sacar porcentajes.`;
  if (warning === 'partes-del-examen') return `Todos los exámenes de ${subjectName} tienen las mismas partes: por eso no hay porcentajes.`;
  return `Los temas de ${subjectName} todavía no están bien clasificados: por eso no hay porcentajes.`;
}
