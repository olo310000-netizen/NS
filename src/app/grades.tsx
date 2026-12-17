'use client';
// Sección Notas: vista general (medias, avisos y asignaturas) y vista de cada asignatura.
// En ordenador e iPad todo cabe en la pantalla: lo que no cabe se pagina.
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { CalendarClock, CircleHelp, LayoutTemplate, Plus, Target, TriangleAlert, X } from 'lucide-react';
import type { BachilleratoMean, FirstYear, SecondYearMean, Term } from '../lib/grades-math';
import { MAX_CUSTOM_SUBJECTS, defaultSubjectConfig, firstYearSchema, newCustomSubjectId } from '../lib/grades-schema';
import type { GradesData } from '../lib/grades-schema';
import { summarizeGrades } from '../lib/grades-model';
import type { GradeSubject, GradesSummary } from '../lib/grades-model';
import { MAX_ALERTS, buildAlerts } from '../lib/grades-alerts';
import type { AgendaEntry, AlertKind, GradeAlert } from '../lib/grades-alerts';
import { toneStyle } from './tone';
import { scenarioWithOfficialMean } from '../lib/pau-scenario';
import SubjectView, { NoteDialog } from './grades-subject';
import type { SubjectTab } from './grades-subject';
import { TermMeansChart } from './grades-charts';
import { TemplateImport, TemplateUpdate, outdatedTemplates } from './grades-template';
import {
  Modal,
  Pager,
  ProvisionalTag,
  SAVE_FAILED,
  Tabs,
  Tag,
  TargetText,
  decimalText,
  fitCount,
  formatGrade,
  parseDecimal,
  plural,
  todayIso,
  useElementSize,
  useFitScreen,
  usePages,
} from './grades-ui';
import type { Mutate } from './grades-ui';

type View = 'asignaturas' | 'evolucion';
const COURSES = [
  { id: '1', label: '1.º' },
  { id: '2', label: '2.º' },
] as const;
const VIEWS: { id: View; label: string }[] = [
  { id: 'asignaturas', label: 'Asignaturas' },
  { id: 'evolucion', label: 'Trimestres' },
];

/** Tamaño mínimo de una tarjeta de asignatura y de un aviso en pantallas sin scroll. */
const CARD_WIDTH = 200;
const CARD_HEIGHT = 136;
const CARD_GAP = 12;
const ALERT_WIDTH = 220;

