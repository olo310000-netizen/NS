'use client';
/**
 * Plan de estudio: planes (crear con la IA, vista previa editable, guardar en la Agenda y
 * reorganizar lo que no se ha hecho) y simulacros (simulacro.tsx). API: /api/plan.
 * Sin scroll en ordenador e iPad: las listas se reparten en páginas según el hueco.
 */
import { AlertTriangle, ArrowLeft, CalendarCheck, Check, ClipboardList, Pencil, Plus, RotateCcw, Sparkles, Timer, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PlanEntry, PlanView, Simulacro, SimulacroSummary } from '../lib/study-store';
import { addDays, missedSessions, PLAN_KIND_LABELS, PLAN_KINDS, PLAN_LIMITS, type PlanKind, type PlanSession } from '../lib/study-plan';
import { PAU_DATES } from '../lib/pau-dates';
import { colors, subjects } from '../lib/subjects';
import { apiJson, errorText, postJson } from './api-client';
import { appendDictation, DictateButton } from './ai-dictate';
import { ConfirmButton, Modal, Pager, Tabs, fitCount, useElementSize, useFitScreen, usePages } from './grades-ui';
import { usePauLibrary } from './pau-library';
import { SimulacroForm, SimulacroResult, SimulacroRunner, type SimulacroStart } from './simulacro';
import { toneStyle } from './tone';

export type Overview = {
  plans: PlanView[];
  simulacros: SimulacroSummary[];
  remaining: number;
  limit: number;
  costs: { plan: number; generate: number; correct: number };
  today: string;
};

type PlanRequestInput = {
  goal: 'pau' | 'instituto';
  subject: string;
  topics: string[];
  examDate: string;
  minutesPerDay: number;
  start: string;
  restDays: number[];
  notes?: string;
};

type View = { kind: 'home' } | { kind: 'new' } | { kind: 'plan'; id: string } | { kind: 'simulacro'; simulacro: Simulacro };

const WEEK = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const WEEK_DAYS = [1, 2, 3, 4, 5, 6, 0];
const MINUTES = [30, 45, 60, 90, 120, 150, 180, 240];

export const questions = (n: number) => `${n} ${n === 1 ? 'pregunta' : 'preguntas'}`;
const ADJUSTED: Record<string, string> = { topics: 'los temas', minutesPerDay: 'los minutos al día', restDays: 'los días de descanso' };
/** «He cambiado los temas y los minutos al día.» */
function adjustedText(fields: string[]): string {
  const names = fields.flatMap(field => (ADJUSTED[field] ? [ADJUSTED[field]] : []));
  if (!names.length) return '';
  return `He cambiado ${names.length === 1 ? names[0] : names.slice(0, -1).join(', ') + ' y ' + names.at(-1)}.`;
}
export const shortDate = (iso: string) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
const longDate = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
const localToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
const minutesOf = (s: { start: string; end: string }) =>
  s.start && s.end ? Number(s.end.slice(0, 2)) * 60 + Number(s.end.slice(3)) - Number(s.start.slice(0, 2)) * 60 - Number(s.start.slice(3)) : 0;
const pauDate = (today: string) => PAU_DATES.flatMap(c => c.ordinary.slice(0, 1)).find(d => d > today) ?? addDays(today, 30);

