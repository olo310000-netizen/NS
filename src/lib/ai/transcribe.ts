/**
 * Transcripción nocturna: de madrugada, la IA pasa a texto los ejercicios de la Biblioteca que
 * solo tienen imagen. Aquí va lo puro: qué ejercicios y en qué orden, las instrucciones para
 * la IA, la franja horaria y cómo se clasifica cada resultado. La cola en D1, la pasada del
 * cron y /api/transcripciones están en transcribe-store.ts.
 * De momento los alumnos no ven nada de esto.
 */
import type { PauSubjectData } from '../pau-model.ts';
import { subjects } from '../subjects.ts';
import { madridDayTime } from '../tz.ts';
import { AI_LIMITS } from './config.ts';
import type { AiMessage, AiPart } from './provider.ts';

/** Asignaturas que se transcriben, en este orden. */
export const TRANSCRIBE_SUBJECTS = ['lengua', 'arte', 'geografia', 'biologia', 'empresa', 'quimica', 'mates-sociales', 'dibujo'] as const;
export type TranscribeSubject = (typeof TRANSCRIBE_SUBJECTS)[number];

/**
 * Cron de wrangler.json para la transcripción: cada 2 minutos de 01:00 a 03:58 UTC. Cubre
 * las 03:00–05:00 de Madrid en invierno (UTC+1: de 02:00 a 04:00 UTC) y en verano (UTC+2:
 * de 01:00 a 03:00 UTC); fuera de la franja, la pasada no hace nada.
 */
export const TRANSCRIBE_CRON = '*/2 1-3 * * *';

/** Va al principio de las instrucciones (el proveedor falso lo reconoce). */
export const TRANSCRIBE_MARKER = 'TRANSCRIPCIÓN DE EXAMEN';

/** pendiente y en_curso son de la cola; hecho, dudoso y error, el resultado. */
export type TranscribeStatus = 'pendiente' | 'en_curso' | 'hecho' | 'dudoso' | 'error';

/** Formatos de imagen que lee el modelo (los PDF de algunas láminas de Dibujo no). */
const READABLE = /\.(png|jpe?g|webp)$/i;

