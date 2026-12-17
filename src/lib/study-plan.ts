/**
 * Plan de estudio (puro): qué días hay, la propuesta de la IA validada (o un plan de reserva si
 * la IA falla) y «Reorganizar» cuando un día no se cumple.
 *
 * - Una sesión al día como mucho de los minutos que dice el alumno, desde mañana o hoy hasta
 *   la víspera del examen, sin los días de descanso. Como mucho PLAN_LIMITS.maxDays días: si el
 *   examen está más lejos, el plan cubre las primeras semanas y luego se hace otro.
 * - Reorganizar no gasta IA: coloca otra vez lo que queda (lo que no se hizo y lo que viene),
 *   en el mismo orden, desde hoy hasta la víspera del examen.
 * Sin dependencias de React ni de cloudflare:workers: se prueba con node:test.
 */
import * as z from './zod-es.ts';

export const PLAN_KINDS = ['teoria', 'ejercicios', 'repaso', 'simulacro'] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];
export const PLAN_KIND_LABELS: Record<PlanKind, string> = { teoria: 'Teoría', ejercicios: 'Ejercicios', repaso: 'Repaso', simulacro: 'Simulacro' };

export const PLAN_LIMITS = {
  /** Días como mucho de un plan (si el examen está más lejos, se planifican los primeros). */
  maxDays: 42,
  /** Minutos al día: de media hora a 4 horas. */
  minMinutes: 30,
  maxMinutes: 240,
  /** Sesiones como mucho por día. */
  perDay: 2,
  /** Temas como mucho en un plan. */
  maxTopics: 12,
  titleChars: 80,
  /** Caracteres del texto libre del plan. */
  notesChars: 300,
};

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha no válida.');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora no válida.');

/** Lo que elige el alumno al crear un plan. */
export const planRequestSchema = z
  .object({
    goal: z.enum(['pau', 'instituto']),
    subject: z.string().min(1).max(40),
    topics: z.array(z.string().trim().min(1).max(80)).max(PLAN_LIMITS.maxTopics).default([]),
    examDate: day,
    minutesPerDay: z.number().int().min(PLAN_LIMITS.minMinutes).max(PLAN_LIMITS.maxMinutes),
    start: time.default('17:00'),
    /** Días de la semana sin estudio (0 = domingo). */
    restDays: z.array(z.number().int().min(0).max(6)).max(6).default([]),
    /** Lo que especifica el alumno («solo integrales indefinidas», «un simulacro cada sábado»). */
    notes: z.string().trim().max(PLAN_LIMITS.notesChars).default(''),
  })
  .strict();
export type PlanRequest = z.infer<typeof planRequestSchema>;

export const planSessionSchema = z
  .object({
    date: day,
    start: time,
    minutes: z.number().int().min(10).max(PLAN_LIMITS.maxMinutes),
    title: z.string().trim().min(1).max(PLAN_LIMITS.titleChars),
    topic: z.string().max(80).default(''),
    kind: z.enum(PLAN_KINDS),
  })
  .strict();
export type PlanSession = z.infer<typeof planSessionSchema>;

const MS = 86_400_000;
const toDate = (iso: string) => new Date(iso + 'T12:00:00Z');
export const addDays = (iso: string, days: number) => new Date(toDate(iso).getTime() + days * MS).toISOString().slice(0, 10);
const weekday = (iso: string) => toDate(iso).getUTCDay();
export const daysBetween = (from: string, to: string) => Math.round((toDate(to).getTime() - toDate(from).getTime()) / MS);