export function StudyPlanScreen({
  signedIn,
  subjectIds,
  course,
  onOpenExercise,
  onAgendaChanged,
}: {
  signedIn: boolean;
  /** Asignaturas del curso del alumno (las de la Agenda). */
  subjectIds: string[];
  course: 1 | 2;
  onOpenExercise: (card: { subject: string; id: string }) => void;
  /** Se ha cambiado algo de la Agenda (sesiones guardadas, movidas o borradas). */
  onAgendaChanged: () => void;
}) {
  const [data, setData] = useState<Overview | null>(null);
  const [view, setView] = useState<View>({ kind: 'home' });
  const [tab, setTab] = useState<'planes' | 'simulacros'>('planes');
  const [error, setError] = useState('');
  const [simForm, setSimForm] = useState<SimulacroStart | null>(null);
  const subjectsOf = subjectIds.filter(id => id !== 'general');

  const load = async () => {
    try {
      setData(await apiJson<Overview>('/api/plan'));
    } catch (e) {
      setError(errorText(e, 'No se ha podido cargar tu plan de estudio.'));
    }
  };
  useEffect(() => {
    if (signedIn) void load();
  }, [signedIn]);

  const openSimulacro = async (id: string) => {
    try {
      const { simulacro } = await apiJson<{ simulacro: Simulacro }>('/api/plan?simulacro=' + encodeURIComponent(id));
      setView({ kind: 'simulacro', simulacro });
    } catch (e) {
      setError(errorText(e));
    }
  };

  const home = () => {
    setView({ kind: 'home' });
    void load();
  };

  if (!signedIn) return <section className="plan-screen panel empty">Inicia sesión para crear tu plan de estudio.</section>;

  let body;
  if (view.kind === 'new')
    body = (
      <PlanWizard
        subjectIds={subjectsOf}
        course={course}
        costs={data?.costs}
        today={data?.today ?? localToday()}
        onCancel={() => setView({ kind: 'home' })}
        onRemaining={remaining => setData(d => (d ? { ...d, remaining } : d))}
        onSaved={plan => {
          onAgendaChanged();
          setData(d => (d ? { ...d, plans: [plan, ...d.plans] } : d));
          setView({ kind: 'plan', id: plan.id });
        }}
      />
    );
  else if (view.kind === 'plan') {
    const plan = data?.plans.find(p => p.id === view.id);
    body = plan ? (
      <PlanDetail
        plan={plan}
        today={data!.today}
        onBack={home}
        onSimulacro={() => setSimForm({ subject: plan.subject, topics: plan.topics, planId: plan.id, notes: plan.notes })}
        onChanged={next => {
          onAgendaChanged();
          setData(d => (d ? { ...d, plans: next ? d.plans.map(p => (p.id === next.id ? next : p)) : d.plans.filter(p => p.id !== plan.id) } : d));
          if (!next) setView({ kind: 'home' });
        }}
        onError={setError}
      />
    ) : null;
  } else if (view.kind === 'simulacro') {
    body =
      view.simulacro.status === 'abierto' ? (
        <SimulacroRunner
          key={view.simulacro.id}
          simulacro={view.simulacro}
          costs={data?.costs}
          onBack={home}
          onFinished={simulacro => setView({ kind: 'simulacro', simulacro })}
        />
      ) : (
        <SimulacroResult
          simulacro={view.simulacro}
          onBack={() => {
            setTab('simulacros');
            home();
          }}
          onOpenExercise={onOpenExercise}
          onDeleted={() => {
            setTab('simulacros');
            home();
          }}
        />
      );
  } else {
    body = (
      <>
        <div className="plan-head">
          <Tabs
            tabs={[
              { id: 'planes', label: 'Planes' },
              { id: 'simulacros', label: 'Simulacros' },
            ]}
            value={tab}
            onChange={setTab}
            label="Plan de estudio"
          />
          <div className="plan-actions">
            <button type="button" className="small" onClick={() => setSimForm({ subject: subjectsOf[0] ?? '', topics: [] })} disabled={!subjectsOf.length}>
              <Timer size={15} /> Simulacro
            </button>
            <button type="button" className="primary" onClick={() => setView({ kind: 'new' })} disabled={!subjectsOf.length}>
              <Plus size={16} /> Nuevo plan
            </button>
          </div>
        </div>
        {!data ? (
          <p className="plan-loading" aria-busy="true">
            Cargando…
          </p>
        ) : tab === 'planes' ? (
          <PlanList plans={data.plans} today={data.today} onOpen={id => setView({ kind: 'plan', id })} onNew={() => setView({ kind: 'new' })} />
        ) : (
          <SimulacroHistory list={data.simulacros} onOpen={openSimulacro} onNew={() => setSimForm({ subject: subjectsOf[0] ?? '', topics: [] })} />
        )}
      </>
    );
  }

  return (
    <section className="plan-screen">
      {error && (
        <p className="banner error" role="alert">
          {error}
          <button type="button" className="text-button" onClick={() => setError('')}>
            Cerrar
          </button>
        </p>
      )}
      {body}
      {simForm && (
        <SimulacroForm
          start={simForm}
          subjectIds={subjectsOf}
          course={course}
          costs={data?.costs}
          remaining={data?.remaining ?? null}
          onClose={() => setSimForm(null)}
          onCreated={simulacro => {
            setSimForm(null);
            setView({ kind: 'simulacro', simulacro });
          }}
        />
      )}
    </section>
  );
}

