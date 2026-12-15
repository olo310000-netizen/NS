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

/** Ejercicio de la Biblioteca que sale como tarjeta en el chat. Lo hace siempre el servidor, con datos reales. */
export type ExerciseCard = { subject: string; id: string; year: number; session: string; number: string; topic: string; image?: string };

/** Tarjetas como mucho en cada respuesta. */
export const MAX_CARDS = 3;

export const TOOL_NAMES = ['buscar_ejercicios', 'temas_frecuentes', 'mi_progreso', 'abrir_ejercicio'] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

/** Lo que ve el alumno mientras la IA consulta cada herramienta. */
export const TOOL_STATUS: Record<ToolName, string> = {
  buscar_ejercicios: 'Buscando en la Biblioteca…',
  temas_frecuentes: 'Contando los temas de la PAU…',
  mi_progreso: 'Mirando tu progreso…',
  abrir_ejercicio: 'Abriendo el ejercicio…',
};

/** cards: los ejercicios que salieron como tarjetas en esa respuesta (Profesor IA). */
export type ChatTurn = { role: 'user' | 'assistant'; content: string; cards?: ExerciseCard[] };

/** Cada línea del streaming que manda /api/ai (NDJSON). */
export type StreamEvent =
  /** photos: fotos que le quedan hoy (Profesor IA). */
  | { type: 'start'; remaining: number; photos?: number; conversationId?: string; title?: string }
  | { type: 'text'; text: string }
  /** La IA consulta una herramienta (y cuánto le queda al alumno hoy, si ha cambiado). */
  | { type: 'tool'; name: ToolName; remaining?: number }
  /** Ejercicios de la respuesta, como tarjetas. */
  | { type: 'cards'; cards: ExerciseCard[] }
  /** title: el nuevo título de la conversación, si ha cambiado (foto sin texto). */
  | { type: 'done'; cut: boolean; title?: string }
  | { type: 'error'; message: string };

export const LIMIT_MESSAGES = {
  student: 'Has usado tus preguntas de hoy. Vuelve mañana.',
  photo: 'Ya has mandado todas tus fotos de hoy. Escribe tu duda sin foto o vuelve mañana.',
  global: 'Hoy ya se han hecho muchas preguntas en Norte y la IA necesita descansar. Vuelve mañana.',
};
