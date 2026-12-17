import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addMinutes,
  fallbackPlan,
  missedSessions,
  normalizeAdjustments,
  normalizePlan,
  planDays,
  planRequestSchema,
  replan,
  PLAN_LIMITS,
  type SavedSession,
} from './study-plan.ts';

const request = planRequestSchema.parse({
  goal: 'instituto',
  subject: 'matematicas',
  topics: ['Derivadas', 'Integrales'],
  examDate: '2026-12-21',
  minutesPerDay: 60,
});
const TODAY = '2026-12-15'; // martes

test('días del plan: de hoy a la víspera, sin descansos y con tope', () => {
  assert.deepEqual(planDays(TODAY, '2026-12-21'), ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
  // Sin sábados ni domingos.
  assert.deepEqual(planDays(TODAY, '2026-12-21', [0, 6]), ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
  assert.deepEqual(planDays(TODAY, TODAY), []);
  assert.equal(planDays(TODAY, '2027-06-01').length, PLAN_LIMITS.maxDays);
});

test('horas: suma minutos sin pasar de medianoche', () => {
  assert.equal(addMinutes('17:00', 90), '18:30');
  assert.equal(addMinutes('23:30', 90), '23:59');
});

test('plan de reserva: una sesión al día, temas por turnos y repaso al final', () => {
  const plan = fallbackPlan(request, TODAY);
  assert.equal(plan.length, 6);
  assert.ok(plan.every(s => s.minutes === 60 && s.start === '17:00'));
  assert.equal(plan[0].topic, 'Derivadas');
  assert.equal(plan[2].topic, 'Integrales');
  assert.equal(plan.at(-1)!.kind, 'repaso');
  // En la PAU hay un simulacro a la semana.
  const pau = fallbackPlan({ ...request, goal: 'pau', examDate: '2027-01-30' }, TODAY);
  assert.ok(pau.some(s => s.kind === 'simulacro'));
});

test('la propuesta de la IA se valida: días del plan, minutos del día y temas de la lista', () => {
  const output = {
    sesiones: [
      { fecha: '2026-12-15', tipo: 'teoria', tema: 'derivadas', titulo: 'reglas de derivación', minutos: 40 },
      { fecha: '2026-12-15', tipo: 'ejercicios', tema: 'Derivadas', titulo: 'Ejercicios PAU', minutos: 40 },
      { fecha: '2026-12-15', tipo: 'repaso', tema: '', titulo: 'Tercera del día', minutos: 10 },
      { fecha: '2026-12-16', tipo: 'inventado', tema: 'Química', titulo: 'Integrales inmediatas', minutos: 500 },
      { fecha: '2026-12-21', tipo: 'repaso', tema: '', titulo: 'El día del examen no', minutos: 30 },
      { fecha: '2030-01-01', tipo: 'repaso', tema: '', titulo: 'Fuera', minutos: 30 },
      { fecha: '2026-12-17', tipo: 'teoria', tema: 'Integrales', titulo: '', minutos: 30 },
      { fecha: '2026-12-18', tipo: 'repaso', tema: '', titulo: 'Repaso', minutos: 60 },
    ],
  };
  const { sessions, fallback } = normalizePlan(output, request, TODAY);
  assert.equal(fallback, false);
  assert.deepEqual(
    sessions.map(s => [s.date, s.start, s.minutes, s.kind, s.topic, s.title]),
    [
      ['2026-12-15', '17:00', 40, 'teoria', 'Derivadas', 'Reglas de derivación'],
      ['2026-12-15', '17:40', 20, 'ejercicios', 'Derivadas', 'Ejercicios PAU'],
      ['2026-12-16', '17:00', 60, 'ejercicios', '', 'Integrales inmediatas'],
      ['2026-12-18', '17:00', 60, 'repaso', '', 'Repaso'],
    ],
  );
});

test('si la IA no da nada útil, plan de reserva', () => {
  assert.equal(normalizePlan(null, request, TODAY).fallback, true);
  assert.equal(
    normalizePlan({ sesiones: [{ fecha: '2026-12-15', tipo: 'teoria', tema: '', titulo: 'Solo uno', minutos: 60 }] }, request, TODAY).fallback,
    true,
  );
  assert.equal(normalizePlan({ sesiones: 'nada' }, request, TODAY).sessions.length, 6);
});

const session = (id: string, date: string, status = 'pending', minutes = 60, start = '17:00'): SavedSession => ({ id, date, start, minutes, status });

test('sesiones sin hacer: solo las de días pasados', () => {
  const list = [session('a', '2026-12-13'), session('b', '2026-12-14', 'done'), session('c', '2026-12-15')];
  assert.deepEqual(
    missedSessions(list, TODAY).map(s => s.id),
    ['a'],
  );
});

test('reorganizar: lo no hecho pasa a hoy y lo demás se corre, en el mismo orden', () => {
  const list = [session('a', '2026-12-13'), session('b', '2026-12-14', 'done'), session('c', '2026-12-15'), session('d', '2026-12-16')];
  const { moves, overloaded } = replan(list, { ...request, examDate: '2026-12-21' }, TODAY);
  assert.equal(overloaded, 0);
  assert.deepEqual(moves, [
    { id: 'a', date: '2026-12-15', start: '17:00', end: '18:00' },
    { id: 'c', date: '2026-12-16', start: '17:00', end: '18:00' },
    { id: 'd', date: '2026-12-17', start: '17:00', end: '18:00' },
  ]);
});

test('reorganizar: si no cabe antes del examen, se carga algún día y lo avisa', () => {
  const list = [session('a', '2026-12-12'), session('b', '2026-12-13'), session('c', '2026-12-14'), session('d', '2026-12-15')];
  const { moves, overloaded } = replan(list, { ...request, examDate: '2026-12-18' }, TODAY);
  // Quedan 3 días (15, 16 y 17) para 4 sesiones de una hora.
  assert.equal(overloaded, 1);
  const dates = new Map(moves.map(m => [m.id, m.date]));
  assert.equal(dates.get('a'), '2026-12-15');
  assert.ok([...dates.values()].every(d => d >= TODAY && d < '2026-12-18'));
  // Las dos del mismo día, una detrás de otra.
  const twice = moves.filter(m => moves.filter(x => x.date === m.date).length === 2);
  assert.deepEqual(
    twice.map(m => m.start),
    ['17:00', '18:00'],
  );
});

test('reorganizar: lo hecho hoy ocupa su tiempo y el examen pasado no mueve nada', () => {
  const list = [session('a', '2026-12-14'), session('h', '2026-12-15', 'done', 60)];
  const { moves } = replan(list, { ...request, examDate: '2026-12-21' }, TODAY);
  assert.deepEqual(moves, [{ id: 'a', date: '2026-12-16', start: '17:00', end: '18:00' }]);
  assert.deepEqual(replan(list, { ...request, examDate: TODAY }, TODAY), { moves: [], overloaded: 0 });
});

test('reorganizar: si no cabe, reparte en el mismo orden y otra vez no mueve nada', () => {
  // 7 sesiones de una hora (una de ayer sin hacer) y 5 días hasta el examen: dos días llevan dos.
  const list = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, i) => session(id, `2026-12-${14 + i}`));
  const exam = { ...request, examDate: '2026-12-20' };
  const first = replan(list, exam, TODAY);
  assert.equal(first.overloaded, 2);
  const moved = list.map(s => {
    const move = first.moves.find(m => m.id === s.id);
    return move ? { ...s, date: move.date, start: move.start } : s;
  });
  const order = [...moved].sort((x, y) => x.date.localeCompare(y.date) || x.start.localeCompare(y.start)).map(s => s.id);
  assert.deepEqual(order, ['a', 'b', 'c', 'd', 'e', 'f', 'g'], 'en el mismo orden');
  const perDay = new Map<string, number>();
  for (const s of moved) perDay.set(s.date, (perDay.get(s.date) ?? 0) + 1);
  assert.ok(
    [...perDay.values()].every(n => n <= 2),
    'sin cargar un día de más',
  );
  assert.deepEqual(replan(moved, exam, TODAY).moves, []);
});

