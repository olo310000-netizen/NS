/**
 * Colores de asignatura en modo oscuro: de cada color pastel (src/lib/subjects.ts o el de una
 * asignatura propia) sale una versión oscura del mismo tono, con algo más de color para que se
 * distinga sobre el fondo oscuro y el texto claro se lea bien. Puro, sin dependencias.
 */

type Lab = { L: number; a: number; b: number };

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function hexToOklab(hex: string): Lab | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => toLinear(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const mm = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * mm - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * mm + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * mm - 0.808675766 * s,
  };
}

function oklabToHex({ L, a, b }: Lab): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return '#' + rgb.map(c => Math.round(Math.min(1, Math.max(0, toGamma(c))) * 255).toString(16).padStart(2, '0')).join('');
}

/** Luminosidad y croma de la versión oscura. */
export const DARK_TONE = { lightness: 0.34, chromaFactor: 2.2, maxChroma: 0.062 };

/** Versión oscura de un color pastel (mismo tono). Si no es un #rrggbb, lo devuelve tal cual. */
export function darkTone(hex: string): string {
  const lab = hexToOklab(hex);
  if (!lab) return hex;
  const chroma = Math.hypot(lab.a, lab.b);
  const target = Math.min(chroma * DARK_TONE.chromaFactor, DARK_TONE.maxChroma);
  const scale = chroma ? target / chroma : 0;
  return oklabToHex({ L: DARK_TONE.lightness, a: lab.a * scale, b: lab.b * scale });
}

/** Luminancia relativa (WCAG) de un #rrggbb, para comprobar el contraste del texto. */
export function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => toLinear(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Tono de un color (0–360), para los tests: la versión oscura no cambia de color. */
export function hue(hex: string): number {
  const lab = hexToOklab(hex);
  return lab ? ((Math.atan2(lab.b, lab.a) * 180) / Math.PI + 360) % 360 : 0;
}