/** «17:00» + 90 → «18:30» (sin pasar de 23:59). */
export function addMinutes(start: string, minutes: number): string {
  const total = Math.min(Number(start.slice(0, 2)) * 60 + Number(start.slice(3, 5)) + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Días del plan: de hoy a la víspera del examen, sin los de descanso y como mucho maxDays. */
export function planDays(today: string, examDate: string, restDays: readonly number[] = []): string[] {
  const days: string[] = [];
  const last = Math.min(daysBetween(today, examDate) - 1, PLAN_LIMITS.maxDays - 1);
  for (let i = 0; i <= last; i++) {
    const date = addDays(today, i);
    if (!restDays.includes(weekday(date))) days.push(date);
  }
  return days;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Plan de reserva (si la IA falla o no está): los temas por turnos, ejercicios después de la
 * teoría, un simulacro cada semana en la PAU y los últimos días, repaso.
 */
export function fallbackPlan(request: PlanRequest, today: string): PlanSession[] {
  const days = planDays(today, request.examDate, request.restDays);
  const topics = request.topics.length ? request.topics : [''];
  const closeToExam = daysBetween(today, request.examDate) <= PLAN_LIMITS.maxDays;
  return days.map((date, i) => {
    const left = days.length - i;
    let kind: PlanKind = i % 2 === 0 ? 'teoria' : 'ejercicios';
    if (closeToExam && left <= Math.max(1, Math.round(days.length / 7))) kind = 'repaso';
    else if (request.goal === 'pau' && i % 7 === 6) kind = 'simulacro';
    const topic = kind === 'repaso' || kind === 'simulacro' ? '' : topics[Math.floor(i / 2) % topics.length];
    const what = kind === 'simulacro' ? 'Simulacro' : kind === 'repaso' ? 'Repaso general' : `${PLAN_KIND_LABELS[kind]}${topic ? ': ' + topic : ''}`;
    return { date, start: request.start, minutes: request.minutesPerDay, title: capital(what).slice(0, PLAN_LIMITS.titleChars), topic, kind };
  });
}

/** Lo que tiene que devolver la IA (JSON Schema para response_format). */
export const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    sesiones: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          fecha: { type: 'string' },
          tipo: { type: 'string', enum: [...PLAN_KINDS] },
          tema: { type: 'string' },
          titulo: { type: 'string' },
          minutos: { type: 'integer' },
        },
        required: ['fecha', 'tipo', 'tema', 'titulo', 'minutos'],
      },
    },
  },
  required: ['sesiones'],
};

/** Con «Pedir cambios», la IA puede cambiar también los temas, los minutos al día y los días de descanso. */
export const PLAN_CHANGES_SCHEMA = {
  ...PLAN_SCHEMA,
  properties: {
    ...PLAN_SCHEMA.properties,
    ajustes: {
      type: 'object',
      properties: {
        temas: { type: 'array', items: { type: 'string' } },
        minutos: { type: 'integer' },
        descanso: { type: 'array', items: { type: 'integer' } },
      },
    },
  },
};

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/**
 * La propuesta de la IA (ya leída como JSON) validada: solo días del plan, como mucho perDay
 * sesiones y los minutos del día, temas de la lista. Las horas las pone este archivo.
 * Si no queda nada útil, el plan de reserva.
 */
export function normalizePlan(output: unknown, request: PlanRequest, today: string): { sessions: PlanSession[]; fallback: boolean } {
  const days = new Set(planDays(today, request.examDate, request.restDays));
  const list = (output as { sesiones?: unknown } | null)?.sesiones;
  const used = new Map<string, { count: number; minutes: number }>();
  const sessions: PlanSession[] = [];
  if (Array.isArray(list)) {
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      const date = typeof item.fecha === 'string' ? item.fecha : '';
      if (!days.has(date)) continue;
      const kind = PLAN_KINDS.find(kind => kind === item.tipo) ?? 'ejercicios';
      const title = typeof item.titulo === 'string' ? item.titulo.replace(/\s+/g, ' ').trim().slice(0, PLAN_LIMITS.titleChars) : '';
      if (!title) continue;
      const topic = request.topics.find(topic => typeof item.tema === 'string' && plain(topic) === plain(item.tema)) ?? '';
      const asked = typeof item.minutos === 'number' && Number.isFinite(item.minutos) ? Math.round(item.minutos) : request.minutesPerDay;
      const day = used.get(date) ?? { count: 0, minutes: 0 };
      const minutes = Math.min(Math.max(asked, 15), request.minutesPerDay - day.minutes);
      if (day.count >= PLAN_LIMITS.perDay || minutes < 15) continue;
      sessions.push({ date, start: addMinutes(request.start, day.minutes), minutes, title: capital(title), topic, kind });
      used.set(date, { count: day.count + 1, minutes: day.minutes + minutes });
    }
  }
  // Menos de la mitad de los días: no se fía y usa el de reserva.
  if (used.size < Math.ceil(days.size / 2)) return { sessions: fallbackPlan(request, today), fallback: true };
  sessions.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  return { sessions, fallback: false };
}

export type PlanAdjustments = Partial<Pick<PlanRequest, 'topics' | 'minutesPerDay' | 'restDays'>>;

/**
 * Los ajustes que propone la IA (output.ajustes o el propio objeto) validados: temas de la lista
 * de la asignatura (si la hay), minutos redondeados a 5 dentro de los límites y días de descanso
 * (al menos un día libre). Solo lo que cambia; null si nada.
 */
