/**
 * Plan de estudio y simulacros en D1 (tablas study_plans y simulacros; las sesiones del plan
 * son bloques de la Agenda, tabla entries, con source = 'plan' e id `estudio-<plan>-<n>`).
 * Sin dependencias de React ni de cloudflare:workers: se prueba con node:test.
 */
import { addMinutes, PLAN_KIND_LABELS, PLAN_KINDS, type Move, type PlanKind, type PlanRequest, type PlanSession, type SavedSession } from './study-plan.ts';

/** Las sesiones del plan en la Agenda llevan este source (se mueven y se completan como cualquier bloque). */
export const PLAN_SOURCE = 'plan';
const NOTE = 'Plan de estudio';

export const sessionId = (planId: string, n: number) => `estudio-${planId}-${n}`;
/** El plan de un bloque de la Agenda (`estudio-<plan>-<n>`), o null. */
export function planOfEntry(entryId: string): string | null {
  const match = /^estudio-(.+)-\d+$/.exec(entryId);
  return match ? match[1] : null;
}

/** Notas del bloque: «Plan de estudio · Teoría · Derivadas». Así se lee también en la Agenda. */
export const sessionNotes = (kind: PlanKind, topic: string) => [NOTE, PLAN_KIND_LABELS[kind], topic].filter(Boolean).join(' · ');
export function readNotes(notes: string): { kind: PlanKind | null; topic: string } {
  const [first, label, ...rest] = notes.split(' · ');
  if (first !== NOTE) return { kind: null, topic: '' };
  return { kind: PLAN_KINDS.find(kind => PLAN_KIND_LABELS[kind] === label) ?? null, topic: rest.join(' · ') };
}

export type PlanEntry = { id: string; date: string; start: string; end: string; title: string; status: string; kind: PlanKind | null; topic: string };
export type PlanView = PlanRequest & { id: string; createdAt: string; sessions: PlanEntry[] };

type PlanRow = {
  id: string;
  goal: string;
  subject: string;
  topics: string;
  exam_date: string;
  minutes_per_day: number;
  start: string;
  rest_days: string;
  notes: string | null;
  created_at: string;
};

