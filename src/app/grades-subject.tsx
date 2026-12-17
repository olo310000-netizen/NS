// Vista de una asignatura en Notas: pestañas de notas por trimestre, evolución,
// "¿Qué nota necesito?" y recuperaciones. Los formularios se abren en ventanas.
import { useId, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { ArrowLeft, Plus, Settings2 } from 'lucide-react';
import { TERMS, mainCategory, neededForCourse, neededForTerm } from '../lib/grades-math';
import type { CriterionScore, NeededMark, TestDef, Term } from '../lib/grades-math';
import { gradeItemSchema } from '../lib/grades-schema';
import type { GradeItem } from '../lib/grades-schema';
import type { GradeSubject } from '../lib/grades-model';
import { termForDate } from '../lib/grades-alerts';
import SubjectConfigForm from './grades-config';
import { EvolutionChart } from './grades-charts';
import {
  ConfirmButton,
  FieldLabel,
  Modal,
  parseCriteria,
  testSummary,
  POLICY_TEXT,
  Pager,
  ProvisionalTag,
  SAVE_FAILED,
  TERM_NAMES,
  Tabs,
  TargetText,
  decimalText,
  fitCount,
  formatDate,
  formatGrade,
  formatNeeded,
  formatNumber,
  parseDecimal,
  plural,
  todayIso,
  useElementSize,
  usePages,
} from './grades-ui';
import type { Mutate } from './grades-ui';

export type SubjectTab = 'notas' | 'evolucion' | 'necesito' | 'recuperaciones';

const SUBJECT_TABS: { id: SubjectTab; label: string }[] = [
  { id: 'notas', label: 'Notas' },
  { id: 'evolucion', label: 'Evolución' },
  { id: 'necesito', label: '¿Qué nota necesito?' },
  { id: 'recuperaciones', label: 'Recuperaciones' },
];

/** Alto de una fila de la lista de notas en pantallas sin scroll (tiene que coincidir con grades.css). */
const ROW_HEIGHT = 54;
const ROW_GAP = 6;

/** Al abrir una asignatura se ve el último trimestre con notas. */
function latestTermWithNotes(subject: GradeSubject): Term {
  const terms = subject.items.filter(item => item.kind === 'nota').map(item => item.term);
  return Math.max(1, ...terms) as Term;
}

function modeText(subject: GradeSubject): string {
  const { mode, termWeights, method } = subject.config;
  const how = method === 'criterios' ? 'Por criterios. ' : '';
  return how + finalText(mode, termWeights);
}

function finalText(mode: GradeSubject['config']['mode'], termWeights: readonly number[]): string {
  if (mode === 'continua') return 'Evaluación continua: todas las notas del curso juntas.';
  const equal = termWeights.every(weight => weight === termWeights[0]);
  return equal
    ? 'Nota final: media de los tres trimestres.'
    : `Nota final: media de los trimestres con pesos ${termWeights.map(formatNumber).join(', ')}.`;
}

export default function SubjectView({
  subject,
  busy,
  mutate,
  fit,
  onBack,
  initialTab = 'notas',
  initialTerm,
}: {
  subject: GradeSubject;
  busy: boolean;
  mutate: Mutate;
  fit: boolean;
  onBack: () => void;
  initialTab?: SubjectTab;
  initialTerm?: Term;
}) {
  const [tab, setTab] = useState<SubjectTab>(initialTab);
  const [term, setTerm] = useState<Term>(() => initialTerm ?? latestTermWithNotes(subject));
  const [configuring, setConfiguring] = useState(false);
  const { config, score } = subject;

  return (
    <section className={'grades grades-screen grades-subject' + (fit ? ' fit' : '')}>
      <header className="panel grade-subject-head" style={{ '--subject': subject.color } as CSSProperties}>
        <button className="text-button grade-back" onClick={onBack}>
          <ArrowLeft size={15} /> Asignaturas
        </button>
        <div className="grade-subject-title">
          <h2>{subject.name}</h2>
          <p>
            {modeText(subject)}
            {score.final.retake !== null && ` Con la recuperación final: antes ${formatGrade(score.final.beforeRetake)}.`}
            {!config.countsForMean && ' No cuenta para la media.'}
          </p>
        </div>
        <div className="grade-subject-final">
          <span className="eyebrow">NOTA FINAL</span>
          <div className="grade-stat-value">
            <strong>{formatGrade(score.final.value)}</strong>
            {score.final.value !== null && score.final.provisional && <ProvisionalTag />}
          </div>
          <TargetText value={score.final.value} target={config.courseTarget} />
        </div>
        {!configuring && (
          <button className="small grade-config-button" onClick={() => setConfiguring(true)}>
            <Settings2 size={14} /> Configurar
          </button>
        )}
      </header>

      {configuring ? (
        <SubjectConfigForm subject={subject} busy={busy} mutate={mutate} fit={fit} onClose={() => setConfiguring(false)} />
      ) : (
        <>
          <div className="grades-toolbar">
            <Tabs tabs={SUBJECT_TABS} value={tab} onChange={setTab} label={`Apartados de ${subject.name}`} />
          </div>
          <div className="grades-fill" role="tabpanel" aria-label={SUBJECT_TABS.find(item => item.id === tab)?.label}>
            {tab === 'notas' && <NotesTab subject={subject} busy={busy} mutate={mutate} fit={fit} term={term} onTerm={setTerm} />}
            {tab === 'evolucion' && <EvolutionChart subject={subject} fit={fit} />}
            {tab === 'necesito' && <NeededSimulator key={subject.id} subject={subject} initialTerm={initialTerm ?? termForDate(todayIso())} />}
            {tab === 'recuperaciones' && <RetakesTab subject={subject} busy={busy} mutate={mutate} />}
          </div>
        </>
      )}
    </section>
  );
}

function CategoryMeans({ means, label }: { means: GradeSubject['score']['courseCategories']; label?: string }) {
  return (
    <div className="category-means" aria-label={label}>
      {label && <span className="category-means-label">{label}</span>}
      {means.map(({ category, mean, count }) => (
        <div className="category-mean" key={category.id}>
          <span>
            {category.name} · {formatNumber(category.percent)} %
          </span>
          <strong>{formatGrade(mean)}</strong>
          <small>{count ? plural(count, 'nota', 'notas') : 'Sin notas'}</small>
        </div>
      ))}
    </div>
  );
}

const CRITERIA_SHOWN = 8;

/** Por criterios: la nota de cada criterio (los primeros; el resto, en una ventana). */
function CriteriaMeans({ criteria, label }: { criteria: CriterionScore[]; label?: string }) {
  const [all, setAll] = useState(false);
  if (!criteria.length) {
    return <p className="grades-hint criteria-empty">{label ? `${label}: sin criterios con nota.` : 'Aún no hay criterios con nota en este trimestre.'}</p>;
  }
  const item = (criterion: CriterionScore) => (
    <div className="criterion-mean" key={criterion.id} title={plural(criterion.count, 'prueba', 'pruebas')}>
      <span>{criterion.id}</span>
      <strong>{formatGrade(criterion.mean)}</strong>
    </div>
  );
  return (
    <div className="criteria-means" aria-label={label ?? 'Nota de cada criterio'}>
      {label && <span className="category-means-label">{label}</span>}
      {criteria.slice(0, CRITERIA_SHOWN).map(item)}
      {criteria.length > CRITERIA_SHOWN && (
        <button type="button" className="text-button" onClick={() => setAll(true)}>
          Ver los {criteria.length}
        </button>
      )}
      {all && (
        <Modal title="Nota de cada criterio" onClose={() => setAll(false)}>
          <div className="criteria-grid">{criteria.map(item)}</div>
          <p className="grades-hint">Cada criterio es la media de las pruebas donde sale. La nota es la media de todos, con el mismo peso.</p>
        </Modal>
      )}
    </div>
  );
}

function NotesTab({
  subject,
  busy,
  mutate,
  fit,
  term,
  onTerm,
}: {
  subject: GradeSubject;
  busy: boolean;
  mutate: Mutate;
  fit: boolean;
  term: Term;
  onTerm: (term: Term) => void;
}) {
  const [listRef, listSize] = useElementSize<HTMLDivElement>();
  const [dialog, setDialog] = useState<{ item?: GradeItem } | null>(null);
  const { config, score } = subject;
  const current = score.terms[term - 1];
  const notes = subject.items
    .filter(item => item.kind === 'nota' && item.term === term)
    .sort((a, b) => b.date.localeCompare(a.date));
  const perPage = fit ? fitCount(listSize.height, ROW_HEIGHT, ROW_GAP) : 8;
  const { page, pages, setPage, start, end } = usePages(notes.length, perPage);
  const categoryName = (id: string) => config.categories.find(category => category.id === id)?.name ?? 'Sin categoría';
  const byCriteria = config.method === 'criterios';

  /** Debajo del título: de qué prueba es y cómo cuenta. */
  function detail(item: GradeItem): string {
    const test = config.tests.find(candidate => candidate.id === item.test);
    if (test?.special === 'subida') return `Subida: ${(item.criteria.length ? item.criteria : test.criteria).join(', ')}`;
    if (test?.special === 'lectura') return 'Lectura: bonus';
    if (test?.special === 'no_cuenta') return 'No cuenta';
    if (!byCriteria) return categoryName(item.category);
    if (test) return test.name === item.title ? plural(test.criteria.length, 'criterio', 'criterios') : test.name;
    if (item.criteria.length) return `Criterios: ${item.criteria.join(', ')}`;
    return 'Sin prueba: no cuenta';
  }

  return (
    <div className="grade-tab">
      <div className="segmented term-tabs" role="tablist" aria-label="Trimestres">
        {TERMS.map(t => (
          <button
            key={t}
            role="tab"
            aria-selected={t === term}
            className={t === term ? 'selected' : ''}
            onClick={() => {
              onTerm(t);
              setPage(0);
            }}
          >
            <span>{TERM_NAMES[t]}</span>
            <b>{formatGrade(score.terms[t - 1].value)}</b>
          </button>
        ))}
      </div>

      <div className="term-summary">
        <strong>
          {TERM_NAMES[term]}: {formatGrade(current.value)}
        </strong>
        {current.value !== null && current.provisional && <ProvisionalTag />}
        <TargetText value={current.value} target={config.termTarget} />
        {current.bonus > 0 && <span className="grades-hint">Con +{formatGrade(current.bonus)} de lectura.</span>}
        {current.retake !== null && (
          <span className="grades-hint">
            Con recuperación: tenías {formatGrade(current.beforeRetake)} y sacaste {formatGrade(current.retake)}.
            {config.mode === 'continua' && ' En evaluación continua no cambia la nota final.'}
          </span>
        )}
      </div>

      {byCriteria ? <CriteriaMeans key={term} criteria={current.criteria} /> : <CategoryMeans means={current.categories} />}
      {config.mode === 'continua' &&
        (byCriteria ? (
          <CriteriaMeans criteria={score.courseCriteria} label="Todo el curso" />
        ) : (
          <CategoryMeans means={score.courseCategories} label="Todo el curso" />
        ))}

      <div className="grade-list-area" ref={listRef}>
        {notes.length ? (
          <ul className="grade-list">
            {notes.slice(start, end).map(item => (
              <li key={item.id} className="grade-row">
                <div className="grade-row-text">
                  <strong>{item.title}</strong>
                  <small>
                    {detail(item)} · {formatDate(item.date)}
                    {!byCriteria && item.weight !== 1 && ` · peso ${formatNumber(item.weight)}`}
                    {item.entryId && ' · de la Agenda'}
                  </small>
                </div>
                <span className="grade-row-mark">{formatGrade(item.mark)}</span>
                <div className="grade-row-actions">
                  <button className="small" disabled={busy} onClick={() => setDialog({ item })}>
                    Editar
                  </button>
                  <ConfirmButton
                    label="Borrar"
                    question="¿Borrar esta nota?"
                    disabled={busy}
                    onConfirm={() => mutate({ action: 'grades_delete_item', id: item.id })}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="grades-empty">Aún no hay notas en el {TERM_NAMES[term]}.</p>
        )}
      </div>

      <div className="grade-tab-foot">
        <button className="primary grades-add" disabled={busy} onClick={() => setDialog({})}>
          <Plus size={15} /> Añadir nota
        </button>
        <Pager page={page} pages={pages} onChange={setPage} label="Páginas de notas" />
      </div>

      {dialog && <NoteDialog subject={subject} item={dialog.item} term={term} busy={busy} mutate={mutate} onClose={() => setDialog(null)} />}
    </div>
  );
}

/** Datos para rellenar la nota de un examen de la Agenda. */
export interface NotePrefill {
  title: string;
  date: string;
  term: Term;
  entryId: string;
}

export function NoteDialog(props: {
  subject: GradeSubject;
  item?: GradeItem;
  term?: Term;
  prefill?: NotePrefill;
  busy: boolean;
  mutate: Mutate;
  onClose: () => void;
}) {
  return (
    <Modal title={`${props.item ? 'Editar nota' : 'Añadir nota'} · ${props.subject.name}`} onClose={props.onClose}>
      <NoteForm {...props} />
    </Modal>
  );
}

const INFO = {
  category: 'Cada categoría pesa su porcentaje en la nota del trimestre.',
  weight: 'El peso compara con las demás notas de su categoría: con peso 2, cuenta el doble.',
  date: 'La fecha no cambia la media; el trimestre, sí.',
  test: 'Sus criterios vienen de Configurar → Pruebas (o de la plantilla de tu clase).',
};

/** Pruebas que se pueden elegir en un trimestre (las de ese trimestre y las de cualquiera). */
const testsOfTerm = (tests: readonly TestDef[], term: number) => tests.filter(test => test.term === 0 || test.term === term);

/** Temas que puede subir una subida: los de las pruebas de ese trimestre y los suyos. */
export function subidaOptions(tests: readonly TestDef[], test: TestDef, term: number): string[] {
  return [...new Set([...test.criteria, ...testsOfTerm(tests, term).filter(other => other.special === '').flatMap(other => other.criteria)])];
}

function NoteForm({
  subject,
  item,
  term,
  prefill,
  busy,
  mutate,
  onClose,
}: {
  subject: GradeSubject;
  item?: GradeItem;
  term?: Term;
  prefill?: NotePrefill;
  busy: boolean;
  mutate: Mutate;
  onClose: () => void;
}) {
  const { config } = subject;
  const categories = config.categories;
  const byCriteria = config.method === 'criterios';
  const knownCategory = item && categories.some(category => category.id === item.category);
  const startTerm = item?.term ?? prefill?.term ?? term ?? termForDate(todayIso());
  const knownTest = item?.test && config.tests.some(test => test.id === item.test) ? item.test : '';
  const [id, setId] = useState(() => item?.id ?? crypto.randomUUID());
  const [title, setTitle] = useState(item?.title ?? prefill?.title ?? '');
  const [category, setCategory] = useState(knownCategory ? item!.category : (mainCategory(categories) ?? categories[0]).id);
  const [noteTerm, setNoteTerm] = useState<number>(startTerm);
  const [date, setDate] = useState(item?.date ?? prefill?.date ?? todayIso());
  const [mark, setMark] = useState(item ? decimalText(item.mark) : '');
  const [weight, setWeight] = useState(item ? decimalText(item.weight) : '1');
  const [testId, setTestId] = useState(knownTest);
  const [topics, setTopics] = useState<string[]>(item?.criteria ?? []);
  const [criteriaText, setCriteriaText] = useState(!knownTest ? (item?.criteria ?? []).join(', ') : '');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const titleInput = useRef<HTMLInputElement>(null);
  const ids = { category: useId(), test: useId(), date: useId(), weight: useId() };
  const entryId = item?.entryId ?? prefill?.entryId ?? '';

  const termTests = testsOfTerm(config.tests, noteTerm);
  const test = config.tests.find(candidate => candidate.id === testId);
  const subida = test?.special === 'subida' ? subidaOptions(config.tests, test, noteTerm) : null;

  function chooseTest(value: string) {
    const next = config.tests.find(candidate => candidate.id === value);
    // El título se rellena con el nombre de la prueba si estaba vacío o era el de la anterior.
    if (next && (!title.trim() || title === test?.name)) setTitle(next.name);
    if (next?.category && categories.some(option => option.id === next.category)) setCategory(next.category);
    setTopics([]);
    setTestId(value);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setNotice('');
    if (subida && !topics.length) return setError('Elige qué temas sube esta prueba.');
    const result = gradeItemSchema.safeParse({
      id,
      subject: subject.id,
      kind: 'nota',
      term: noteTerm,
      category,
      title,
      date,
      mark: parseDecimal(mark),
      weight: weight.trim() ? parseDecimal(weight) : undefined,
      test: testId,
      criteria: subida ? topics : !test && byCriteria ? parseCriteria(criteriaText) : [],
      entryId,
    });
    if (!result.success) return setError(result.error.issues[0].message);
    setError('');
    if (!(await mutate({ action: 'grades_save_item', item: result.data }))) return setError(SAVE_FAILED);
    // Al editar o al poner la nota de un examen de la Agenda, se cierra.
    if (item || entryId) return onClose();
    // Nota nueva: el formulario se queda abierto para meter otra.
    setId(crypto.randomUUID());
    setTitle('');
    setMark('');
    setTestId('');
    setTopics([]);
    setCriteriaText('');
    setNotice(`Nota guardada en el ${TERM_NAMES[noteTerm as Term]}. Puedes añadir otra.`);
    titleInput.current?.focus();
  }

  return (
    <form className="grades-form" onSubmit={submit}>
      <label>
        Examen, trabajo o actividad
        <input ref={titleInput} value={title} maxLength={120} autoFocus={!prefill} onChange={event => setTitle(event.target.value)} />
      </label>
      <div className="form-grid">
        <label>
          Nota (0 a 10)
          <input inputMode="decimal" placeholder="Ej.: 7,5" autoFocus={!!prefill} value={mark} onChange={event => setMark(event.target.value)} />
        </label>
        {config.tests.length > 0 && (
          <div className="field">
            <FieldLabel text="Prueba" info={INFO.test} htmlFor={ids.test} />
            <select id={ids.test} value={testId} onChange={event => chooseTest(event.target.value)}>
              <option value="">{byCriteria ? 'Elige la prueba' : 'Ninguna'}</option>
              {termTests.map(option => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
              {test && !termTests.includes(test) && <option value={test.id}>{test.name}</option>}
            </select>
          </div>
        )}
        {!byCriteria && (
          <div className="field">
            <FieldLabel text="Categoría" info={INFO.category} htmlFor={ids.category} />
            <select id={ids.category} value={category} onChange={event => setCategory(event.target.value)}>
              {categories.map(option => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <label>
          Trimestre
          <select value={noteTerm} onChange={event => setNoteTerm(Number(event.target.value))}>
            {TERMS.map(t => (
              <option key={t} value={t}>
                {TERM_NAMES[t]}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          <FieldLabel text="Fecha" info={INFO.date} htmlFor={ids.date} />
          <input id={ids.date} type="date" value={date} onChange={event => setDate(event.target.value)} />
        </div>
      </div>

      {subida ? (
        <fieldset className="topic-checks">
          <legend>Temas que sube</legend>
          {subida.length ? (
            subida.map(topic => (
              <label key={topic} className="check-chip">
                <input
                  type="checkbox"
                  checked={topics.includes(topic)}
                  onChange={event => setTopics(list => (event.target.checked ? [...list, topic] : list.filter(other => other !== topic)))}
                />
                {topic}
              </label>
            ))
          ) : (
            <p className="grades-hint">Esta prueba no tiene temas. Añádelos en Configurar → Pruebas.</p>
          )}
        </fieldset>
      ) : test ? (
        <p className="grades-hint">{testSummary(test)}</p>
      ) : (
        byCriteria && (
          <label>
            Criterios (si no eliges prueba)
            <input value={criteriaText} placeholder="Ej.: 4.1, 4.2, 5.1" maxLength={400} onChange={event => setCriteriaText(event.target.value)} />
            <small className="grades-hint">Sin prueba ni criterios, esta nota no cuenta.</small>
          </label>
        )
      )}

      {!byCriteria && (
        <details className="grade-advanced" open={weight.trim() !== '1' && weight.trim() !== ''}>
          <summary>Opciones avanzadas</summary>
          <div className="field">
            <FieldLabel text="Peso en su categoría" info={INFO.weight} htmlFor={ids.weight} />
            <input id={ids.weight} inputMode="decimal" value={weight} onChange={event => setWeight(event.target.value)} />
          </div>
        </details>
      )}
      {entryId && <p className="grades-hint">Esta nota queda enlazada con el examen de tu Agenda.</p>}
      {error && (
        <p className="grades-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="grades-notice" role="status">
          {notice}
        </p>
      )}
      <div className="actions grades-actions">
        <button type="button" className="small" onClick={onClose}>
          {item || !notice ? 'Cancelar' : 'Cerrar'}
        </button>
        <button className="primary" disabled={busy}>
          {item ? 'Guardar cambios' : 'Guardar nota'}
        </button>
      </div>
    </form>
  );
}

/* ---------- ¿Qué nota necesito? ---------- */

function NeededSimulator({ subject, initialTerm }: { subject: GradeSubject; initialTerm: Term }) {
  const { config } = subject;
  const main = mainCategory(config.categories) ?? config.categories[0];
  const [term, setTerm] = useState<Term>(initialTerm);
  const [category, setCategory] = useState(main.id);
  const [weight, setWeight] = useState('1');

  const [testId, setTestId] = useState('');
  const byCriteria = config.method === 'criterios';
  // Por criterios: el próximo examen es una de las pruebas del trimestre (con criterios).
  const tests = byCriteria ? testsOfTerm(config.tests, term).filter(test => test.special === '' && test.criteria.length) : [];
  const chosen = tests.find(test => test.id === testId) ?? tests[0];

  const parsed = parseDecimal(weight);
  const validWeight = byCriteria || (parsed !== null && !Number.isNaN(parsed) && parsed > 0 && parsed <= 100);
  const next = byCriteria ? { term, category: main.id, weight: 1, test: chosen?.id } : { term, category, weight: validWeight ? (parsed as number) : 1 };
  const termGoal = config.termTarget ?? 5;
  const courseGoal = config.courseTarget ?? 5;

  return (
    <div className="grade-tab simulator">
      <p className="grades-hint">Elige cómo cuenta tu próximo examen y verás qué nota te hace falta.</p>
      <div className="simulator-inputs">
        <div>
          <span className="simulator-label">Trimestre</span>
          <div className="segmented" role="radiogroup" aria-label="Trimestre del próximo examen">
            {TERMS.map(t => (
              <button key={t} type="button" role="radio" aria-checked={t === term} className={t === term ? 'selected' : ''} onClick={() => setTerm(t)}>
                {TERM_NAMES[t]}
              </button>
            ))}
          </div>
        </div>
        {byCriteria ? (
          tests.length > 0 && (
            <label>
              Prueba
              <select value={chosen?.id ?? ''} onChange={event => setTestId(event.target.value)}>
                {tests.map(option => (
                  <option key={option.id} value={option.id}>
                    {option.name} ({plural(option.criteria.length, 'criterio', 'criterios')})
                  </option>
                ))}
              </select>
            </label>
          )
        ) : (
          <>
            <label>
              Categoría
              <select value={category} onChange={event => setCategory(event.target.value)}>
                {config.categories.map(option => (
                  <option key={option.id} value={option.id}>
                    {option.name} ({formatNumber(option.percent)} %)
                  </option>
                ))}
              </select>
            </label>
            <label>
              Peso del examen
              <input inputMode="decimal" value={weight} onChange={event => setWeight(event.target.value)} />
            </label>
          </>
        )}
      </div>
      {!validWeight && (
        <p className="grades-error" role="alert">
          El peso tiene que ser un número mayor que 0. Mientras, se calcula con peso 1.
        </p>
      )}
      {byCriteria && !chosen ? (
        <p className="grades-hint">Añade las pruebas del {TERM_NAMES[term]} con sus criterios en Configurar → Pruebas para calcularlo.</p>
      ) : (
      <div className="simulator-results">
        <NeededCard
          title={config.termTarget !== null ? `Objetivo del ${TERM_NAMES[term]}` : `Aprobar el ${TERM_NAMES[term]}`}
          goal={termGoal}
          result={neededForTerm(config, subject.items, next, termGoal)}
        />
        <NeededCard
          title={config.courseTarget !== null ? 'Objetivo del curso' : 'Aprobar el curso'}
          goal={courseGoal}
          result={neededForCourse(config, subject.items, next, courseGoal)}
        />
      </div>
      )}
      {(config.termTarget === null || config.courseTarget === null) && (
        <p className="grades-hint">Si no tienes objetivo, se calcula para llegar al 5. Puedes poner tus objetivos en Configurar.</p>
      )}
    </div>
  );
}

function NeededCard({ title, goal, result }: { title: string; goal: number; result: NeededMark }) {
  let headline: string;
  let text: string;
  if (result.status === 'needed') {
    headline = `Necesitas un ${formatNeeded(result.mark)}`;
    text = `Con un ${formatNeeded(result.mark)} o más en ese examen llegas al ${formatGrade(goal)}.`;
  } else if (result.status === 'reached') {
    headline = 'Ya lo tienes';
    text = `Llegas al ${formatGrade(goal)} aunque saques un 0 en ese examen.`;
  } else {
    headline = 'No alcanzable';
    text = `Ni con un 10 en ese examen llegas al ${formatGrade(goal)}.`;
  }
  return (
    <article className={'needed-card ' + result.status} aria-live="polite">
      <span className="eyebrow">
        {title.toUpperCase()} · {formatGrade(goal)}
      </span>
      <strong>{headline}</strong>
      <p>{text}</p>
    </article>
  );
}

/* ---------- Recuperaciones ---------- */

type RetakeTarget = '1' | '2' | '3' | 'final';
const RETAKE_TARGETS: RetakeTarget[] = ['1', '2', '3', 'final'];

const targetOf = (item: GradeItem): RetakeTarget => (item.kind === 'recuperacion_final' ? 'final' : (String(item.term) as RetakeTarget));
const targetName = (target: RetakeTarget) =>
  target === 'final' ? 'Recuperación final (extraordinaria)' : `Recuperación del ${TERM_NAMES[Number(target) as Term]}`;

function RetakesTab({ subject, busy, mutate }: { subject: GradeSubject; busy: boolean; mutate: Mutate }) {
  const [dialog, setDialog] = useState<{ item?: GradeItem } | null>(null);
  const retakes = subject.items
    .filter(item => item.kind !== 'nota')
    .sort((a, b) => RETAKE_TARGETS.indexOf(targetOf(a)) - RETAKE_TARGETS.indexOf(targetOf(b)));
  const used = new Set(retakes.map(targetOf));
  const free = RETAKE_TARGETS.filter(target => !used.has(target));
  const { score, config } = subject;

  const countedText = (item: GradeItem) =>
    item.kind === 'recuperacion_final'
      ? `Nota final: ${formatGrade(score.final.value)}`
      : `Nota del trimestre: ${formatGrade(score.terms[item.term - 1].value)}`;

  return (
    <div className="grade-tab">
      <p className="grades-hint">
        {POLICY_TEXT[config.retakePolicy]}
        {config.mode === 'continua' &&
          ' En evaluación continua, la recuperación de un trimestre solo cambia la nota de ese trimestre; la final (extraordinaria) sí cambia la nota final.'}
      </p>
      <div className="grade-list-area">
        {retakes.length ? (
          <ul className="grade-list">
            {retakes.map(item => (
              <li key={item.id} className="grade-row">
                <div className="grade-row-text">
                  <strong>{targetName(targetOf(item))}</strong>
                  <small>
                    {item.title} · {formatDate(item.date)} · {countedText(item)}
                  </small>
                </div>
                <span className="grade-row-mark">{formatGrade(item.mark)}</span>
                <div className="grade-row-actions">
                  <button className="small" disabled={busy} onClick={() => setDialog({ item })}>
                    Editar
                  </button>
                  <ConfirmButton
                    label="Borrar"
                    question="¿Borrar esta recuperación?"
                    disabled={busy}
                    onConfirm={() => mutate({ action: 'grades_delete_item', id: item.id })}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="grades-empty">No tienes recuperaciones en esta asignatura.</p>
        )}
      </div>
      {free.length > 0 && (
        <div className="grade-tab-foot">
          <button className="small grades-add" disabled={busy} onClick={() => setDialog({})}>
            <Plus size={14} /> Añadir recuperación
          </button>
        </div>
      )}
      {dialog && (
        <Modal title={`${dialog.item ? 'Editar recuperación' : 'Añadir recuperación'} · ${subject.name}`} onClose={() => setDialog(null)}>
          <RetakeForm subject={subject} item={dialog.item} free={free} busy={busy} mutate={mutate} onClose={() => setDialog(null)} />
        </Modal>
      )}
    </div>
  );
}

function RetakeForm({
  subject,
  item,
  free,
  busy,
  mutate,
  onClose,
}: {
  subject: GradeSubject;
  item?: GradeItem;
  /** Recuperaciones que aún no tiene la asignatura. */
  free: RetakeTarget[];
  busy: boolean;
  mutate: Mutate;
  onClose: () => void;
}) {
  const options = item ? [targetOf(item), ...free] : free;
  const [id] = useState(() => item?.id ?? crypto.randomUUID());
  const [target, setTarget] = useState<RetakeTarget>(item ? targetOf(item) : options[0]);
  const [title, setTitle] = useState(item?.title ?? 'Recuperación');
  const [date, setDate] = useState(item?.date ?? todayIso());
  const [mark, setMark] = useState(item ? decimalText(item.mark) : '');
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    const result = gradeItemSchema.safeParse({
      id,
      subject: subject.id,
      kind: target === 'final' ? 'recuperacion_final' : 'recuperacion_trimestre',
      term: target === 'final' ? 0 : Number(target),
      title,
      date,
      mark: parseDecimal(mark),
      entryId: item?.entryId ?? '',
    });
    if (!result.success) return setError(result.error.issues[0].message);
    setError('');
    if (await mutate({ action: 'grades_save_item', item: result.data })) onClose();
    else setError(SAVE_FAILED);
  }

  return (
    <form className="grades-form" onSubmit={submit}>
      <div className="form-grid">
        <label>
          Qué recuperas
          <select value={target} onChange={event => setTarget(event.target.value as RetakeTarget)}>
            {options.map(option => (
              <option key={option} value={option}>
                {targetName(option)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Nota (0 a 10)
          <input inputMode="decimal" placeholder="Ej.: 6" autoFocus value={mark} onChange={event => setMark(event.target.value)} />
        </label>
        <label>
          Título
          <input value={title} maxLength={120} onChange={event => setTitle(event.target.value)} />
        </label>
        <label>
          Fecha
          <input type="date" value={date} onChange={event => setDate(event.target.value)} />
        </label>
      </div>
      {error && (
        <p className="grades-error" role="alert">
          {error}
        </p>
      )}
      <div className="actions grades-actions">
        <button type="button" className="small" onClick={onClose}>
          Cancelar
        </button>
        <button className="primary" disabled={busy}>
          {item ? 'Guardar cambios' : 'Guardar recuperación'}
        </button>
      </div>
    </form>
  );
}