// ---------- Lista de planes ----------

function planStats(plan: PlanView, today: string) {
  const done = plan.sessions.filter(s => s.status === 'done').length;
  const missed = missedSessions(
    plan.sessions.map(s => ({ ...s, minutes: minutesOf(s) })),
    today,
  ).length;
  const next = plan.sessions.find(s => s.status !== 'done' && s.date >= today);
  return { done, total: plan.sessions.length, missed, next };
}

function PlanList({ plans, today, onOpen, onNew }: { plans: PlanView[]; today: string; onOpen: (id: string) => void; onNew: () => void }) {
  const fit = useFitScreen();
  const [ref, size] = useElementSize<HTMLDivElement>();
  const columns = size.width > 900 ? 3 : size.width > 560 ? 2 : 1;
  const rows = fit ? fitCount(size.height, 150, 14) : 99;
  const { page, pages, setPage, start, end } = usePages(plans.length, rows * columns);
  if (!plans.length)
    return (
      <div className="plan-empty panel">
        <ClipboardList size={30} />
        <h3>Organiza tu estudio hasta el examen</h3>
        <p>Elige asignatura, temas y fecha: la IA reparte las sesiones en tu agenda.</p>
        <button type="button" className="primary" onClick={onNew}>
          <Plus size={16} /> Crear un plan
        </button>
      </div>
    );
  return (
    <div className="plan-fill">
      <div ref={ref} className="plan-cards" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {plans.slice(start, end).map(plan => {
          const { done, total, missed, next } = planStats(plan, today);
          return (
            <button key={plan.id} type="button" className="panel plan-card" onClick={() => onOpen(plan.id)}>
              <span className="plan-card-top">
                <span className="tone plan-subject" style={toneStyle(colors[plan.subject])}>
                  {subjects[plan.subject] ?? plan.subject}
                </span>
                {missed > 0 && (
                  <span className="plan-missed">
                    <AlertTriangle size={13} /> {missed} sin hacer
                  </span>
                )}
              </span>
              <strong>
                {plan.goal === 'pau' ? 'PAU' : 'Examen'} · {longDate(plan.examDate)}
              </strong>
              <span className="plan-progress" aria-label={`${done} de ${total} sesiones hechas`}>
                <i style={{ width: total ? `${(done / total) * 100}%` : 0 }} />
              </span>
              <small>
                {done} de {total} sesiones
                {next ? ` · ${next.date === today ? 'hoy' : shortDate(next.date)}: ${next.title}` : ''}
              </small>
            </button>
          );
        })}
      </div>
      <Pager page={page} pages={pages} onChange={setPage} label="Planes" />
    </div>
  );
}

// ---------- Detalle de un plan ----------

function KindTag({ kind }: { kind: PlanKind | null }) {
  if (!kind) return null;
  return <span className={'plan-kind ' + kind}>{PLAN_KIND_LABELS[kind]}</span>;
}

