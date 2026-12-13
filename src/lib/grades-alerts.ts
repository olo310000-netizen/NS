// Avisos de la vista general de Notas. Puro y sin dependencias de React: recibe
// las asignaturas ya calculadas (grades-model.ts) y los exámenes de la Agenda,
// y reutiliza los cálculos de grades-math.ts.
import { mainCategory, neededForCourse, neededForTerm } from './grades-math.ts';
import type { NeededMark, Term } from './grades-math.ts';
import { TERM_NAMES, formatGrade, formatNeeded } from './grades-format.ts';
import type { GradeSubject } from './grades-model.ts';

/** Lo que hace falta de una entrada de la Agenda. */
export interface AgendaEntry {
  id: string;
  title: string;
  subject: string;
  date: string;
  kind: string;
}

export type AlertKind = 'examen_cerca' | 'suspenso' | 'sin_nota' | 'objetivo';

export interface GradeAlert {
  /** Identifica el aviso para poder descartarlo. */
  key: string;
  kind: AlertKind;
  subject: string;
  text: string;
  detail: string | null;
  /** Examen de la Agenda del aviso (examen cercano o examen sin nota). */
  exam: AgendaEntry | null;
  /** Trimestre al que se refiere: el del examen o el actual. */
  term: Term;
}

export const MAX_ALERTS = 5;
/** Días hacia delante en los que se avisa de un examen. */
export const EXAM_WINDOW_DAYS = 14;

type AlertSubject = Pick<GradeSubject, 'id' | 'name' | 'config' | 'items' | 'score'>;

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const dayNumber = (iso: string) => Math.round(Date.parse(iso + 'T00:00:00Z') / 86_400_000);
const monthOf = (iso: string) => Number(iso.slice(5, 7));
const dayOf = (iso: string) => Number(iso.slice(8, 10));
/** La nota tal como se ve (2 decimales), para que el aviso no contradiga lo que pone en pantalla. */
const shown = (value: number) => Math.round(value * 100) / 100;

/** Trimestre aproximado de una fecha: sep–dic el 1.º, ene–mar el 2.º y abr–ago el 3.º. */
export function termForDate(iso: string): Term {
  const month = monthOf(iso);
  if (month >= 9) return 1;
  if (month <= 3) return 2;
  return 3;
}

/** 1 de septiembre del curso en el que cae la fecha. */
export function schoolYearStart(today: string): string {
  const year = Number(today.slice(0, 4));
  return `${monthOf(today) >= 9 ? year : year - 1}-09-01`;
}

/** "hoy", "mañana", "el jueves" (esta semana) o "el jueves 24". */
function upcomingDay(date: string, today: string): string {
  const days = dayNumber(date) - dayNumber(today);
  if (days === 0) return 'hoy';
  if (days === 1) return 'mañana';
  const weekday = WEEKDAYS[new Date(date + 'T00:00:00Z').getUTCDay()];
  return days < 7 ? `el ${weekday}` : `el ${weekday} ${dayOf(date)}`;
}

/** "del 12" (este mes) o "del 20 de noviembre". */
function pastDay(date: string, today: string): string {
  return date.slice(0, 7) === today.slice(0, 7) ? `del ${dayOf(date)}` : `del ${dayOf(date)} de ${MONTHS[monthOf(date) - 1]}`;
}

/** Lo que la asignatura no alcanza: el 5, el objetivo del curso o el del trimestre. */
interface MissedGoal {
  scope: 'aprobar' | 'curso' | 'trimestre';
  target: number;
  value: number;
}

function missedGoal(subject: AlertSubject, term: Term): MissedGoal | null {
  const final = subject.score.final.value;
  if (final === null) return null;
  if (shown(final) < 5) return { scope: 'aprobar', target: 5, value: final };
  const { courseTarget, termTarget } = subject.config;
  if (courseTarget !== null && shown(final) < courseTarget) return { scope: 'curso', target: courseTarget, value: final };
  const termValue = subject.score.terms.find(score => score.term === term)?.value ?? null;
  if (termTarget !== null && termValue !== null && shown(termValue) < termTarget) {
    return { scope: 'trimestre', target: termTarget, value: termValue };
  }
  return null;
}

/** Texto con la nota necesaria en la próxima nota de la categoría principal (peso 1). */
function neededText(subject: AlertSubject, goal: MissedGoal, term: Term, inExam: boolean): string | null {
  const category = mainCategory(subject.config.categories);
  if (!category) return null;
  const next = { term, category: category.id, weight: 1 };
  const result: NeededMark =
    goal.scope === 'trimestre'
      ? neededForTerm(subject.config, subject.items, next, goal.target)
      : neededForCourse(subject.config, subject.items, next, goal.target);

  const place = inExam
    ? 'en ese examen'
    : subject.config.categories.length > 1
      ? `en la próxima nota de ${category.name}`
      : 'en el próximo examen';
  const goalText = goal.scope === 'aprobar' ? 'al 5' : 'a tu objetivo';
  if (result.status === 'reached') return `Con cualquier nota ${place} llegas ${goalText}.`;
  if (result.status === 'unreachable') return `Ni con un 10 ${place} llegas ${goalText}.`;
  return `Necesitas un ${formatNeeded(result.mark)} ${place} para llegar ${goalText}.`;
}