export function normalizeAdjustments(output: unknown, request: PlanRequest, options: readonly string[]): PlanAdjustments | null {
  if (!output || typeof output !== 'object') return null;
  const raw = output as Record<string, unknown>;
  const changes: PlanAdjustments = {};
  if (Array.isArray(raw.temas)) {
    const topics: string[] = [];
    for (const item of raw.temas) {
      if (typeof item !== 'string' || !item.trim()) continue;
      const topic = options.length ? options.find(option => plain(option) === plain(item)) : item.replace(/\s+/g, ' ').trim().slice(0, 80);
      if (topic && !topics.some(t => plain(t) === plain(topic))) topics.push(topic);
    }
    const same = topics.length === request.topics.length && topics.every(t => request.topics.includes(t));
    if (topics.length && !same) changes.topics = topics.slice(0, PLAN_LIMITS.maxTopics);
  }
  if (typeof raw.minutos === 'number' && Number.isFinite(raw.minutos)) {
    const minutes = Math.min(Math.max(Math.round(raw.minutos / 5) * 5, PLAN_LIMITS.minMinutes), PLAN_LIMITS.maxMinutes);
    if (minutes !== request.minutesPerDay) changes.minutesPerDay = minutes;
  }
  if (Array.isArray(raw.descanso)) {
    const rest = [...new Set(raw.descanso.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
    const same = rest.length === request.restDays.length && rest.every(d => request.restDays.includes(d));
    if (rest.length < 7 && !same) changes.restDays = rest;
  }
  return Object.keys(changes).length ? changes : null;
}

/** Una sesión del plan ya guardada en la Agenda. */
export type SavedSession = { id: string; date: string; start: string; minutes: number; status: string };
export type Move = { id: string; date: string; start: string; end: string };

/** Sesiones sin hacer de días que ya han pasado. */
export const missedSessions = (sessions: readonly SavedSession[], today: string) => sessions.filter(s => s.status !== 'done' && s.date < today);

/**
 * «Reorganizar»: lo que queda (lo no hecho de días pasados y lo que viene), en el mismo orden,
 * desde hoy hasta la víspera del examen y sin pasar de los minutos de cada día. Si no cabe,
 * se reparte en el mismo orden entre todos los días, cargando un poco cada uno, y `overloaded`
 * dice cuántos días se pasan. Reorganizar dos veces seguidas no mueve nada la segunda.
 */
export function replan(
  sessions: readonly SavedSession[],
  request: Pick<PlanRequest, 'examDate' | 'minutesPerDay' | 'start' | 'restDays'>,
  today: string,
): { moves: Move[]; overloaded: number } {
  const days = planDaysUntilExam(today, request.examDate, request.restDays);
  if (!days.length) return { moves: [], overloaded: 0 };
  // Lo hecho en estos días ya ocupa su tiempo.
  const doneLoad = new Map(days.map(date => [date, 0]));
  for (const s of sessions) if (s.status === 'done' && doneLoad.has(s.date)) doneLoad.set(s.date, doneLoad.get(s.date)! + s.minutes);
  const left = sessions.filter(s => s.status !== 'done').sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const load = new Map(doneLoad);
  const placed: { session: SavedSession; date: string }[] = [];
  const free = days.reduce((sum, d) => sum + Math.max(0, request.minutesPerDay - doneLoad.get(d)!), 0);
  const needed = left.reduce((sum, s) => sum + s.minutes, 0);
  if (needed <= free) {
    // Cabe: en orden, cada día hasta llenarlo.
    let cursor = 0;
    for (const session of left) {
      while (cursor < days.length - 1 && load.get(days[cursor])! + session.minutes > request.minutesPerDay) cursor++;
      placed.push({ session, date: days[cursor] });
      load.set(days[cursor], load.get(days[cursor])! + session.minutes);
    }
  } else {
    // No cabe: en orden, cada sesión al día que le toca según el tiempo acumulado (reparto parejo).
    let before = 0;
    for (const session of left) {
      const date = days[Math.min(days.length - 1, Math.floor(((before + session.minutes / 2) * days.length) / needed))];
      placed.push({ session, date });
      load.set(date, load.get(date)! + session.minutes);
      before += session.minutes;
    }
  }
  const overloaded = days.filter(d => load.get(d)! > request.minutesPerDay).length;
  // Horas: una detrás de otra desde la hora de empezar (después de lo hecho), en el orden de antes.
  const next = new Map(doneLoad);
  const moves: Move[] = [];
  for (const { session, date } of placed) {
    const offset = next.get(date) ?? 0;
    next.set(date, offset + session.minutes);
    const start = addMinutes(request.start, offset);
    const end = addMinutes(start, session.minutes);
    if (date !== session.date || start !== session.start) moves.push({ id: session.id, date, start, end });
  }
  return { moves, overloaded };
}

/** Como planDays pero sin el tope de maxDays (para colocar lo que queda de un plan ya hecho). */
function planDaysUntilExam(today: string, examDate: string, restDays: readonly number[] = []): string[] {
  const days: string[] = [];
  for (let i = 0; i < daysBetween(today, examDate); i++) {
    const date = addDays(today, i);
    if (!restDays.includes(weekday(date))) days.push(date);
  }
  return days;
}
