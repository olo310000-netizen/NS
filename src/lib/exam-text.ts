/**
 * El enunciado transcrito de un ejercicio, en piezas para pintarlo como un examen de la PAU:
 * cabecera («Ejercicio 3» y sus puntos), notas de bloque, cuerpo, apartados (a), b1)…) con su
 * puntuación aparte y figuras en su sitio. Las instrucciones generales del examen van aparte.
 *
 * El texto de cada pieza sigue siendo markdown con fórmulas ($…$) y tablas: lo pinta Markdown
 * (src/app/ai-markdown.tsx). Puro y sin dependencias.
 */

export type ExamPiece =
  | { type: 'heading'; label: string; points: string | null }
  | { type: 'note'; text: string }
  | { type: 'body'; text: string }
  | { type: 'part'; label: string; text: string; points: string | null }
  | { type: 'figure'; text: string };

export type ExamText = {
  /** El párrafo «INSTRUCCIONES: …» del examen (sin esa palabra), o null. */
  instructions: string | null;
  pieces: ExamPiece[];
  /** Cuántas figuras tiene ([FIGURA: …]). */
  figures: number;
};

/** Asignaturas en las que la imagen original se enseña siempre (obras de arte y láminas). */
export const ALWAYS_IMAGE: readonly string[] = ['arte', 'dibujo'];
/** Si con el texto hay que enseñar también la imagen: tiene figuras, gráficas o dibujos, o es de Arte o Dibujo. */
export const needsImage = (subject: string, text: string) => ALWAYS_IMAGE.includes(subject) || /\[\s*FIGURA/i.test(text);

const INSTRUCTIONS = /^\W*INSTRUCCIONES\W*:\s*/i;
const HEADING_WORD = /^(EJERCICIO|PREGUNTA|CUESTI[ÓO]N|PROBLEMA|ACTIVIDAD|TAREA)\s+(\d{1,2}[A-Za-z]?|[A-Z])\b[.:]?(?:\s*[-–])?\s*(.*)$/i;
/** «2.», «2A.», «B5.», «A.1.» */
const HEADING_NUMBER = /^(\d{1,2}[A-Z]?|[A-Z]\.?\d{1,2})[.)](?:\s*[-–])?(?:\s+(.*))?$/;
const NOTE = /^(BLOQUE|OPCI[ÓO]N)\b/i;
const PART = /^([a-z](?:\.?\d{1,2})?)\)\s+(.*)$/;
const FIGURE = /\[\s*FIGURA\s*:\s*([^\]]*)(?:\]|$)/gi;
const POINTS = /[([]\s*(\d+(?:[.,]\d+)?)\s*puntos?\s*[)\]]/gi;
/** Solo el número entre corchetes al final, como en Biología: «… nucleótido [0,5].» */
const POINTS_END = /\s*\[\s*(\d(?:[.,]\d{1,2})?)\s*\]\s*([.?])?\s*$/;
/** Apartados seguidos en la misma línea: «… [0,5]. b) Cite…» se parte antes de «b)». */
const INLINE_PART = /(?<=[.?:\]]\s)(?=[a-z]\)\s)/;

/** «1» → «1 punto»; «0.75» → «0,75 puntos». */
export function examPoints(value: string): string {
  const text = value.replace('.', ',');
  return `${text} ${Number(value.replace(',', '.')) === 1 ? 'punto' : 'puntos'}`;
}

/** Decimales de las puntuaciones con coma, como en los exámenes: «(0.5 puntos)» → «(0,5 puntos)». */
const commaPoints = (text: string) => text.replace(/(\d+)\.(\d+)(\s*puntos?)/gi, '$1,$2$3');

