// Cómo se escriben las notas en pantalla. Sin dependencias: lo usan la interfaz
// de Notas y los avisos (que se prueban sin compilar).
import type { Term } from './grades-math.ts';

export const TERM_NAMES: Record<Term, string> = { 1: '1.er trimestre', 2: '2.º trimestre', 3: '3.er trimestre' };

/** Nota con 2 decimales y formato es-ES: 7,50. Sin nota: —. */
export function formatGrade(value: number | null): string {
  if (value === null) return '—';
  return value.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Número sin ceros de relleno: 70, 33,5. */
export function formatNumber(value: number): string {
  return value.toLocaleString('es-ES', { maximumFractionDigits: 2 });
}

/**
 * Nota necesaria redondeada hacia arriba a 2 decimales, para que la nota que
 * se enseña llegue de verdad al objetivo: 6,2857… → 6,29.
 */
export function formatNeeded(mark: number): string {
  return formatGrade(Math.min(10, Math.ceil(mark * 100 - 1e-7) / 100));
}
