/**
 * Temario actual de la PAU de Andalucía (curso 2026-27) por encima de los datos de la Biblioteca:
 * desde qué año cuenta el «modelo nuevo», grupos de autores de Filosofía y temas que ya no entran.
 * Puro y sin dependencias: lo usan build:pau (pau-frequency.ts), la Biblioteca, la IA y los simulacros.
 */

/** Primer año del modelo de examen actual (PAU de 2025, LOMLOE). */
export const NEW_MODEL_FROM = 2025;

/** Grupos de temas (Historia de la Filosofía 2026-27: dos grupos de cuatro autores). */
export const TOPIC_GROUPS: Record<string, Record<string, string>> = {
  filosofia: {
    Platón: 'Grupo 1',
    Descartes: 'Grupo 1',
    Nietzsche: 'Grupo 1',
    'Ortega y Gasset': 'Grupo 1',
    Aristóteles: 'Grupo 2',
    Locke: 'Grupo 2',
    Kant: 'Grupo 2',
    'Hannah Arendt': 'Grupo 2',
  },
};

/**
 * Temas que ya no entran en la PAU: sus ejercicios se quedan en la Biblioteca (marcados),
 * pero no salen en los simulacros ni en «Qué cae más» del modelo nuevo.
 */
export const OUT_OF_SYLLABUS: Record<string, string[]> = {
  filosofia: ['Tomás de Aquino'],
};

export const OUT_OF_SYLLABUS_LABEL = 'Fuera del temario actual';

export const topicGroup = (subject: string, topic: string): string | undefined => TOPIC_GROUPS[subject]?.[topic];

export const isOutOfSyllabus = (subject: string, topic: string) => !!OUT_OF_SYLLABUS[subject]?.includes(topic);

/** Un ejercicio está fuera del temario si todos sus temas lo están. */
export const exerciseOutOfSyllabus = (subject: string, topics: readonly string[]) =>
  topics.length > 0 && topics.every(topic => isOutOfSyllabus(subject, topic));
