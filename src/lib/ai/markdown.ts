/**
 * Markdown sencillo para las respuestas de la IA: párrafos, títulos, listas (anidadas),
 * negrita, cursiva, código, citas, tablas y fórmulas ($…$, $$…$$, \(…\), \[…\]).
 *
 * Devuelve un árbol, no HTML: React lo pinta y nunca se mete HTML de la respuesta.
 * Funciona con texto a medias (mientras llega en streaming): lo que no está cerrado se
 * queda como texto. Puro y sin dependencias.
 */

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'br' }
  | { type: 'strong'; children: Inline[] }
  | { type: 'em'; children: Inline[] }
  | { type: 'code'; text: string }
  | { type: 'math'; tex: string; display: boolean };

export type Block =
  | { type: 'paragraph'; children: Inline[] }
  | { type: 'heading'; level: number; children: Inline[] }
  | { type: 'list'; ordered: boolean; start?: number; items: Block[][] }
  /** open: la fórmula aún no se ha cerrado (llegando en streaming). */
  | { type: 'math'; tex: string; open?: true }
  | { type: 'code'; text: string }
  | { type: 'quote'; children: Block[] }
  | { type: 'table'; head: Inline[][]; rows: Inline[][][] }
  | { type: 'hr' };

const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/;

/** Dónde se cierra un $ de fórmula en línea, o -1. Como en Pandoc: «$x$» sí, «5 $ y 3 $» no. */
function closeDollar(src: string, open: number): number {
  const first = src[open + 1];
  if (!first || SPACE.test(first) || first === '$') return -1;
  for (let j = open + 1; j < src.length; j++) {
    if (src[j] === '\\') j++;
    else if (src[j] === '$') return SPACE.test(src[j - 1]) || /\d/.test(src[j + 1] ?? '') ? -1 : j;
  }
  return -1;
}

/** Dónde se cierra una cursiva con `mark`, o -1. */
function closeEmphasis(src: string, open: number, mark: string): number {
  for (let j = open + 2; j < src.length; j++) {
    if (src[j] === '\\') j++;
    else if (src[j] === mark && src[j + 1] !== mark && !SPACE.test(src[j - 1]) && (mark === '*' || !WORD.test(src[j + 1] ?? ''))) return j;
  }
  return -1;
}

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let buffer = '';
  const flush = () => {
    if (buffer) out.push({ type: 'text', text: buffer });
    buffer = '';
  };
  const push = (node: Inline, next: number) => {
    flush();
    out.push(node);
    return next;
  };
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const next = src[i + 1] ?? '';
    if (c === '\\' && (next === '(' || next === '[')) {
      const close = next === '(' ? '\\)' : '\\]';
      const end = src.indexOf(close, i + 2);
      if (end > i + 2) {
        i = push({ type: 'math', tex: src.slice(i + 2, end).trim(), display: next === '[' }, end + 2);
        continue;
      }
    }
    if (c === '\\' && '\\$*_`'.includes(next) && next) {
      buffer += next;
      i += 2;
      continue;
    }
    if (c === '\n') {
      i = push({ type: 'br' }, i + 1);
      continue;
    }
    if (c === '`') {
      const end = src.indexOf('`', i + 1);
      if (end > i + 1) {
        i = push({ type: 'code', text: src.slice(i + 1, end) }, end + 1);
        continue;
      }
    }
    if (c === '$' && next === '$') {
      const end = src.indexOf('$$', i + 2);
      if (end > i + 2) {
        i = push({ type: 'math', tex: src.slice(i + 2, end).trim(), display: true }, end + 2);
        continue;
      }
    } else if (c === '$') {
      const end = closeDollar(src, i);
      if (end > 0) {
        i = push({ type: 'math', tex: src.slice(i + 1, end), display: false }, end + 1);
        continue;
      }
    }
    if (c === '*' && next === '*' && src[i + 2] && !SPACE.test(src[i + 2])) {
      const end = src.indexOf('**', i + 3);
      if (end > 0 && !SPACE.test(src[end - 1])) {
        i = push({ type: 'strong', children: parseInline(src.slice(i + 2, end)) }, end + 2);
        continue;
      }
    }
    const opensEmphasis = (c === '*' && next !== '*') || (c === '_' && !WORD.test(src[i - 1] ?? ''));
    if (opensEmphasis && next && !SPACE.test(next)) {
      const end = closeEmphasis(src, i, c);
      if (end > 0) {
        i = push({ type: 'em', children: parseInline(src.slice(i + 1, end)) }, end + 1);
        continue;
      }
    }
    buffer += c;
    i++;
  }
  flush();
  return out;
}

