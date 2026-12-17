/**
 * Transcripción de ejercicios con la API de Gemini (ver config.ts, GEMINI). Aquí va lo puro:
 * qué ejercicios y en qué orden, las instrucciones (con varios ejercicios por petición), cómo
 * se leen las respuestas, cómo se clasifica cada transcripción y cuánto se parecen dos. La
 * cola en D1, la pasada del cron y /api/transcripciones están en transcribe-store.ts.
 * De momento los alumnos no ven nada de esto.
 */
import type { PauExercise, PauSubjectData } from '../pau-model.ts';
import { subjects } from '../subjects.ts';
import { GEMINI } from './config.ts';
import type { GeminiPart } from './gemini.ts';

/** Asignaturas que se transcriben desde las imágenes de sus ejercicios, en este orden. */
export const TRANSCRIBE_SUBJECTS = ['lengua', 'arte', 'geografia', 'biologia', 'empresa', 'quimica', 'mates-sociales', 'dibujo'] as const;
/** Asignaturas que se transcriben desde el PDF de cada examen (están en web/pau), en este orden. */
export const PDF_SUBJECTS = ['matematicas', 'fisica', 'tecnologia', 'ingles', 'historia', 'filosofia'] as const;
export const ALL_TRANSCRIBE_SUBJECTS: readonly string[] = [...TRANSCRIBE_SUBJECTS, ...PDF_SUBJECTS];
export type TranscribeSubject = (typeof TRANSCRIBE_SUBJECTS)[number];

/** Cron de wrangler.json para la transcripción: cada minuto, a cualquier hora, hasta acabar. */
export const TRANSCRIBE_CRON = '* * * * *';

/** pendiente: aún sin transcripción; hecho, dudoso y error: cómo está la mejor que hay. */
export type TranscribeStatus = 'pendiente' | 'hecho' | 'dudoso' | 'error';

/** Formatos de imagen que leen los modelos (los PDF de algunas láminas de Dibujo no). */
export const IMAGE_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
const extension = (path: string) => path.split('#')[0].split('.').pop()!.toLowerCase();
export const isReadableImage = (path: string) => extension(path) in IMAGE_TYPES;

export type Candidate = { id: string; images: string[]; exam?: string; pdf?: string; label?: string };

/** Ejercicios de una asignatura sin enunciado en texto y con imagen que leen los modelos, en el orden de la Biblioteca. */
export function transcribeCandidates(data: Pick<PauSubjectData, 'exercises'>): Candidate[] {
  return data.exercises
    .filter(exercise => !exercise.statement?.text && exercise.images.length > 0 && exercise.images.every(isReadableImage))
    .map(exercise => ({ id: exercise.id, images: exercise.images }));
}

/** Cómo se llama un ejercicio dentro de su examen: número, bloque, página del PDF y temas (en un examen puede haber varios «Página 1»). */
export function exerciseLabel(exercise: Pick<PauExercise, 'number' | 'block' | 'topics' | 'page'>): string {
  const block = exercise.block && !exercise.number.startsWith(exercise.block) ? ` (bloque ${exercise.block})` : '';
  const page = exercise.page ? ` · página ${exercise.page} del PDF` : '';
  const topics = exercise.topics.length ? ` · tema: ${exercise.topics.join(', ')}` : '';
  return `${exercise.number}${block}${page}${topics}`;
}

/**
 * Todos los ejercicios de los exámenes que tienen PDF, en el orden de la Biblioteca, con su
 * examen, su PDF y su nombre (si dos de un examen se llamarían igual, el segundo lo dice).
 */
export function pdfCandidates(data: Pick<PauSubjectData, 'exercises' | 'exams'>): Candidate[] {
  const pdfs = new Map(data.exams.filter(exam => extension(exam.pdf) === 'pdf' && exam.pdf.startsWith('/')).map(exam => [exam.id, exam.pdf.split('#')[0]]));
  const seen = new Map<string, number>();
  return data.exercises
    .filter(exercise => pdfs.has(exercise.examId))
    .map(exercise => {
      const base = exerciseLabel(exercise);
      const key = `${exercise.examId}\n${base}`;
      const count = (seen.get(key) ?? 0) + 1;
      seen.set(key, count);
      return {
        id: exercise.id,
        images: exercise.images.filter(isReadableImage),
        exam: exercise.examId,
        pdf: pdfs.get(exercise.examId)!,
        label: count > 1 ? `${base} (el ${count}.º que se llama así en el examen)` : base,
      };
    });
}

