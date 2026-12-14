/**
 * Zonas horarias con Intl (sin dependencias). La app trabaja en hora de Madrid; los
 * calendarios importados pueden venir en UTC o en otra zona.
 */

export const MADRID = 'Europe/Madrid';

export type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(zone: string): Intl.DateTimeFormat {
  let format = formatters.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(zone, format);
  }
  return format;
}

/** true si Intl conoce la zona (p. ej. "Europe/Madrid"; no "Romance Standard Time"). */
export function isTimeZone(zone: string): boolean {
  try {
    formatter(zone);
    return true;
  } catch {
    return false;
  }
}

/** Fecha y hora de un instante (ms UTC) en una zona. */
export function zonedParts(ms: number, zone: string): ZonedParts {
  const parts: Record<string, number> = {};
  for (const part of formatter(zone).formatToParts(new Date(ms))) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return { year: parts.year, month: parts.month, day: parts.day, hour: parts.hour % 24, minute: parts.minute, second: parts.second };
}

/** Diferencia (ms) entre la hora de la zona y UTC en ese instante. */
function offsetAt(ms: number, zone: string): number {
  const p = zonedParts(ms, zone);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

/** Instante (ms UTC) de una fecha y hora de reloj en una zona. */
export function zonedToUtc(year: number, month: number, day: number, hour: number, minute: number, second: number, zone: string): number {
  const wall = Date.UTC(year, month - 1, day, hour, minute, second);
  let utc = wall - offsetAt(wall, zone);
  // Cerca del cambio de hora, la primera estimación puede usar el desfase de la otra hora.
  const again = offsetAt(utc, zone);
  if (wall - again !== utc) utc = wall - again;
  return utc;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Día 'AAAA-MM-DD' y hora 'HH:MM' de un instante en Madrid. */
export function madridDayTime(ms: number): { day: string; time: string } {
  const p = zonedParts(ms, MADRID);
  return { day: `${p.year}-${pad(p.month)}-${pad(p.day)}`, time: `${pad(p.hour)}:${pad(p.minute)}` };
}
