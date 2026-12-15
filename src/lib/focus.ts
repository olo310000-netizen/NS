/**
 * Modo concentración (pomodoro), parte pura: la usan el navegador (temporizador) y el servidor.
 * - El temporizador guarda la hora de inicio y las pausas, no un contador: así sigue bien
 *   aunque se cambie de apartado, se recargue o se cierre la app un rato.
 * - Un bloque de estudio terminado es una sesión completada (se guarda en D1, focus-store.ts);
 *   el descanso no se guarda.
 */
import * as z from './zod-es.ts';
import { agendaSubjectIds } from './subjects.ts';
import { shiftDay } from './agenda-move.ts';

export const FOCUS_DEFAULTS = { study: 25, rest: 5 };
/** Opciones de Ajustes → Concentración (el servidor acepta cualquier número dentro de los límites). */
export const FOCUS_STUDY_OPTIONS = [15, 20, 25, 30, 40, 45, 50, 60, 90];
export const FOCUS_REST_OPTIONS = [3, 5, 10, 15, 20];

export const focusSettingsSchema = z.strictObject({
  study: z.number().int().min(5).max(120),
  rest: z.number().int().min(1).max(30),
});
export type FocusSettings = z.infer<typeof focusSettingsSchema>;

/** Lo guardado en settings (clave focus), campo a campo: lo que falte o no valga, por defecto. */
export function parseFocusSettings(raw: string | null | undefined): FocusSettings {
  let value: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(raw ?? '');
    if (parsed && typeof parsed === 'object') value = parsed;
  } catch {
    // Sin ajustes guardados.
  }
  const study = focusSettingsSchema.shape.study.safeParse(value.study);
  const rest = focusSettingsSchema.shape.rest.safeParse(value.rest);
  return { study: study.success ? study.data : FOCUS_DEFAULTS.study, rest: rest.success ? rest.data : FOCUS_DEFAULTS.rest };
}

// ---------- Temporizador (navegador) ----------

export type FocusPhase = 'study' | 'rest' | 'done';

const timerSchema = z.object({
  /** Id de la sesión de estudio (el servidor no la guarda dos veces). */
  id: z.uuid(),
  subject: z.string().max(60),
  /** Tarea de la Agenda desde la que se ha abierto (vacío si no). */
  title: z.string().max(180),
  phase: z.enum(['study', 'rest', 'done']),
  /** Inicio de la fase (ms). */
  startedAt: z.number(),
  /** Si está en pausa, desde cuándo (ms). */
  pausedAt: z.number().nullable(),
  /** Pausas ya terminadas de esta fase (ms). */
  paused: z.number().min(0),
  study: z.number().int().min(1).max(120),
  rest: z.number().int().min(1).max(30),
});
export type FocusTimer = z.infer<typeof timerSchema>;

/** Sesión de estudio completada, tal como se manda al servidor. */
export type FocusCompleted = { id: string; subject: string; minutes: number; startedAt: string; endedAt: string };

const MINUTE = 60_000;

export function startFocus(input: { id: string; subject: string; title?: string }, settings: FocusSettings, now: number): FocusTimer {
  return {
    id: input.id,
    subject: input.subject,
    title: input.title ?? '',
    phase: 'study',
    startedAt: now,
    pausedAt: null,
    paused: 0,
    study: settings.study,
    rest: settings.rest,
  };
}

const phaseLength = (t: FocusTimer) => (t.phase === 'study' ? t.study : t.phase === 'rest' ? t.rest : 0) * MINUTE;
const elapsed = (t: FocusTimer, now: number) => (t.pausedAt ?? now) - t.startedAt - t.paused;

/** Lo que queda de la fase (ms); en «done», 0. */
export function focusRemaining(t: FocusTimer, now: number): number {
  return Math.max(0, phaseLength(t) - elapsed(t, now));
}

export function pauseFocus(t: FocusTimer, now: number): FocusTimer {
  return t.pausedAt !== null || t.phase === 'done' ? t : { ...t, pausedAt: now };
}

export function resumeFocus(t: FocusTimer, now: number): FocusTimer {
  return t.pausedAt === null ? t : { ...t, paused: t.paused + (now - t.pausedAt), pausedAt: null };
}

/**
 * Pasa a la fase siguiente si la actual ha terminado (las dos de una vez si se vuelve mucho
 * después). ended dice qué fases acaban de terminar (para el aviso) y completed, la sesión de
 * estudio que hay que guardar.
 */
export function advanceFocus(t: FocusTimer, now: number): { timer: FocusTimer; completed: FocusCompleted | null; ended: ('study' | 'rest')[] } {
  let timer = t;
  let completed: FocusCompleted | null = null;
  const ended: ('study' | 'rest')[] = [];
  while (timer.phase !== 'done' && timer.pausedAt === null && elapsed(timer, now) >= phaseLength(timer)) {
    const end = timer.startedAt + timer.paused + phaseLength(timer);
    if (timer.phase === 'study') {
      completed = {
        id: timer.id,
        subject: timer.subject,
        minutes: timer.study,
        startedAt: new Date(timer.startedAt).toISOString(),
        endedAt: new Date(end).toISOString(),
      };
      ended.push('study');
      timer = { ...timer, phase: 'rest', startedAt: end, paused: 0 };
    } else {
      ended.push('rest');
      timer = { ...timer, phase: 'done', startedAt: end, paused: 0 };
    }
  }
  return { timer, completed, ended };
}

/** Otro bloque de estudio con la misma asignatura (y la misma tarea de la Agenda). */
export function nextBlock(t: FocusTimer, settings: FocusSettings, now: number, id: string): FocusTimer {
  return startFocus({ id, subject: t.subject, title: t.title }, settings, now);
}

/** Lo guardado en el navegador (localStorage); null si no hay o está roto. */
export function parseStoredTimer(raw: string | null | undefined): FocusTimer | null {
  try {
    const result = timerSchema.safeParse(JSON.parse(raw ?? ''));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** «25:00», «4:05»: minutos y segundos que quedan, redondeando hacia arriba. */
export function clockText(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** «45 min», «1 h», «3 h 20 min». */
export function hoursText(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Lunes de la semana de un día 'AAAA-MM-DD'. */
export function weekStart(day: string): string {
  const weekday = new Date(day + 'T12:00:00Z').getUTCDay();
  return shiftDay(day, -((weekday + 6) % 7));
}

// ---------- Servidor ----------

/** Sesión completada que manda el navegador (se comprueba en focus-store.ts). */
export const focusSessionSchema = z.object({
  id: z.uuid(),
  subject: z.enum(agendaSubjectIds),
  minutes: z.number().int().min(1).max(120),
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime(),
});
export type FocusSessionInput = z.infer<typeof focusSessionSchema>;

/** Minutos de estudio de la semana por asignatura (de más a menos). */
export type FocusWeek = { subject: string; minutes: number }[];