const RULES = [
  'Copia el texto tal cual, palabra por palabra y en el mismo orden. No resuelvas nada, no expliques, no corrijas faltas ni erratas y no añadas nada tuyo.',
  'Respeta la numeración, los apartados a), b), c)… y las puntuaciones tal como aparecen (por ejemplo, «(1 punto)»).',
  'Fórmulas, ecuaciones, reacciones y símbolos matemáticos o químicos en LaTeX: $...$ dentro de una línea y $$...$$ en una línea aparte.',
  'Tablas en Markdown.',
  'Cada figura, gráfica, mapa, dibujo o foto: [FIGURA: descripción breve con todos los datos que se ven (números, etiquetas, ejes, cotas, unidades)].',
  'Lo que no se lea bien: [ILEGIBLE]. No lo adivines.',
  'Si hay instrucciones generales del examen (tiempo, cómo elegir las preguntas, materiales…), ponlas al principio en un párrafo que empiece por «INSTRUCCIONES:», separadas del ejercicio.',
  'Responde solo con la transcripción: sin presentación, sin comentarios y sin bloques de código.',
];

const DRAWING =
  'Son láminas de Dibujo Técnico: lo más importante es describirlas con precisión en [FIGURA: …]: qué elementos hay (puntos, rectas, planos, vistas, piezas, circunferencias…), dónde están, sus medidas, cotas, escalas y ángulos, y cualquier dato escrito en ellas.';

/** Instrucciones de transcripción (las mismas para todos los modelos; van en el mensaje, porque Gemma no admite instrucciones de sistema). */
export function transcribeInstructions(subject: string): string {
  const name = subjects[subject] ?? subject;
  return (
    `Pasas a texto ejercicios de exámenes de la PAU de Andalucía (${name}) para una biblioteca de estudio.\n\n` +
    `Reglas:\n${RULES.map(rule => `- ${rule}`).join('\n')}` +
    (subject === 'dibujo' ? `\n\n${DRAWING}` : '')
  );
}

/** Marca que separa los ejercicios cuando van varios en una petición: «@@@ E1 @@@». */
export const mark = (index: number) => `@@@ E${index + 1} @@@`;

const MARKS_RULE = (count: number) =>
  `Son ${count} ejercicios. Antes de cada uno escribe una línea solo con su marca, exactamente así: ${mark(0)}, ${mark(1)}… y debajo su transcripción. No escribas nada fuera de las marcas.`;

export type InlineFile = { mimeType: string; data: string };

/**
 * Lo que se manda para transcribir ejercicios desde sus imágenes: uno solo (sin marcas) o
 * varios, cada uno con su marca delante de sus imágenes.
 */
export function imageParts(subject: string, exercises: InlineFile[][]): GeminiPart[] {
  const inline = (file: InlineFile): GeminiPart => ({ inlineData: file });
  if (exercises.length === 1) {
    const [images] = exercises;
    const ask = images.length === 1 ? 'Transcribe este ejercicio.' : `Transcribe este ejercicio: son ${images.length} imágenes, en orden.`;
    return [{ text: `${transcribeInstructions(subject)}\n\n${ask}` }, ...images.map(inline)];
  }
  return [
    { text: `${transcribeInstructions(subject)}\n\n${MARKS_RULE(exercises.length)}` },
    ...exercises.flatMap((images, i) => [
      { text: `${mark(i)} (${images.length === 1 ? '1 imagen' : `${images.length} imágenes, en orden`}):` },
      ...images.map(inline),
    ]),
  ];
}

/** Lo que se manda para transcribir, desde el PDF del examen, los ejercicios que se nombran. */
export function pdfParts(subject: string, labels: string[], pdf: InlineFile): GeminiPart[] {
  const list = labels.map((label, i) => `${mark(i)}: ${label}`).join('\n');
  return [
    {
      text:
        `${transcribeInstructions(subject)}\n\n` +
        `Este PDF es un examen. Transcribe solo estos ejercicios, cada uno con su enunciado completo (si varios comparten un texto, cópialo en cada uno). ` +
        `Si alguno no está en el PDF, escribe debajo de su marca [NO ESTÁ].\n${list}\n\n${MARKS_RULE(labels.length)}`,
    },
    { inlineData: pdf },
  ];
}