function SessionRows({ sessions, today, render }: { sessions: { date: string }[]; today: string; render: (start: number, end: number) => ReactNode }) {
  const fit = useFitScreen();
  const [ref, size] = useElementSize<HTMLDivElement>();
  const perPage = fit ? fitCount(size.height, 52, 6) : 999;
  // Al abrir, la página de hoy.
  const first = Math.max(
    0,
    sessions.findIndex(s => s.date >= today),
  );
  const { page, pages, setPage, start, end } = usePages(sessions.length, perPage);
  const [placed, setPlaced] = useState(false);
  useEffect(() => {
    if (placed || !size.height) return;
    setPlaced(true);
    setPage(Math.floor(first / Math.max(1, perPage)));
  }, [size.height]);
  return (
    <div className="plan-fill">
      <div ref={ref} className="plan-rows">
        {render(start, end)}
      </div>
      <Pager page={page} pages={pages} onChange={setPage} label="Sesiones" />
    </div>
  );
}

function PlanDetail({
  plan,
  today,
  onBack,
  onSimulacro,
  onChanged,
  onError,
}: {
  plan: PlanView;
  today: string;
  onBack: () => void;
  onSimulacro: () => void;
  onChanged: (plan: PlanView | null) => void;
  onError: (text: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const { done, total, missed } = planStats(plan, today);
  const reorganize = async () => {
    setBusy(true);
    try {
      const result = await postJson<{ plan: PlanView; moved: number; overloaded: number }>('/api/plan', { action: 'replan', id: plan.id });
      onChanged(result.plan);
      setNote(
        result.overloaded
          ? `Listo. No cabía todo: ${result.overloaded === 1 ? 'un día lleva' : result.overloaded + ' días llevan'} más tiempo del que pusiste.`
          : 'Listo: lo que quedaba está repartido desde hoy.',
      );
    } catch (e) {
      onError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="plan-detail panel">
      <header className="plan-detail-head">
        <button type="button" className="icon" aria-label="Volver" onClick={onBack}>
          <ArrowLeft size={17} />
        </button>
        <div>
          <h2>
            <span className="tone plan-subject" style={toneStyle(colors[plan.subject])}>
              {subjects[plan.subject] ?? plan.subject}
            </span>
            {plan.goal === 'pau' ? 'PAU' : 'Examen'} · {longDate(plan.examDate)}
          </h2>
          <p>
            {done} de {total} sesiones hechas
            {plan.topics.length ? ' · ' + plan.topics.join(', ') : ''}
            {plan.notes ? ' · «' + plan.notes + '»' : ''}
          </p>
        </div>
        <div className="plan-actions">
          <button type="button" className="small" onClick={onSimulacro}>
            <Timer size={15} /> Simulacro
          </button>
          <ConfirmButton
            label="Borrar plan"
            question="¿Borrar el plan? Se quitan de la agenda las sesiones sin hacer."
            disabled={busy}
            onConfirm={async () => {
              try {
                await postJson('/api/plan', { action: 'delete', id: plan.id });
                onChanged(null);
              } catch (e) {
                onError(errorText(e));
              }
            }}
          />
        </div>
      </header>
      {missed > 0 && (
        <div className="plan-banner">
          <AlertTriangle size={16} />
          <span>{missed === 1 ? 'Hay 1 sesión sin hacer' : `Hay ${missed} sesiones sin hacer`} de días que ya han pasado.</span>
          <button type="button" className="primary" disabled={busy} onClick={() => void reorganize()}>
            <RotateCcw size={15} /> Reorganizar
          </button>
        </div>
      )}
      {note && !missed && (
        <p className="plan-note" role="status">
          <CalendarCheck size={15} /> {note}
        </p>
      )}
      <SessionRows
        sessions={plan.sessions}
        today={today}
        render={(start, end) => plan.sessions.slice(start, end).map(session => <SessionRow key={session.id} session={session} today={today} />)}
      />
    </div>
  );
}

function SessionRow({ session, today }: { session: PlanEntry; today: string }) {
  const state = session.status === 'done' ? 'done' : session.date < today ? 'missed' : session.date === today ? 'today' : '';
  return (
    <div className={'plan-row ' + state}>
      <span className="plan-date">{session.date === today ? 'Hoy' : shortDate(session.date)}</span>
      <span className="plan-time">{session.start}</span>
      <span className="plan-title">{session.title}</span>
      <KindTag kind={session.kind} />
      <span className="plan-state" aria-label={state === 'done' ? 'Hecha' : state === 'missed' ? 'Sin hacer' : 'Pendiente'}>
        {state === 'done' ? <Check size={15} /> : state === 'missed' ? <AlertTriangle size={14} /> : null}
      </span>
    </div>
  );
}

// ---------- Crear un plan ----------

function TopicPicker({ subject, course, value, onChange }: { subject: string; course: 1 | 2; value: string[]; onChange: (topics: string[]) => void }) {
  const library = usePauLibrary(course === 2 ? subject : '', () => {});
  const [typed, setTyped] = useState('');
  const options = useMemo(() => (course === 2 ? library.topics.filter(t => !/fuera del temario/i.test(t)) : []), [library.topics, course]);
  const toggle = (topic: string) =>
    onChange(value.includes(topic) ? value.filter(t => t !== topic) : value.length < PLAN_LIMITS.maxTopics ? [...value, topic] : value);
  const add = () => {
    const topic = typed.trim().slice(0, 80);
    if (topic && !value.includes(topic) && value.length < PLAN_LIMITS.maxTopics) onChange([...value, topic]);
    setTyped('');
  };
  return (
    <div className="plan-topics">
      <span className="plan-label">Temas {value.length ? `· ${value.length}` : '(si no eliges, todos)'}</span>
      <div className="plan-chips">
        {options.map(topic => (
          <button
            key={topic}
            type="button"
            aria-pressed={value.includes(topic)}
            className={value.includes(topic) ? 'chip on' : 'chip'}
            onClick={() => toggle(topic)}
          >
            {topic}
          </button>
        ))}
        {value
          .filter(topic => !options.includes(topic))
          .map(topic => (
            <button key={topic} type="button" className="chip on" onClick={() => toggle(topic)} aria-label={'Quitar ' + topic}>
              {topic} <X size={12} />
            </button>
          ))}
        {!options.length && (
          <span className="plan-typed">
            <input
              value={typed}
              maxLength={80}
              placeholder="Escribe un tema y pulsa Intro"
              onChange={event => setTyped(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  add();
                }
              }}
            />
            <button type="button" className="small" onClick={add} disabled={!typed.trim()}>
              Añadir
            </button>
          </span>
        )}
      </div>
    </div>
  );
}

type Proposal = { sessions: PlanSession[]; fallback: boolean; limit?: string };

function PlanWizard({
  subjectIds,
  course,
  costs,
  today,
  onCancel,
  onSaved,
  onRemaining,
}: {
  subjectIds: string[];
  course: 1 | 2;
  costs?: Overview['costs'];
  today: string;
  onCancel: () => void;
  onSaved: (plan: PlanView) => void;
  onRemaining: (remaining: number) => void;
}) {
  const [request, setRequest] = useState<PlanRequestInput>(() => ({
    goal: course === 2 ? 'pau' : 'instituto',
    subject: subjectIds[0] ?? '',
    topics: [],
    examDate: course === 2 ? pauDate(today) : addDays(today, 14),
    minutesPerDay: 90,
    start: '17:00',
    restDays: [6],
    notes: '',
  }));
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [adjusted, setAdjusted] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [changes, setChanges] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const set = (patch: Partial<PlanRequestInput>) => setRequest(r => ({ ...r, ...patch }));
  const cost = costs ? ` · ${questions(costs.plan)}` : '';

  const propose = async (withChanges = false) => {
    setBusy(true);
    setError('');
    try {
      const body: Record<string, unknown> = { action: 'propose', request };
      if (withChanges && proposal) Object.assign(body, { changes, previous: proposal.sessions.map(s => ({ date: s.date, title: s.title })) });
      const result = await postJson<Proposal & { remaining?: number; request?: PlanRequestInput; adjusted?: string[] }>('/api/plan', body);
      if (typeof result.remaining === 'number') onRemaining(result.remaining);
      // La IA ha cambiado temas, minutos o descansos: el plan que se guarda va con ellos.
      if (result.request) setRequest(r => ({ ...r, ...result.request }));
      setAdjusted(result.adjusted?.length ? adjustedText(result.adjusted) : '');
      setProposal(result);
      setChanges('');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!proposal) return;
    setBusy(true);
    setError('');
    try {
      const { plan } = await postJson<{ plan: PlanView }>('/api/plan', { action: 'save', request, sessions: proposal.sessions });
      onSaved(plan);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  if (proposal) {
    const total = proposal.sessions.reduce((sum, s) => sum + s.minutes, 0);
    return (
      <div className="plan-detail panel">
        <header className="plan-detail-head">
          <button type="button" className="icon" aria-label="Volver" onClick={() => setProposal(null)} disabled={busy}>
            <ArrowLeft size={17} />
          </button>
          <div>
            <h2>Tu plan · {subjects[request.subject]}</h2>
            <p>
              {proposal.sessions.length} sesiones · {Math.round(total / 60)} h · examen el {longDate(request.examDate)}
            </p>
          </div>
          <div className="plan-actions">
            <button type="button" className="primary" disabled={busy || !proposal.sessions.length} onClick={() => void save()}>
              <CalendarCheck size={16} /> Guardar en la agenda
            </button>
          </div>
        </header>
        {(proposal.fallback || error || adjusted) && (
          <p className={'plan-note' + (error ? ' error' : '')} role="status">
            {error || proposal.limit || (proposal.fallback ? 'La IA no ha podido proponerlo: este es un plan básico. Puedes cambiarlo antes de guardarlo.' : adjusted)}
          </p>
        )}
        <SessionRows
          sessions={proposal.sessions}
          today={today}
          render={(start, end) =>
            proposal.sessions.slice(start, end).map((session, i) => (
              <div key={start + i} className="plan-row">
                <span className="plan-date">{session.date === today ? 'Hoy' : shortDate(session.date)}</span>
                <span className="plan-time">{session.start}</span>
                <span className="plan-title">{session.title}</span>
                <KindTag kind={session.kind} />
                <span className="plan-row-tools">
                  <button type="button" className="icon-button" aria-label={'Cambiar ' + session.title} onClick={() => setEditing(start + i)}>
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={'Quitar ' + session.title}
                    onClick={() => setProposal(p => (p ? { ...p, sessions: p.sessions.filter((_, n) => n !== start + i) } : p))}
                  >
                    <X size={14} />
                  </button>
                </span>
              </div>
            ))
          }
        />
        <form
          className="plan-changes"
          onSubmit={event => {
            event.preventDefault();
            if (changes.trim()) void propose(true);
          }}
        >
          <textarea
            rows={1}
            value={changes}
            maxLength={500}
            placeholder="¿Algo que cambiar? Temas, ritmo, simulacros… Por ejemplo: «los viernes, simulacro»"
            onChange={event => setChanges(event.target.value)}
          />
          <DictateButton
            disabled={busy}
            onText={text => setChanges(c => appendDictation(c, text).slice(0, 500))}
            onError={setError}
            onRemaining={onRemaining}
          />
          <button type="submit" className="small" disabled={busy || !changes.trim()}>
            <Sparkles size={14} /> {busy ? 'Pensando (hasta 1 min)…' : 'Pedir cambios' + cost}
          </button>
        </form>
        {editing !== null && proposal.sessions[editing] && (
          <SessionEditor
            session={proposal.sessions[editing]}
            min={today}
            max={addDays(request.examDate, -1)}
            onClose={() => setEditing(null)}
            onSave={next => {
              setProposal(p =>
                p
                  ? {
                      ...p,
                      sessions: p.sessions
                        .map((s, n) => (n === editing ? next : s))
                        .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)),
                    }
                  : p,
              );
              setEditing(null);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <form
      className="plan-detail panel plan-form"
      onSubmit={event => {
        event.preventDefault();
        void propose();
      }}
    >
      <header className="plan-detail-head">
        <button type="button" className="icon" aria-label="Volver" onClick={onCancel}>
          <ArrowLeft size={17} />
        </button>
        <div>
          <h2>Nuevo plan</h2>
          <p>La IA te propone las sesiones; las revisas antes de guardarlas.</p>
        </div>
      </header>
      {error && (
        <p className="plan-note error" role="alert">
          {error}
        </p>
      )}
      <div className="plan-form-body">
        <div className="plan-form-grid">
          {course === 2 && (
            <div className="plan-field">
              <span className="plan-label">Objetivo</span>
              <div className="segmented">
                {(
                  [
                    ['pau', 'PAU'],
                    ['instituto', 'Examen del instituto'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={request.goal === id ? 'selected' : ''}
                    aria-pressed={request.goal === id}
                    onClick={() => set({ goal: id, examDate: id === 'pau' ? pauDate(today) : addDays(today, 14) })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <label className="plan-field">
            <span className="plan-label">Asignatura</span>
            <select value={request.subject} onChange={event => set({ subject: event.target.value, topics: [] })}>
              {subjectIds.map(id => (
                <option key={id} value={id}>
                  {subjects[id] ?? id}
                </option>
              ))}
            </select>
          </label>
          <label className="plan-field">
            <span className="plan-label">Fecha del examen</span>
            <input type="date" required min={addDays(today, 1)} value={request.examDate} onChange={event => set({ examDate: event.target.value })} />
          </label>
          <label className="plan-field">
            <span className="plan-label">Al día</span>
            <select value={request.minutesPerDay} onChange={event => set({ minutesPerDay: Number(event.target.value) })}>
              {MINUTES.map(m => (
                <option key={m} value={m}>
                  {m < 60 ? `${m} min` : `${m / 60} h`.replace('.5', ',5')}
                </option>
              ))}
            </select>
          </label>
          <label className="plan-field">
            <span className="plan-label">Empiezo a las</span>
            <input type="time" required value={request.start} onChange={event => set({ start: event.target.value || '17:00' })} />
          </label>
          <div className="plan-field">
            <span className="plan-label">Días de descanso</span>
            <div className="plan-week" role="group" aria-label="Días de descanso">
              {WEEK.map((label, i) => {
                const day = WEEK_DAYS[i];
                const on = request.restDays.includes(day);
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={on}
                    className={on ? 'on' : ''}
                    onClick={() =>
                      set({
                        restDays: on ? request.restDays.filter(d => d !== day) : request.restDays.length < 6 ? [...request.restDays, day] : request.restDays,
                      })
                    }
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <TopicPicker subject={request.subject} course={course} value={request.topics} onChange={topics => set({ topics })} />
        <label className="plan-field plan-notes">
          <span className="plan-label">Especifica (opcional)</span>
          <textarea
            rows={2}
            maxLength={PLAN_LIMITS.notesChars}
            value={request.notes ?? ''}
            placeholder="Por ejemplo: «solo integrales indefinidas, por partes y cambio de variable» o «un simulacro cada sábado»"
            onChange={event => set({ notes: event.target.value })}
          />
        </label>
      </div>
      <footer className="plan-form-foot">
        {busy ? (
          <small>Puede tardar un minuto.</small>
        ) : (
          request.examDate > addDays(today, PLAN_LIMITS.maxDays) && (
            <small>El plan cubre las próximas {PLAN_LIMITS.maxDays / 7} semanas; después puedes hacer otro.</small>
          )
        )}
        <button type="submit" className="primary" disabled={busy || !request.subject}>
          <Sparkles size={16} /> {busy ? 'Preparando el plan…' : 'Proponer plan' + cost}
        </button>
      </footer>
    </form>
  );
}

function SessionEditor({
  session,
  min,
  max,
  onClose,
  onSave,
}: {
  session: PlanSession;
  min: string;
  max: string;
  onClose: () => void;
  onSave: (session: PlanSession) => void;
}) {
  const [draft, setDraft] = useState(session);
  const set = (patch: Partial<PlanSession>) => setDraft(d => ({ ...d, ...patch }));
  return (
    <Modal title="Cambiar sesión" onClose={onClose}>
      <form
        className="grades-form"
        onSubmit={event => {
          event.preventDefault();
          if (draft.title.trim()) onSave({ ...draft, title: draft.title.trim() });
        }}
      >
        <label>
          Qué
          <input value={draft.title} maxLength={PLAN_LIMITS.titleChars} required onChange={event => set({ title: event.target.value })} />
        </label>
        <div className="form-grid">
          <label>
            Día
            <input type="date" required min={min} max={max} value={draft.date} onChange={event => set({ date: event.target.value })} />
          </label>
          <label>
            Hora
            <input type="time" required value={draft.start} onChange={event => set({ start: event.target.value })} />
          </label>
          <label>
            Minutos
            <input
              type="number"
              min={10}
              max={PLAN_LIMITS.maxMinutes}
              step={5}
              required
              value={draft.minutes}
              onChange={event => set({ minutes: Math.max(10, Math.min(PLAN_LIMITS.maxMinutes, Number(event.target.value) || 10)) })}
            />
          </label>
          <label>
            Tipo
            <select value={draft.kind} onChange={event => set({ kind: event.target.value as PlanKind })}>
              {PLAN_KINDS.map(kind => (
                <option key={kind} value={kind}>
                  {PLAN_KIND_LABELS[kind]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="actions">
          <button type="button" className="small" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="primary">
            Hecho
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------- Historial de simulacros ----------

function SimulacroHistory({ list, onOpen, onNew }: { list: SimulacroSummary[]; onOpen: (id: string) => void; onNew: () => void }) {
  const fit = useFitScreen();
  const [ref, size] = useElementSize<HTMLDivElement>();
  const perPage = fit ? fitCount(size.height, 58, 8) : 999;
  const { page, pages, setPage, start, end } = usePages(list.length, perPage);
  if (!list.length)
    return (
      <div className="plan-empty panel">
        <Timer size={30} />
        <h3>Ponte a prueba</h3>
        <p>Con ejercicios reales de la PAU o generados por la IA, con cronómetro y corrección.</p>
        <button type="button" className="primary" onClick={onNew}>
          <Plus size={16} /> Hacer un simulacro
        </button>
      </div>
    );
  return (
    <div className="plan-fill">
      <div ref={ref} className="plan-rows sim-history">
        {list.slice(start, end).map(s => (
          <button key={s.id} type="button" className="plan-row sim-row" onClick={() => onOpen(s.id)}>
            <span className="tone plan-subject" style={toneStyle(colors[s.subject])}>
              {subjects[s.subject] ?? s.subject}
            </span>
            <span className="plan-title">
              {s.origin === 'ia' ? `Generado por IA · nivel ${s.level}` : 'Exámenes reales'} · {s.count} {s.count === 1 ? 'ejercicio' : 'ejercicios'}
              <small>{shortDate(s.createdAt.slice(0, 10))}</small>
            </span>
            <span className={'sim-score' + (s.status === 'corregido' ? '' : ' open')}>
              {s.status === 'corregido' ? String(s.score ?? 0).replace('.', ',') : 'Sin terminar'}
            </span>
          </button>
        ))}
      </div>
      <Pager page={page} pages={pages} onChange={setPage} label="Simulacros" />
    </div>
  );
}