export default function Grades({
  allowed,
  firstAllowed,
  course,
  data,
  busy,
  mutate,
  agenda,
  pauScenario,
}: {
  allowed: string[];
  /** Asignaturas de 1.º elegidas en Ajustes. */
  firstAllowed: string[];
  /** Curso del alumno (Ajustes): es el que se ve al entrar. */
  course: 1 | 2;
  /** undefined: cargando. null: no se han podido leer. */
  data: GradesData | null | undefined;
  busy: boolean;
  mutate: Mutate;
  /** Entradas de la Agenda (para los avisos de exámenes). */
  agenda: readonly AgendaEntry[];
  /** Escenario guardado de la Calculadora PAU. */
  pauScenario: string | null;
}) {
  const fit = useFitScreen();
  const [open, setOpen] = useState<{ id: string; tab: SubjectTab; term?: Term } | null>(null);
  const [view, setView] = useState<View>('asignaturas');
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState('');
  const [noteFor, setNoteFor] = useState<GradeAlert | null>(null);
  // Las notas de 1.º y de 2.º van separadas: se ve un curso cada vez.
  const [shown, setShown] = useState<1 | 2>(course);
  const allowedKey = allowed.join(',');
  const firstKey = firstAllowed.join(',');
  const summary = useMemo(
    () => (data ? summarizeGrades(data, allowedKey.split(','), { course: shown, firstAllowed: firstKey.split(',') }) : null),
    [data, allowedKey, firstKey, shown],
  );
  const today = todayIso();
  const alerts = useMemo(
    () => (summary && data ? buildAlerts({ subjects: summary.subjects, agenda, today, dismissed: data.dismissed }) : []),
    [summary, data, agenda, today],
  );

  if (data === undefined) return <p className="coverage-note">Cargando tus notas…</p>;
  if (!summary || !data) {
    return (
      <section className="panel grades-section">
        <h3>No se han podido cargar tus notas</h3>
        <p>Tus datos no se han cambiado. Recarga la página para intentarlo de nuevo.</p>
      </section>
    );
  }

  function openSubject(id: string, tab: SubjectTab = 'notas', term?: Term) {
    setOpen({ id, tab, term });
    window.scrollTo({ top: 0 });
  }

  const subject = open && summary.subjects.find(item => item.id === open.id);
  if (subject) {
    return (
      <SubjectView
        key={subject.id}
        subject={subject}
        busy={busy}
        mutate={mutate}
        fit={fit}
        onBack={() => setOpen(null)}
        initialTab={open.tab}
        initialTerm={open.term}
      />
    );
  }

  const customCount = summary.subjects.filter(item => item.custom).length;
  const noteSubject = noteFor && summary.subjects.find(item => item.id === noteFor.subject);
  const outdated = outdatedTemplates(data);

  return (
    <section className={'grades grades-screen grades-overview' + (fit ? ' fit' : '')}>
      <div className={'grades-top' + (shown === 1 ? ' first-year' : '')}>
        {shown === 1 ? (
          <FirstYearCard mean={summary.firstMean} />
        ) : (
          <>
            <SecondYearCard second={summary.second} />
            <BachilleratoCard summary={summary} manual={data.firstYear} busy={busy} mutate={mutate} pauScenario={pauScenario} onShowFirst={() => setShown(1)} />
          </>
        )}
        <AlertsPanel
          alerts={alerts}
          busy={busy}
          fit={fit}
          onDismiss={key => void mutate({ action: 'grades_dismiss_alert', key })}
          onNote={setNoteFor}
          onOpen={alert => openSubject(alert.subject, 'necesito', alert.term)}
        />
      </div>

      <div className="grades-toolbar">
        <div className="grades-toolbar-left">
          <Tabs tabs={COURSES} value={String(shown) as '1' | '2'} onChange={value => setShown(value === '1' ? 1 : 2)} label="Curso" />
          <Tabs tabs={VIEWS} value={view} onChange={setView} label="Vista de Notas" />
        </div>
        <div className="grades-toolbar-right">
          {outdated.map(template => (
            <TemplateUpdate key={template.code} code={template.code} name={template.name} busy={busy} mutate={mutate} />
          ))}
          {imported && (
            <span className="grades-notice" role="status">
              {imported}
            </span>
          )}
          <button className="text-button" onClick={() => setImporting(true)}>
            <LayoutTemplate size={15} /> Importar plantilla
          </button>
          {customCount < MAX_CUSTOM_SUBJECTS ? (
            <button className="text-button" onClick={() => setAdding(true)}>
              <Plus size={15} /> Añadir asignatura propia
            </button>
          ) : (
            <span className="grades-hint">Tienes {MAX_CUSTOM_SUBJECTS} asignaturas propias, que es el máximo.</span>
          )}
        </div>
      </div>

      <div
        className={'grades-fill' + (view === 'evolucion' ? ' panel grades-fill-panel' : '')}
        role="tabpanel"
        aria-label={view === 'asignaturas' ? 'Asignaturas' : 'Trimestres'}
      >
        {view === 'asignaturas' ? (
          <SubjectGrid subjects={summary.subjects} fit={fit} onOpen={id => openSubject(id)} />
        ) : (
          <TermMeansChart subjects={summary.subjects} fit={fit} />
        )}
      </div>

      {noteFor?.exam && noteSubject && (
        <NoteDialog
          subject={noteSubject}
          prefill={{ title: noteFor.exam.title, date: noteFor.exam.date, term: noteFor.term, entryId: noteFor.exam.id }}
          busy={busy}
          mutate={mutate}
          onClose={() => setNoteFor(null)}
        />
      )}
      {importing && (
        <Modal title="Importar plantilla de clase" onClose={() => setImporting(false)}>
          <TemplateImport
            allowed={[...allowed, ...firstAllowed]}
            busy={busy}
            mutate={mutate}
            onDone={message => {
              setImporting(false);
              setImported(message);
            }}
          />
        </Modal>
      )}
      {adding && (
        <Modal title="Añadir asignatura propia" onClose={() => setAdding(false)}>
          <AddCustomSubjectForm
            course={shown}
            busy={busy}
            mutate={mutate}
            onCancel={() => setAdding(false)}
            onCreated={id => {
              setAdding(false);
              openSubject(id);
            }}
          />
        </Modal>
      )}
    </section>
  );
}