function subjectText(subject: AlertSubject, goal: MissedGoal, term: Term): string {
  const value = formatGrade(goal.value);
  if (goal.scope === 'aprobar') return `Vas por debajo de 5 en ${subject.name}: llevas un ${value}.`;
  const which = goal.scope === 'trimestre' ? ` del ${TERM_NAMES[term]}` : '';
  return `Vas por debajo de tu objetivo${which} en ${subject.name}: llevas un ${value} y tu objetivo es ${formatGrade(goal.target)}.`;
}

/**
 * Hasta MAX_ALERTS avisos, del más urgente al menos urgente:
 * 1. examen en la Agenda en los próximos 14 días de una asignatura por debajo de 5 o de su objetivo;
 * 2. asignatura por debajo de 5 (la nota más baja primero);
 * 3. examen pasado de este curso sin nota (el más reciente primero);
 * 4. asignatura por debajo de su objetivo (la que está más lejos primero).
 * Una asignatura con aviso de examen no repite aviso de "por debajo", aunque se haya descartado el del examen.
 */
export function buildAlerts(input: {
  subjects: readonly AlertSubject[];
  agenda: readonly AgendaEntry[];
  today: string;
  dismissed: readonly string[];
}): GradeAlert[] {
  const { subjects, agenda, today } = input;
  const dismissed = new Set(input.dismissed);
  const byId = new Map(subjects.map(subject => [subject.id, subject]));
  const exams = agenda.filter(entry => entry.kind === 'exam' && byId.has(entry.subject));
  const termNow = termForDate(today);

  const examAlerts: GradeAlert[] = [];
  const subjectsWithExam = new Set<string>();
  const upcoming = exams
    .filter(entry => {
      const days = dayNumber(entry.date) - dayNumber(today);
      return days >= 0 && days <= EXAM_WINDOW_DAYS;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const entry of upcoming) {
    const subject = byId.get(entry.subject)!;
    const term = termForDate(entry.date);
    const goal = missedGoal(subject, term);
    if (!goal) continue;
    subjectsWithExam.add(subject.id);
    const key = 'examen:' + entry.id;
    if (dismissed.has(key) || examAlerts.some(alert => alert.subject === subject.id)) continue;
    examAlerts.push({
      key,
      kind: 'examen_cerca',
      subject: subject.id,
      text: `Tienes examen de ${subject.name} ${upcomingDay(entry.date, today)} y vas por debajo de ${goal.scope === 'aprobar' ? '5' : 'tu objetivo'}.`,
      detail: neededText(subject, goal, term, true),
      exam: entry,
      term,
    });
  }

  const failing: { alert: GradeAlert; order: number }[] = [];
  const belowTarget: { alert: GradeAlert; order: number }[] = [];
  for (const subject of subjects) {
    if (subjectsWithExam.has(subject.id)) continue;
    const goal = missedGoal(subject, termNow);
    if (!goal) continue;
    const kind = goal.scope === 'aprobar' ? 'suspenso' : 'objetivo';
    const alert: GradeAlert = {
      key: `${kind}:${subject.id}:${termNow}`,
      kind,
      subject: subject.id,
      text: subjectText(subject, goal, termNow),
      detail: neededText(subject, goal, termNow, false),
      exam: null,
      term: termNow,
    };
    if (kind === 'suspenso') failing.push({ alert, order: goal.value });
    else belowTarget.push({ alert, order: goal.value - goal.target });
  }
  const sorted = (list: { alert: GradeAlert; order: number }[]) =>
    list.sort((a, b) => a.order - b.order).map(item => item.alert);

  const linked = new Set(subjects.flatMap(subject => subject.items.map(item => item.entryId)).filter(Boolean));
  const start = schoolYearStart(today);
  const missing: GradeAlert[] = exams
    .filter(entry => entry.date < today && entry.date >= start && !linked.has(entry.id))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(entry => ({
      key: 'sin-nota:' + entry.id,
      kind: 'sin_nota',
      subject: entry.subject,
      text: `¿Qué sacaste en el examen de ${byId.get(entry.subject)!.name} ${pastDay(entry.date, today)}?`,
      detail: null,
      exam: entry,
      term: termForDate(entry.date),
    }));

  return [...examAlerts, ...sorted(failing), ...missing, ...sorted(belowTarget)]
    .filter(alert => !dismissed.has(alert.key))
    .slice(0, MAX_ALERTS);
}