const list = <T>(text: string): T[] => {
  try {
    const value = JSON.parse(text);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

function toRequest(row: PlanRow): PlanRequest {
  return {
    goal: row.goal === 'instituto' ? 'instituto' : 'pau',
    subject: row.subject,
    topics: list<string>(row.topics),
    examDate: row.exam_date,
    minutesPerDay: row.minutes_per_day,
    start: row.start,
    restDays: list<number>(row.rest_days),
    notes: row.notes ?? '',
  };
}

/** Los planes del alumno con sus sesiones (las que sigan en la Agenda), del más nuevo al más viejo. */
export async function listPlans(db: D1Database, userId: string): Promise<PlanView[]> {
  const [plans, entries] = await Promise.all([
    db.prepare('SELECT * FROM study_plans WHERE user_id=? ORDER BY created_at DESC').bind(userId).all<PlanRow>(),
    db
      .prepare('SELECT id,date,start,end,title,status,notes FROM entries WHERE user_id=? AND source=? ORDER BY date,start')
      .bind(userId, PLAN_SOURCE)
      .all<{ id: string; date: string; start: string; end: string; title: string; status: string; notes: string }>(),
  ]);
  const byPlan = new Map<string, PlanEntry[]>();
  for (const entry of entries.results) {
    const plan = planOfEntry(entry.id);
    if (!plan) continue;
    const { notes, ...rest } = entry;
    byPlan.set(plan, [...(byPlan.get(plan) ?? []), { ...rest, ...readNotes(notes ?? '') }]);
  }
  return plans.results.map(row => ({ id: row.id, createdAt: row.created_at, ...toRequest(row), sessions: byPlan.get(row.id) ?? [] }));
}

export async function readPlan(db: D1Database, userId: string, planId: string): Promise<PlanRequest | null> {
  const row = await db.prepare('SELECT * FROM study_plans WHERE user_id=? AND id=?').bind(userId, planId).first<PlanRow>();
  return row ? toRequest(row) : null;
}

export async function countPlans(db: D1Database, userId: string): Promise<number> {
  return (await db.prepare('SELECT count(*) AS n FROM study_plans WHERE user_id=?').bind(userId).first<number>('n')) ?? 0;
}

/** Guarda el plan y sus sesiones en la Agenda, todo a la vez. */
export async function insertPlan(
  db: D1Database,
  userId: string,
  planId: string,
  request: PlanRequest,
  sessions: readonly PlanSession[],
  now: Date,
): Promise<void> {
  const at = now.toISOString();
  const plan = db
    .prepare('INSERT INTO study_plans (user_id,id,goal,subject,topics,exam_date,minutes_per_day,start,rest_days,notes,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .bind(
      userId,
      planId,
      request.goal,
      request.subject,
      JSON.stringify(request.topics),
      request.examDate,
      request.minutesPerDay,
      request.start,
      JSON.stringify(request.restDays),
      request.notes ?? '',
      at,
    );
  const entries = sessions.map((session, n) =>
    db
      .prepare(
        `INSERT INTO entries (user_id,id,title,subject,date,start,end,end_date,notes,kind,status,source,external_id,updated_at)
         VALUES (?,?,?,?,?,?,?,'',?,'study','pending',?,'',?)`,
      )
      .bind(
        userId,
        sessionId(planId, n),
        session.title,
        request.subject,
        session.date,
        session.start,
        addMinutes(session.start, session.minutes),
        sessionNotes(session.kind, session.topic),
        PLAN_SOURCE,
        at,
      ),
  );
  await db.batch([plan, ...entries]);
}

const planEntries = (planId: string) => `estudio-${planId.replace(/[%_\\]/g, '\\$&')}-%`;

/**
 * Borra el plan y las sesiones que no se han hecho. Las hechas se quedan en la Agenda (son lo
 * que ha estudiado y cuentan en la racha).
 */
export async function deletePlan(db: D1Database, userId: string, planId: string): Promise<boolean> {
  const [plan] = await db.batch([
    db.prepare('DELETE FROM study_plans WHERE user_id=? AND id=?').bind(userId, planId),
    db.prepare("DELETE FROM entries WHERE user_id=? AND source=? AND id LIKE ? ESCAPE '\\' AND status!='done'").bind(userId, PLAN_SOURCE, planEntries(planId)),
  ]);
  return plan.meta.changes > 0;
}

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Las sesiones del plan que siguen en la Agenda, para reorganizar. */
export async function savedSessions(db: D1Database, userId: string, planId: string): Promise<SavedSession[]> {
  const rows = await db
    .prepare("SELECT id,date,start,end,status FROM entries WHERE user_id=? AND source=? AND id LIKE ? ESCAPE '\\' ORDER BY date,start")
    .bind(userId, PLAN_SOURCE, planEntries(planId))
    .all<{ id: string; date: string; start: string; end: string; status: string }>();
  return rows.results.map(row => ({
    id: row.id,
    date: row.date,
    start: row.start || '17:00',
    minutes: row.start && row.end ? Math.max(15, toMinutes(row.end) - toMinutes(row.start)) : 60,
    status: row.status,
  }));
}

export async function applyMoves(db: D1Database, userId: string, moves: readonly Move[], now: Date): Promise<void> {
  if (!moves.length) return;
  await db.batch(
    moves.map(move =>
      db
        .prepare('UPDATE entries SET date=?,start=?,end=?,updated_at=? WHERE user_id=? AND id=? AND source=?')
        .bind(move.date, move.start, move.end, now.toISOString(), userId, move.id, PLAN_SOURCE),
    ),
  );
}

// ---------- Simulacros ----------

/** Un ejercicio del simulacro: de la Biblioteca (por id) o generado por la IA (el texto, con su solución). */
export type SimExercise =
  | { kind: 'real'; id: string; part: string; points: number }
  | { kind: 'ia'; part: string; points: number; topic: string; statement: string; solution: string; criteria: string };

/** La corrección de un ejercicio. answer: lo que escribió (la foto no se guarda). */
/** read: lo que la IA ha leído en las fotos de la hoja entera (si se corrigió así). */
export type SimResult = { score: number; good: string; wrong: string; tip: string; answer: string; photo: boolean; read?: string };

export type Simulacro = {
  id: string;
  planId: string;
  subject: string;
  topics: string[];
  origin: 'real' | 'ia';
  level: number | null;
  minutes: number;
  exercises: SimExercise[];
  /** Por posición del ejercicio ("0", "1"…). */
  results: Record<string, SimResult>;
  status: 'abierto' | 'corregido';
  score: number | null;
  seconds: number | null;
  createdAt: string;
  finishedAt: string | null;
};

type SimRow = {
  id: string;
  plan_id: string;
  subject: string;
  topics: string;
  origin: string;
  level: number | null;
  minutes: number;
  exercises: string;
  results: string;
  status: string;
  score: number | null;
  seconds: number | null;
  created_at: string;
  finished_at: string | null;
};

function toSimulacro(row: SimRow): Simulacro {
  let results: Record<string, SimResult> = {};
  try {
    results = JSON.parse(row.results) ?? {};
  } catch {}
  return {
    id: row.id,
    planId: row.plan_id,
    subject: row.subject,
    topics: list<string>(row.topics),
    origin: row.origin === 'ia' ? 'ia' : 'real',
    level: row.level,
    minutes: row.minutes,
    exercises: list<SimExercise>(row.exercises),
    results,
    status: row.status === 'corregido' ? 'corregido' : 'abierto',
    score: row.score,
    seconds: row.seconds,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
  };
}

export async function insertSimulacro(db: D1Database, userId: string, s: Simulacro): Promise<void> {
  await db
    .prepare('INSERT INTO simulacros (user_id,id,plan_id,subject,topics,origin,level,minutes,exercises,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .bind(userId, s.id, s.planId, s.subject, JSON.stringify(s.topics), s.origin, s.level, s.minutes, JSON.stringify(s.exercises), s.createdAt)
    .run();
}

export async function readSimulacro(db: D1Database, userId: string, id: string): Promise<Simulacro | null> {
  const row = await db.prepare('SELECT * FROM simulacros WHERE user_id=? AND id=?').bind(userId, id).first<SimRow>();
  return row ? toSimulacro(row) : null;
}

export async function countSimulacros(db: D1Database, userId: string): Promise<number> {
  return (await db.prepare('SELECT count(*) AS n FROM simulacros WHERE user_id=?').bind(userId).first<number>('n')) ?? 0;
}

/** Resumen para el historial (sin los ejercicios ni las respuestas). */
export type SimulacroSummary = Omit<Simulacro, 'exercises' | 'results'> & { count: number; corrected: number };

export async function listSimulacros(db: D1Database, userId: string, limit = 60): Promise<SimulacroSummary[]> {
  const rows = await db
    .prepare(
      `SELECT id,plan_id,subject,topics,origin,level,minutes,status,score,seconds,created_at,finished_at,
        json_array_length(exercises) AS count, (SELECT count(*) FROM json_each(results)) AS corrected
       FROM simulacros WHERE user_id=? ORDER BY created_at DESC LIMIT ?`,
    )
    .bind(userId, limit)
    .all<Omit<SimRow, 'exercises' | 'results'> & { count: number; corrected: number }>();
  return rows.results.map(row => {
    const { exercises: _e, results: _r, ...rest } = toSimulacro({ ...row, exercises: '[]', results: '{}' });
    return { ...rest, count: row.count, corrected: row.corrected };
  });
}

/** Ids de ejercicios reales que ya le han salido en otros simulacros de esa asignatura. */
export async function usedExercises(db: D1Database, userId: string, subject: string): Promise<Set<string>> {
  const rows = await db
    .prepare("SELECT exercises FROM simulacros WHERE user_id=? AND subject=? AND origin='real' ORDER BY created_at DESC LIMIT 40")
    .bind(userId, subject)
    .all<{ exercises: string }>();
  return new Set(rows.results.flatMap(row => list<SimExercise>(row.exercises).flatMap(e => (e.kind === 'real' ? [e.id] : []))));
}

/** Ejercicios que el alumno ha marcado como hechos en la Biblioteca. */
export async function doneExercises(db: D1Database, userId: string): Promise<Set<string>> {
  const rows = await db.prepare("SELECT id FROM progress WHERE user_id=? AND status='done'").bind(userId).all<{ id: string }>();
  return new Set(rows.results.map(row => row.id));
}

/**
 * Guarda la corrección de un ejercicio, solo si el simulacro sigue abierto y ese ejercicio
 * no estaba corregido (dos correcciones a la vez no se pisan). true si se ha guardado.
 */
export async function saveResult(db: D1Database, userId: string, id: string, index: number, result: SimResult): Promise<boolean> {
  const path = `$."${index}"`;
  const done = await db
    .prepare("UPDATE simulacros SET results=json_set(results,?,json(?)) WHERE user_id=? AND id=? AND status='abierto' AND json_extract(results,?) IS NULL")
    .bind(path, JSON.stringify(result), userId, id, path)
    .run();
  return done.meta.changes > 0;
}

/** Cierra el simulacro con la nota. Lo que no tiene corrección (sin respuesta) se guarda con un 0. */
export async function finishSimulacro(
  db: D1Database,
  userId: string,
  id: string,
  results: Record<string, SimResult>,
  score: number,
  seconds: number,
  now: Date,
): Promise<boolean> {
  const done = await db
    .prepare("UPDATE simulacros SET results=?,score=?,seconds=?,status='corregido',finished_at=? WHERE user_id=? AND id=? AND status='abierto'")
    .bind(JSON.stringify(results), score, seconds, now.toISOString(), userId, id)
    .run();
  return done.meta.changes > 0;
}

export async function deleteSimulacro(db: D1Database, userId: string, id: string): Promise<void> {
  await db.prepare('DELETE FROM simulacros WHERE user_id=? AND id=?').bind(userId, id).run();
}