function FirstYearCard({ mean }: { mean: SecondYearMean }) {
  return (
    <article className="panel grade-stat">
      <span className="eyebrow">MEDIA DE 1.º</span>
      <div className="grade-stat-value">
        <strong>{formatGrade(mean.value)}</strong>
        {mean.value !== null && mean.provisional && <ProvisionalTag />}
      </div>
      <p>{mean.value === null ? 'Añade notas en tus asignaturas de 1.º para ver tu media.' : `Media de ${plural(mean.count, 'asignatura', 'asignaturas')} con notas. En 2.º entra sola en la de Bachillerato.`}</p>
    </article>
  );
}

function SecondYearCard({ second }: { second: SecondYearMean }) {
  return (
    <article className="panel grade-stat">
      <span className="eyebrow">MEDIA DE 2.º</span>
      <div className="grade-stat-value">
        <strong>{formatGrade(second.value)}</strong>
        {second.value !== null && second.provisional && <ProvisionalTag />}
      </div>
      <p>{second.value === null ? 'Añade notas en tus asignaturas para ver tu media.' : `Media de ${plural(second.count, 'asignatura', 'asignaturas')} con notas.`}</p>
    </article>
  );
}

function BachilleratoCard({
  summary,
  manual,
  busy,
  mutate,
  pauScenario,
  onShowFirst,
}: {
  summary: GradesSummary;
  /** Media de 1.º escrita a mano (se usa si no hay notas de 1.º). */
  manual: FirstYear;
  busy: boolean;
  mutate: Mutate;
  pauScenario: string | null;
  onShowFirst: () => void;
}) {
  const { bach, second, firstYear } = summary;
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');

  let explanation: string;
  if (firstYear.mean === null) explanation = 'Añade tu media de 1.º (o tus notas de 1.º) para calcularla.';
  else if (second.value === null) explanation = 'Te falta la media de 2.º: añade notas.';
  else if (bach.approximate) explanation = '(1.º + 2.º) / 2. Para la oficial, di cuántas asignaturas tuviste en 1.º.';
  else explanation = `Media de las ${firstYear.subjects! + second.count} asignaturas de los dos cursos.`;

  async function sendToCalculator() {
    if (bach.value === null) return;
    setNotice('');
    if (!(await mutate({ action: 'pau_scenario', value: scenarioWithOfficialMean(pauScenario, bach.value) }))) return setNotice(SAVE_FAILED);
    const caveats = [bach.approximate && 'aproximada', bach.provisional && 'provisional'].filter(Boolean);
    setNotice(
      `Guardada en la Calculadora PAU como media oficial (${formatGrade(bach.value)}).` +
        (caveats.length ? ` Es ${caveats.join(' y ')}: vuelve a pasarla cuando la tengas completa.` : ''),
    );
  }

  return (
    <article className="panel grade-stat">
      <span className="eyebrow">MEDIA DE BACHILLERATO</span>
      <div className="grade-stat-value">
        <strong>{formatGrade(bach.value)}</strong>
        {bach.value !== null && bach.approximate && <Tag title="Calculada como (1.º + 2.º) / 2.">Aproximada</Tag>}
        {bach.value !== null && bach.provisional && <ProvisionalTag />}
      </div>
      <p>{explanation}</p>
      <div className="grade-stat-links">
        {firstYear.auto ? (
          <button className="text-button" onClick={onShowFirst} title="Calculada con tus notas de 1.º">
            1.º: {formatGrade(firstYear.mean)} · Ver notas
          </button>
        ) : (
          <button className="text-button" onClick={() => setEditing(true)}>
            {firstYear.mean === null ? 'Añadir media de 1.º' : `1.º: ${formatGrade(firstYear.mean)} · Cambiar`}
          </button>
        )}
        {bach.value !== null && (
          <button className="text-button" disabled={busy} onClick={() => void sendToCalculator()}>
            Usar en la Calculadora PAU
          </button>
        )}
      </div>
      {notice && (
        <p className="grades-notice" role="status">
          {notice}
        </p>
      )}
      {editing && (
        <Modal title="Media de 1.º de Bachillerato" onClose={() => setEditing(false)}>
          <FirstYearForm firstYear={manual} busy={busy} mutate={mutate} onClose={() => setEditing(false)} />
        </Modal>
      )}
    </article>
  );
}