/** La puntuación de un trozo, si tiene una sola; el texto sin ella. */
function takePoints(text: string): { text: string; points: string | null } {
  const found = [...text.matchAll(POINTS)];
  const end = found.length ? null : POINTS_END.exec(text);
  // Fuera de una fórmula (con un número de $ par antes).
  if (end && (text.slice(0, end.index).match(/\$/g)?.length ?? 0) % 2 === 0) {
    return { text: commaPoints(text.slice(0, end.index) + (end[2] ?? '')).trim(), points: examPoints(end[1]) };
  }
  if (found.length !== 1) return { text: commaPoints(text), points: null };
  const [match] = found;
  const rest = (text.slice(0, match.index) + ' ' + text.slice(match.index! + match[0].length))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([.,;:])/g, '$1')
    .trim();
  return { text: commaPoints(rest), points: examPoints(match[1]) };
}

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/** Sin espacios alrededor ni un bloque de código que lo envuelva. */
function clean(text: string): string {
  const trimmed = text.replace(/\r\n?/g, '\n').trim();
  const fenced = /^```[\w-]*\n([\s\S]*?)\n?```$/.exec(trimmed);
  return (fenced ? fenced[1] : trimmed).trim();
}

export function parseExamText(source: string): ExamText {
  const paragraphs = clean(source).split(/\n\s*\n/);
  const instructions = paragraphs.filter(paragraph => INSTRUCTIONS.test(paragraph.trim()));
  const body = paragraphs.filter(paragraph => !INSTRUCTIONS.test(paragraph.trim())).join('\n\n');

  const pieces: ExamPiece[] = [];
  let current: { type: 'body' | 'part'; label: string; lines: string[] } | null = null;
  const flush = () => {
    if (!current) return;
    const text = current.lines.join('\n').replace(/^\s*\n|\n\s*$/g, '').trim();
    if (text) {
      if (current.type === 'part') pieces.push({ type: 'part', label: current.label, ...takePoints(text) });
      else pieces.push({ type: 'body', text: commaPoints(text) });
    }
    current = null;
  };
  const add = (text: string) => {
    if (!text.trim()) return;
    current ??= { type: 'body', label: '', lines: [] };
    current.lines.push(text);
  };
  // La cabecera solo puede ir antes de cualquier texto (después, «1. …» es una lista).
  const opening = () => pieces.every(piece => piece.type === 'note') && !current;

  for (const raw of body.split('\n').flatMap(line => line.split(INLINE_PART))) {
    const line = raw.trim();
    if (!line) {
      current?.lines.push('');
      continue;
    }
    if (opening()) {
      // Sin la negrita que a veces lleva la cabecera («**Ejercicio 1.- [2,5 puntos]**»).
      const plain = line.replace(/^\*\*(.+?)\*\*/, '$1');
      const word = HEADING_WORD.exec(plain);
      const number = word ? null : HEADING_NUMBER.exec(plain);
      if (word || number) {
        const label = word ? `${capitalize(word[1])} ${word[2]}` : number![1];
        const rest = (word ? word[3] : number![2]) ?? '';
        const part = PART.exec(rest);
        const { text, points } = takePoints(part ? '' : rest);
        pieces.push({ type: 'heading', label, points });
        if (part) current = { type: 'part', label: `${part[1]})`, lines: [part[2]] };
        else add(text);
        continue;
      }
      if (NOTE.test(line)) {
        pieces.push({ type: 'note', text: commaPoints(line) });
        continue;
      }
    }
    const part = PART.exec(line);
    if (part) {
      flush();
      current = { type: 'part', label: `${part[1]})`, lines: [] };
    }
    const text = part ? part[2] : raw.trimEnd();
    // Las figuras van aparte, en su sitio (aunque estén en medio de una línea).
    let last = 0;
    for (const figure of text.matchAll(FIGURE)) {
      const before = text.slice(last, figure.index).trim();
      if (before) add(before);
      const kind = current?.type;
      const label = current?.label ?? '';
      flush();
      pieces.push({ type: 'figure', text: figure[1].trim() });
      // Lo que sigue a la figura dentro de un apartado sigue siendo del apartado.
      if (kind === 'part') current = { type: 'part', label, lines: [] };
      last = figure.index! + figure[0].length;
    }
    const after = last ? text.slice(last).trim() : text;
    if (after) add(after);
  }
  flush();
  return {
    instructions: instructions.length ? instructions.map(paragraph => paragraph.trim().replace(INSTRUCTIONS, '')).join('\n\n') : null,
    pieces,
    figures: pieces.filter(piece => piece.type === 'figure').length,
  };
}