const MARK_LINE = /^[ \t>*_#`]*@@@\s*E(\d+)\s*@@@[ \t*_`:]*$/gm;

/** Transcripción de cada ejercicio de una respuesta con marcas (null si falta o está vacía), en orden. */
export function parseBatch(text: string, count: number): (string | null)[] {
  const found: (string | null)[] = Array(count).fill(null);
  const marks = [...text.matchAll(MARK_LINE)];
  marks.forEach((match, i) => {
    const index = Number(match[1]) - 1;
    if (index < 0 || index >= count || found[index] !== null) return;
    const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
    const body = cleanTranscription(text.slice(match.index + match[0].length, end));
    found[index] = body || null;
  });
  return found;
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

/** El ejercicio sin el párrafo de instrucciones del examen. */
const withoutInstructions = (text: string) =>
  text
    .split(/\n\s*\n/)
    .filter(paragraph => !INSTRUCTIONS.test(paragraph.trim()))
    .join('\n\n')
    .trim();

/**
 * hecho, o dudoso con el motivo: si no está en el PDF, si tiene partes ilegibles, si se cortó,
 * si es muy corta (sin contar las instrucciones del examen) o si no parece un ejercicio.
 */
export function classifyTranscription(text: string, cut: boolean, minChars: number = GEMINI.minChars): TranscribeVerdict {
  const clean = cleanTranscription(text);
  if (REFUSAL.test(clean)) return { status: 'dudoso', note: 'no parece un ejercicio' };
  if (/\[\s*NO EST[ÁA]\s*\]/i.test(clean)) return { status: 'dudoso', note: 'no está en el PDF' };
  if (/\[\s*ILEGIBLE\s*\]/i.test(clean)) return { status: 'dudoso', note: 'tiene partes ilegibles' };
  if (cut) return { status: 'dudoso', note: 'se cortó: es más larga de lo que cabe' };
  const body = withoutInstructions(clean);
  if (!body) return { status: 'dudoso', note: 'solo trae instrucciones: no parece un ejercicio' };
  if (body.replace(/\s+/g, ' ').length < minChars) return { status: 'dudoso', note: 'muy corta' };
  if (!/\p{L}{3}/u.test(body)) return { status: 'dudoso', note: 'no parece un ejercicio' };
  return { status: 'hecho' };
}

/**
 * Solo letras y números, sin acentos, sin las descripciones de figuras (cada modelo las cuenta a su
 * manera, y una que se cortó a medias tampoco cuenta) ni los comandos de LaTeX.
 */
function comparable(text: string, instructions: boolean): string {
  const clean = cleanTranscription(text);
  return (instructions ? clean : withoutInstructions(clean))
    .replace(/\[\s*FIGURA\s*:[^\]]*(\]|$)/gi, ' ')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Coeficiente de Dice con pares de caracteres. */
function dice(x: string, y: string): number {
  if (!x && !y) return 1;
  if (x.length < 2 || y.length < 2) return x === y ? 1 : 0;
  const pairs = new Map<string, number>();
  for (let i = 0; i < x.length - 1; i++) {
    const pair = x.slice(i, i + 2);
    pairs.set(pair, (pairs.get(pair) ?? 0) + 1);
  }
  let shared = 0;
  for (let i = 0; i < y.length - 1; i++) {
    const pair = y.slice(i, i + 2);
    const left = pairs.get(pair) ?? 0;
    if (left > 0) {
      shared++;
      pairs.set(pair, left - 1);
    }
  }
  return (2 * shared) / (x.length - 1 + (y.length - 1));
}

/**
 * Cuánto se parecen dos transcripciones, de 0 a 1. Se comparan con y sin las instrucciones del
 * examen y vale la mejor: un modelo las pega al ejercicio y otro las separa o no las copia.
 */
export function similarity(a: string, b: string): number {
  return Math.max(dice(comparable(a, false), comparable(b, false)), dice(comparable(a, true), comparable(b, true)));
}

export type SecondVerdict = { status: 'hecho' | 'dudoso'; note: string | null; agreement: number | null };

const SHORT = 'muy corta';
const score = (a: string, b: string) => Math.round(similarity(a, b) * 1000) / 1000;

/**
 * Tras la segunda transcripción: dudoso si solo hay una, si no se parecen lo bastante o si
 * alguna es dudosa; si no, hecho. «Muy corta» no cuenta si las dos coinciden: en Arte hay
 * preguntas de una línea («2. Francisco de Goya.»).
 */
export function compareTranscriptions(
  first: { text: string | null; status: string; note: string | null },
  second: string,
  agreement: number = GEMINI.agreement,
): SecondVerdict {
  const verdict = classifyTranscription(second, false);
  if (!first.text) return { status: 'dudoso', note: verdict.note ?? 'solo hay una transcripción', agreement: null };
  const value = score(first.text, second);
  if (value < agreement) return { status: 'dudoso', note: `las dos transcripciones no coinciden (${Math.round(value * 100)} %)`, agreement: value };
  if (first.status === 'dudoso' && first.note !== SHORT) return { status: 'dudoso', note: first.note, agreement: value };
  if (verdict.status === 'dudoso' && verdict.note !== SHORT) return { status: 'dudoso', note: `en la segunda: ${verdict.note}`, agreement: value };
  return { status: 'hecho', note: null, agreement: value };
}

/**
 * Una transcripción de la revisión frente a las que ya había (`others`). La de Gemma o
 * Flash-Lite vale si está bien y coincide con alguna (si no, sigue dudosa); la del último modelo
 * (`trusted`, 3.8 Flash) vale si está bien. Una «muy corta» vale si coincide con otra.
 */
export function judgeReview(
  text: string,
  cut: boolean,
  others: string[],
  options: { agreement: number; minChars: number; trusted?: boolean },
): SecondVerdict {
  const verdict = classifyTranscription(text, cut, options.minChars);
  const best = others.length ? Math.max(...others.map(other => score(text, other))) : null;
  const agrees = best !== null && best >= options.agreement;
  if (verdict.status === 'hecho') {
    if (options.trusted || agrees) return { status: 'hecho', note: null, agreement: best };
    return { status: 'dudoso', note: best === null ? 'solo hay una transcripción' : `no coincide con las anteriores (${Math.round(best * 100)} %)`, agreement: best };
  }
  if (verdict.note === SHORT && agrees) return { status: 'hecho', note: null, agreement: best };
  return { status: 'dudoso', note: verdict.note ?? null, agreement: best };
}

// ---------- Tipos de ejercicio ----------

/** Caracteres como mucho de cada enunciado al clasificar (para el tipo basta con el principio). */
const TYPE_TEXT_CHARS = 2500;

/**
 * Lo que se manda para clasificar ejercicios ya transcritos por tipo (solo texto, varios por
 * petición): cada uno con su lista numerada de tipos posibles (src/lib/pau-types.ts).
 */
export function typeParts(subject: string, items: { options: { topic: string; type: string }[]; text: string }[]): GeminiPart[] {
  const name = subjects[subject] ?? subject;
  const intro =
    `Clasificas ejercicios de exámenes de la PAU de Andalucía (${name}) por tipo. Cada ejercicio trae su enunciado y una lista numerada de tipos posibles.\n` +
    `Responde con los números de los tipos que le corresponden: uno, o varios separados por comas si tiene apartados de tipos distintos (como mucho 3). ` +
    `Si no encaja ninguno, responde 0. Fíjate en lo que se pide, no en palabras sueltas.\n` +
    `Son ${items.length} ejercicios. Para cada uno escribe una línea con su marca, exactamente así: ${mark(0)}, y debajo solo los números. No escribas nada más.`;
  const body = items.map((item, i) => {
    const options = item.options.map((option, n) => `${n + 1}. ${option.topic} → ${option.type}`).join('\n');
    const text = item.text.length > TYPE_TEXT_CHARS ? item.text.slice(0, TYPE_TEXT_CHARS) + ' […]' : item.text;
    return `${mark(i)}\nTipos posibles:\n${options}\nEnunciado:\n${text}`;
  });
  return [{ text: `${intro}\n\n${body.join('\n\n')}` }];
}

/** Las respuestas de una clasificación, en orden (aunque la marca y los números vayan en la misma línea). */
export function parseTypeBatch(text: string, count: number): (string | null)[] {
  const found: (string | null)[] = Array(count).fill(null);
  const marks = [...text.matchAll(/@@@\s*E(\d+)\s*@@@/g)];
  marks.forEach((match, i) => {
    const index = Number(match[1]) - 1;
    if (index < 0 || index >= count || found[index] !== null) return;
    const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
    found[index] = text.slice(match.index + match[0].length, end).trim() || null;
  });
  return found;
}