test('el texto libre del plan: opcional, recortado y con tope', () => {
  assert.equal(request.notes, '');
  assert.equal(planRequestSchema.parse({ ...request, notes: '  solo integrales  ' }).notes, 'solo integrales');
  assert.equal(planRequestSchema.safeParse({ ...request, notes: 'x'.repeat(301) }).success, false);
});

test('ajustes que pide el alumno en el chat del plan: temas de la lista, minutos y descansos válidos; si no cambia nada, null', () => {
  const options = ['Derivadas', 'Integrales', 'Límites y continuidad', 'Matrices'];
  // Temas por su nombre (sin acentos ni mayúsculas), sin repetir y solo de la lista.
  assert.deepEqual(normalizeAdjustments({ temas: ['limites y continuidad', 'Derivadas', 'derivadas', 'Astrología'] }, request, options), {
    topics: ['Límites y continuidad', 'Derivadas'],
  });
  // Minutos: redondeados a 5 y dentro de los límites; descansos: días de la semana, sin repetir, al menos uno libre.
  assert.deepEqual(normalizeAdjustments({ minutos: 1000, descanso: [6, 0, 6, 9] }, request, options), { minutesPerDay: PLAN_LIMITS.maxMinutes, restDays: [0, 6] });
  assert.deepEqual(normalizeAdjustments({ minutos: 47 }, request, options), { minutesPerDay: 45 });
  assert.equal(normalizeAdjustments({ descanso: [0, 1, 2, 3, 4, 5, 6] }, request, options), null);
  // Lo mismo que ya tenía, vacío o sin forma: nada que cambiar.
  assert.equal(normalizeAdjustments({ temas: ['Integrales', 'Derivadas'], minutos: 60, descanso: [] }, request, options), null);
  assert.equal(normalizeAdjustments({ temas: [] }, request, options), null);
  assert.equal(normalizeAdjustments('nada', request, options), null);
  // Sin lista de temas (1.º), los que escriba, con tope.
  assert.deepEqual(normalizeAdjustments({ temas: ['Trigonometría'] }, request, [])?.topics, ['Trigonometría']);
});