/** Ejercicios de una asignatura sin enunciado en texto y con imagen que lee el modelo, en el orden de la Biblioteca. */
export function transcribeCandidates(data: Pick<PauSubjectData, 'exercises'>): { id: string; images: string[] }[] {
  return data.exercises
    .filter(exercise => !exercise.statement?.text && exercise.images.length > 0 && exercise.images.every(path => READABLE.test(path)))
    .map(exercise => ({ id: exercise.id, images: exercise.images }));
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** ¿Es hora de transcribir? (de 03:00 a 05:00 en Madrid, con cambio de hora incluido). */
export function inTranscribeWindow(now: Date, window: { from: string; to: string } = AI_LIMITS.transcribe.window): boolean {
  const time = minutes(madridDayTime(now.getTime()).time);
  return time >= minutes(window.from) && time < minutes(window.to);
}

/** Pasadas del cron dentro de la franja cada noche (con TRANSCRIBE_CRON, una cada 2 minutos: 60). */
export function runsPerNight(window: { from: string; to: string } = AI_LIMITS.transcribe.window, cron: string = TRANSCRIBE_CRON): number {
  const step = Number(/^\*\/(\d+)\s/.exec(cron)?.[1] ?? 1);
  return Math.floor((minutes(window.to) - minutes(window.from)) / step);
}

const RULES = [
  'Copia el texto de las imágenes tal cual, palabra por palabra y en el mismo orden. No resuelvas nada, no expliques, no corrijas faltas ni erratas y no añadas nada tuyo.',
  'Respeta la numeración, los apartados a), b), c)… y las puntuaciones tal como aparecen (por ejemplo, «(1 punto)»).',
  'Fórmulas, ecuaciones, reacciones y símbolos matemáticos o químicos en LaTeX: $...$ dentro de una línea y $$...$$ en una línea aparte.',
  'Tablas en Markdown.',
  'Cada figura, gráfica, mapa, dibujo o foto: [FIGURA: descripción breve con todos los datos que se ven (números, etiquetas, ejes, cotas, unidades)].',
  'Lo que no se lea bien: [ILEGIBLE]. No lo adivines.',
  'Si hay instrucciones generales del examen (tiempo, cómo elegir las preguntas, materiales…), ponlas al principio en un párrafo que empiece por «INSTRUCCIONES:», separadas del ejercicio.',
  'Responde solo con la transcripción: sin presentación, sin comentarios y sin bloques de código.',
];

const DRAWING =
  'Es una lámina de Dibujo Técnico: lo más importante es describirla con precisión en [FIGURA: …]: qué elementos hay (puntos, rectas, planos, vistas, piezas, circunferencias…), dónde están, sus medidas, cotas, escalas y ángulos, y cualquier dato escrito en ella.';

/** Lo que se le manda a la IA: instrucciones y las imágenes del ejercicio (data URL), en orden. */
export function transcribeMessages(subject: string, images: string[]): AiMessage[] {
  const name = subjects[subject] ?? subject;
  const system =
    `${TRANSCRIBE_MARKER}. Pasas a texto ejercicios de exámenes de la PAU de Andalucía (${name}) para una biblioteca de estudio.\n\n` +
    `Reglas:\n${RULES.map(rule => `- ${rule}`).join('\n')}` +
    (subject === 'dibujo' ? `\n\n${DRAWING}` : '');
  const ask = images.length === 1 ? 'Transcribe este ejercicio.' : `Transcribe este ejercicio: son ${images.length} imágenes, en orden.`;
  const content: AiPart[] = [{ type: 'text', text: ask }, ...images.map(url => ({ type: 'image_url' as const, image_url: { url } }))];
  return [
    { role: 'system', content: system },
    { role: 'user', content },
  ];
}

/** Quita lo que sobra alrededor (espacios y un bloque de código que lo envuelva todo). */
export function cleanTranscription(text: string): string {
  return text
    .trim()
    .replace(/^```[a-z]*\n([\s\S]*?)\n?```$/i, '$1')
    .trim();
}

export type TranscribeVerdict = { status: 'hecho' | 'dudoso'; note?: string };

const REFUSAL = /^(lo siento|no puedo|no es posible|no se puede|no hay (ningún )?texto|i'?m sorry|i can'?t|i cannot|sorry)/i;
const INSTRUCTIONS = /^\W*INSTRUCCIONES\W*:/i;

/**
 * hecho, o dudoso con el motivo: si tiene partes ilegibles, si se cortó, si es muy corta
 * (sin contar las instrucciones del examen) o si no parece un ejercicio.
 */
export function classifyTranscription(text: string, cut: boolean, minChars: number = AI_LIMITS.transcribe.minChars): TranscribeVerdict {
  const clean = cleanTranscription(text);
  if (REFUSAL.test(clean)) return { status: 'dudoso', note: 'no parece un ejercicio' };
  if (/\[\s*ILEGIBLE\s*\]/i.test(clean)) return { status: 'dudoso', note: 'tiene partes ilegibles' };
  if (cut) return { status: 'dudoso', note: 'se cortó: es más larga de lo que cabe' };
  const body = clean
    .split(/\n\s*\n/)
    .filter(paragraph => !INSTRUCTIONS.test(paragraph.trim()))
    .join('\n\n')
    .trim();
  if (!body) return { status: 'dudoso', note: 'solo trae instrucciones: no parece un ejercicio' };
  if (body.replace(/\s+/g, ' ').length < minChars) return { status: 'dudoso', note: 'muy corta' };
  if (!/\p{L}{3}/u.test(body)) return { status: 'dudoso', note: 'no parece un ejercicio' };
  return { status: 'hecho' };
}