const LIST_ITEM = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/;
const FENCE = /^\s*```/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const DISPLAY: [string, string][] = [
  ['$$', '$$'],
  ['\\[', '\\]'],
];

const indentOf = (line: string) => line.length - line.trimStart().length;

/** La línea es una fórmula aparte: «$$…$$» sola, o el principio de una que sigue en otras líneas. */
function displayMath(line: string): { open: string; close: string } | null {
  const text = line.trim();
  for (const [open, close] of DISPLAY) {
    if (!text.startsWith(open)) continue;
    const end = text.indexOf(close, open.length);
    if (end < 0 || !text.slice(end + close.length).trim()) return { open, close };
  }
  return null;
}

function isTable(lines: string[], i: number) {
  return lines[i].trim().startsWith('|') && i + 1 < lines.length && TABLE_SEPARATOR.test(lines[i + 1]);
}

function startsBlock(lines: string[], i: number) {
  const line = lines[i];
  const text = line.trim();
  return FENCE.test(line) || HEADING.test(text) || RULE.test(text) || LIST_ITEM.test(line) || text.startsWith('>') || !!displayMath(line) || isTable(lines, i);
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map(cell => parseInline(cell.trim()));

function parseList(lines: string[], start: number): [Block, number] {
  const first = LIST_ITEM.exec(lines[start])!;
  const indent = first[1].length;
  const ordered = /\d/.test(first[2]);
  const items: string[][] = [];
  let current: string[] = [];
  let offset = 0;
  let i = start;
  while (i < lines.length) {
    const line = lines[i];
    const item = LIST_ITEM.exec(line);
    if (!line.trim()) {
      // Un hueco no corta la lista si después sigue otro punto o texto con sangría.
      let j = i + 1;
      while (j < lines.length && !lines[j].trim()) j++;
      const after = j < lines.length ? LIST_ITEM.exec(lines[j]) : null;
      const continues = j < lines.length && ((after && after[1].length === indent && /\d/.test(after[2]) === ordered) || indentOf(lines[j]) > indent);
      if (!continues) break;
      current.push('');
      i++;
    } else if (item && item[1].length <= indent) {
      if (item[1].length < indent || /\d/.test(item[2]) !== ordered) break;
      current = [item[3]];
      items.push(current);
      offset = line.length - item[3].length;
      i++;
    } else if (indentOf(line) > indent) {
      current.push(line.slice(Math.min(indentOf(line), offset)));
      i++;
    } else break;
  }
  const list: Block = { type: 'list', ordered, items: items.map(lines => parseBlocks(lines)) };
  if (ordered) list.start = Number.parseInt(first[2], 10);
  return [list, i];
}

function parseBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const text = line.trim();
    if (!text) {
      i++;
      continue;
    }
    if (FENCE.test(line)) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !FENCE.test(lines[i])) body.push(lines[i++]);
      blocks.push({ type: 'code', text: body.join('\n') });
      i++;
      continue;
    }
    const math = displayMath(line);
    if (math) {
      let rest = text.slice(math.open.length);
      const tex: string[] = [];
      let closed = false;
      for (;;) {
        const end = rest.indexOf(math.close);
        if (end >= 0) {
          tex.push(rest.slice(0, end));
          closed = true;
          break;
        }
        tex.push(rest);
        if (++i >= lines.length) break;
        rest = lines[i];
      }
      const block: Block = { type: 'math', tex: tex.join('\n').trim() };
      if (!closed) block.open = true;
      blocks.push(block);
      i++;
      continue;
    }
    const heading = HEADING.exec(text);
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, children: parseInline(heading[2]) });
      i++;
      continue;
    }
    if (RULE.test(text)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const [list, next] = parseList(lines, i);
      blocks.push(list);
      i = next;
      continue;
    }
    if (text.startsWith('>')) {
      const quoted: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) quoted.push(lines[i++].trim().replace(/^>\s?/, ''));
      blocks.push({ type: 'quote', children: parseBlocks(quoted) });
      continue;
    }
    if (isTable(lines, i)) {
      const head = cells(line);
      const rows: Inline[][][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
      blocks.push({ type: 'table', head, rows });
      continue;
    }
    const paragraph = [text];
    i++;
    while (i < lines.length && lines[i].trim() && !startsBlock(lines, i)) paragraph.push(lines[i++].trim());
    blocks.push({ type: 'paragraph', children: parseInline(paragraph.join('\n')) });
  }
  return blocks;
}

export function parseMarkdown(src: string): Block[] {
  return parseBlocks(src.replace(/\r\n?/g, '\n').split('\n'));
}