function FirstYearForm({ firstYear, busy, mutate, onClose }: { firstYear: FirstYear; busy: boolean; mutate: Mutate; onClose: () => void }) {
  const [mean, setMean] = useState(decimalText(firstYear.mean));
  const [subjects, setSubjects] = useState(decimalText(firstYear.subjects));
  const [error, setError] = useState('');

  async function save(value: unknown) {
    const result = firstYearSchema.safeParse(value);
    if (!result.success) return setError(result.error.issues[0].message);
    setError('');
    if (await mutate({ action: 'grades_first_year', value: result.data })) onClose();
    else setError(SAVE_FAILED);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!mean.trim()) return setError('Escribe tu media de 1.º.');
    void save({ mean: parseDecimal(mean), subjects: parseDecimal(subjects) });
  }

  return (
    <form className="grades-form" onSubmit={submit}>
      <div className="form-grid">
        <label>
          Media de 1.º
          <input inputMode="decimal" placeholder="Ej.: 7,85" autoFocus value={mean} onChange={event => setMean(event.target.value)} />
        </label>
        <label>
          Asignaturas de 1.º (opcional)
          <input inputMode="numeric" placeholder="Ej.: 10" value={subjects} onChange={event => setSubjects(event.target.value)} />
        </label>
      </div>
      <p className="grades-hint">Con el número de asignaturas, la media se calcula como la oficial: la de todas las materias de los dos cursos.</p>
      {error && (
        <p className="grades-error" role="alert">
          {error}
        </p>
      )}
      <div className="actions grades-actions">
        {firstYear.mean !== null && (
          <button type="button" className="small" disabled={busy} onClick={() => void save({ mean: null, subjects: null })}>
            Quitar media de 1.º
          </button>
        )}
        <button type="button" className="small" onClick={onClose}>
          Cancelar
        </button>
        <button className="primary" disabled={busy}>
          Guardar
        </button>
      </div>
    </form>
  );
}

const ALERT_ICONS: Record<AlertKind, typeof Target> = {
  examen_cerca: CalendarClock,
  suspenso: TriangleAlert,
  sin_nota: CircleHelp,
  objetivo: Target,
};

function AlertsPanel({
  alerts,
  busy,
  fit,
  onDismiss,
  onNote,
  onOpen,
}: {
  alerts: GradeAlert[];
  busy: boolean;
  fit: boolean;
  onDismiss: (key: string) => void;
  onNote: (alert: GradeAlert) => void;
  onOpen: (alert: GradeAlert) => void;
}) {
  const [ref, size] = useElementSize<HTMLDivElement>();
  const perPage = fit ? fitCount(size.width, ALERT_WIDTH, 10) : MAX_ALERTS;
  const { page, pages, setPage, start, end } = usePages(alerts.length, perPage);

  return (
    <section className="panel grade-alerts" aria-label="Avisos">
      <div className="grade-alerts-head">
        <h3>
          Avisos{alerts.length > 0 && <span className="grade-alerts-count">{alerts.length}</span>}
        </h3>
        <Pager page={page} pages={pages} onChange={setPage} label="Páginas de avisos" />
      </div>
      <div
        className="grade-alerts-list"
        ref={ref}
        style={fit && alerts.length ? { gridTemplateColumns: `repeat(${perPage}, minmax(0, 1fr))` } : undefined}
      >
        {alerts.length ? (
          alerts.slice(start, end).map(alert => {
            const Icon = ALERT_ICONS[alert.kind];
            return (
              <article key={alert.key} className={'grade-alert ' + alert.kind}>
                <Icon size={16} className="grade-alert-icon" aria-hidden="true" />
                <div className="grade-alert-body">
                  <p className="grade-alert-text">{alert.text}</p>
                  {alert.detail && <p className="grade-alert-detail">{alert.detail}</p>}
                  <div className="grade-alert-actions">
                    {alert.kind === 'sin_nota' ? (
                      <button className="small grade-alert-action" disabled={busy} onClick={() => onNote(alert)}>
                        Poner nota
                      </button>
                    ) : (
                      <button className="text-button" onClick={() => onOpen(alert)}>
                        ¿Qué nota necesito?
                      </button>
                    )}
                  </div>
                </div>
                <button
                  className="icon-button grade-alert-dismiss"
                  aria-label="Descartar aviso"
                  title="Descartar"
                  disabled={busy}
                  onClick={() => onDismiss(alert.key)}
                >
                  <X size={15} />
                </button>
              </article>
            );
          })
        ) : (
          <p className="grades-empty">No tienes avisos ahora mismo.</p>
        )}
      </div>
    </section>
  );
}

