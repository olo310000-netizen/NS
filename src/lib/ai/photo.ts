/**
 * Fotos del chat del Profesor IA. La foto solo va a la IA con el mensaje: no se guarda. En el
 * historial queda una nota con una descripción breve que hace la IA, por ejemplo:
 * «[Foto: Ejercicio de derivadas de una función racional]». Funciones puras (navegador y Worker).
 */

const NOTE = /^\[Foto(?:: ([^\n\]]*))?\](?:\n\n|$)/;
const JPEG_PREFIX = 'data:image/jpeg;base64,';

/** Tamaño para reducir la foto: el lado largo no pasa de `max` y no se deforma. */
export function fitSize(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Una foto JPEG en data URL (como la manda el navegador tras reducirla), y que lo sea de verdad. */
export function isJpegDataUrl(url: string): boolean {
  if (!url.startsWith(JPEG_PREFIX)) return false;
  const data = url.slice(JPEG_PREFIX.length);
  if (!data.length || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return false;
  // Los JPEG empiezan por FF D8 FF.
  const head = atob(data.slice(0, 4));
  return head.charCodeAt(0) === 0xff && head.charCodeAt(1) === 0xd8 && head.charCodeAt(2) === 0xff;
}

/** La descripción que hace la IA, en una línea corta y sin formato. null si no hay. */
export function cleanDescription(text: string): string | null {
  const line = text.replace(/[*_`#[\]]/g, '').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
  if (!line) return null;
  if (line.length <= 160) return line;
  return line.slice(0, 160).replace(/\s+\S*$/, '') + '…';
}

/** El mensaje del alumno tal como se guarda: la nota de la foto y su texto. */
export function withPhoto(message: string, description: string | null): string {
  const note = description ? `[Foto: ${description}]` : '[Foto]';
  return message.trim() ? `${note}\n\n${message.trim()}` : note;
}

/** Separa la nota de la foto del texto. photo: la descripción ('' si no hay) o null si el mensaje no tenía foto. */
export function splitPhoto(content: string): { photo: string | null; text: string } {
  const match = NOTE.exec(content);
  if (!match) return { photo: null, text: content };
  return { photo: match[1] ?? '', text: content.slice(match[0].length) };
}
