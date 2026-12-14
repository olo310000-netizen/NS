/**
 * Fechas de la PAU de Andalucía, por curso (las publica el BOJA). Para un curso nuevo,
 * añade una entrada; la Agenda cuenta hacia la primera convocatoria que aún no ha terminado.
 */
export interface PauCourse {
  course: string;
  /** Días de examen de la convocatoria ordinaria (AAAA-MM-DD). */
  ordinary: string[];
  /** Días de examen de la convocatoria extraordinaria. */
  extraordinary: string[];
}

export const PAU_DATES: readonly PauCourse[] = [
  { course: '2026-2027', ordinary: ['2027-06-01', '2027-06-02', '2027-06-03'], extraordinary: ['2027-06-29', '2027-06-30', '2027-07-01'] },
];

export interface PauCountdown {
  phase: 'ordinaria' | 'extraordinaria';
  /** Días que faltan para el primer examen; 0 mientras dura la convocatoria. */
  days: number;
}

const dayNumber = (date: string) => Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86400000;

/**
 * Lo que falta para la PAU en el día `today` (AAAA-MM-DD, en hora de Madrid).
 * Antes de la ordinaria cuenta hacia ella; pasada, hacia la extraordinaria; después, null (se oculta).
 */
export function pauCountdown(today: string, dates: readonly PauCourse[] = PAU_DATES): PauCountdown | null {
  const now = dayNumber(today);
  for (const course of dates) {
    for (const [phase, days] of [['ordinaria', course.ordinary], ['extraordinaria', course.extraordinary]] as const) {
      const first = dayNumber(days[0]);
      const last = dayNumber(days[days.length - 1]);
      if (now <= last) return { phase, days: Math.max(0, first - now) };
    }
  }
  return null;
}

export function countdownText({ phase, days }: PauCountdown): string {
  const name = phase === 'extraordinaria' ? 'PAU extraordinaria' : 'PAU';
  if (days === 0) return `${name} en curso`;
  if (days === 1) return `Mañana empieza la ${name}`;
  return `${days} días para la ${name}`;
}
