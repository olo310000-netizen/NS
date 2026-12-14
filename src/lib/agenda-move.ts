/**
 * Mover bloques de la Agenda a otro día (arrastrando). Puro: las fechas son días
 * 'AAAA-MM-DD' y se calculan en UTC para que el cambio de hora no mueva nada.
 */

const DAY = 86_400_000;
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

function utc(day: string): number {
  const [year, month, date] = day.split('-').map(Number);
  return Date.UTC(year, month - 1, date);
}

/** El día n días después (o antes, si n es negativo). */
export function shiftDay(day: string, n: number): string {
  return new Date(utc(day) + n * DAY).toISOString().slice(0, 10);
}

/** Días de from a to (negativo si to es antes). */
export function dayDiff(from: string, to: string): number {
  return Math.round((utc(to) - utc(from)) / DAY);
}

/**
 * Fechas nuevas de un bloque que se arrastra desde el día from hasta el día to.
 * Un bloque de varios días se mueve entero y conserva su duración. null si no cambia.
 */
export function movedDates(entry: { date: string; endDate?: string }, from: string, to: string): { date: string; endDate: string } | null {
  const n = dayDiff(from, to);
  if (!n) return null;
  return { date: shiftDay(entry.date, n), endDate: entry.endDate ? shiftDay(entry.endDate, n) : '' };
}

/** "Movido al jueves 17". */
export function movedText(day: string): string {
  const date = new Date(utc(day));
  return `Movido al ${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()}`;
}

/** Los eventos importados de Google Calendar no se mueven ni se editan en la app. */
export function canMove(entry: { source?: string }): boolean {
  return entry.source !== 'google';
}