function SubjectGrid({ subjects, fit, onOpen }: { subjects: GradeSubject[]; fit: boolean; onOpen: (id: string) => void }) {
  const [ref, size] = useElementSize<HTMLDivElement>();
  const columns = fit ? fitCount(size.width, CARD_WIDTH, CARD_GAP) : 2;
  const rows = fit ? fitCount(size.height, CARD_HEIGHT, CARD_GAP) : 4;
  const { page, pages, setPage, start, end } = usePages(subjects.length, columns * rows);

  if (!subjects.length) return <p className="grades-empty">Elige tus asignaturas en Ajustes o añade una propia.</p>;

  return (
    <div className="grade-grid">
      <div className="grade-grid-area" ref={ref}>
        <div
          className="grade-cards"
          style={fit ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` } : undefined}
        >
          {subjects.slice(start, end).map(subject => (
            <SubjectCard key={subject.id} subject={subject} onOpen={() => onOpen(subject.id)} />
          ))}
        </div>
      </div>
      {pages > 1 && (
        <div className="grade-grid-foot">
          <Pager page={page} pages={pages} onChange={setPage} label="Páginas de asignaturas" />
        </div>
      )}
    </div>
  );
}

function SubjectCard({ subject, onOpen }: { subject: GradeSubject; onOpen: () => void }) {
  const { final, hasMarks } = subject.score;
  return (
    <button className="subject-card grade-card tone" style={toneStyle(subject.color)} onClick={onOpen}>
      <strong>{subject.name}</strong>
      {hasMarks ? <span className="grade-card-mark">{formatGrade(final.value)}</span> : <span className="grade-card-mark no-marks">Sin notas</span>}
      <span className="grade-card-meta">
        {final.value !== null && final.provisional && <ProvisionalTag />}
        <TargetText value={final.value} target={subject.config.courseTarget} />
        {!subject.config.countsForMean && <span>No cuenta para la media</span>}
      </span>
    </button>
  );
}

function AddCustomSubjectForm({
  course,
  busy,
  mutate,
  onCancel,
  onCreated,
}: {
  course: 1 | 2;
  busy: boolean;
  mutate: Mutate;
  onCancel: () => void;
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError('Escribe el nombre de la asignatura.');
    const id = newCustomSubjectId();
    if (await mutate({ action: 'grades_save_subject', subject: id, config: defaultSubjectConfig(name.trim(), course) })) onCreated(id);
    else setError(SAVE_FAILED);
  }

  return (
    <form className="grades-form" onSubmit={submit}>
      <label>
        Nombre de la asignatura
        <input value={name} maxLength={60} autoFocus placeholder={course === 1 ? 'Ej.: Anatomía Aplicada, Religión…' : 'Ej.: Latín II, Religión, Psicología…'} onChange={event => setName(event.target.value)} />
      </label>
      <p className="grades-hint">Para optativas de {course}.º que no están en Ajustes. Luego podrás configurar cómo te evalúan.</p>
      {error && (
        <p className="grades-error" role="alert">
          {error}
        </p>
      )}
      <div className="actions grades-actions">
        <button type="button" className="small" onClick={onCancel}>
          Cancelar
        </button>
        <button className="primary" disabled={busy}>
          Añadir asignatura
        </button>
      </div>
    </form>
  );
}
