/** Lo que comparten el navegador y el Worker para la IA (sin dependencias). */

export type ExerciseMode = 'explain' | 'hint' | 'ask';

/** Lo que pide el alumno al pulsar cada botón del panel del ejercicio. */
export const MODE_TEXT: Record<Exclude<ExerciseMode, 'ask'>, string> = {
  explain: 'Explícame este ejercicio paso a paso.',
  hint: 'Quiero intentarlo yo: dame solo una pista para empezar, sin la solución ni los resultados.',
};

export const MODE_LABEL: Record<Exclude<ExerciseMode, 'ask'>, string> = { explain: 'Explícamelo', hint: 'Dame una pista' };

/** Caracteres como mucho de cada mensaje del alumno. Igual que AI_LIMITS.messageChars. */
export const MESSAGE_CHARS = 2000;

export type ChatTurn = { role: 'user' | 'assistant'; content: string };

/** Cada línea del streaming que manda /api/ai (NDJSON). */
export type StreamEvent =
  | { type: 'start'; remaining: number; conversationId?: string; title?: string }
  | { type: 'text'; text: string }
  /** title: el nuevo título de la conversación, si ha cambiado (foto sin texto). */
  | { type: 'done'; cut: boolean; title?: string }
  | { type: 'error'; message: string };

export const LIMIT_MESSAGES = {
  student: 'Has usado tus preguntas de hoy. Vuelve mañana.',
  photo: 'Una foto cuenta como 2 preguntas y hoy te queda 1. Escribe tu duda sin foto o vuelve mañana.',
  global: 'Hoy ya se han hecho muchas preguntas en Norte y la IA necesita descansar. Vuelve mañana.',
};
