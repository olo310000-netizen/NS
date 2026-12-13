// Vista de una asignatura en Notas: trimestres, categorías, notas y recuperaciones.
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, Plus, Settings2 } from 'lucide-react';
import { TERMS } from '../lib/grades-math';
import type { Term } from '../lib/grades-math';
import { gradeItemSchema } from '../lib/grades-schema';
import type { GradeItem } from '../lib/grades-schema';
import type { GradeSubject } from '../lib/grades-model';
import SubjectConfigForm from './grades-config';
import {
  ConfirmButton,
  POLICY_TEXT,
  SAVE_FAILED,
  TERM_NAMES,
  Tag,
  TargetText,
  decimalText,
  formatDate,
  formatGrade,
  formatNumber,
  parseDecimal,
  plural,
  todayIso,
} from './grades-ui';
import type { Mutate } from './grades-ui';

/** Al abrir una asignatura se ve el último trimestre con notas. */
function latestTermWithNotes(subject: GradeSubject): Term {
  const terms = subject.items.filter(item => item.kind === 'nota').map(item => item.term);
  return Math.max(1, ...terms) as Term;
}

function modeText(subject: GradeSubject): string {
  const { mode, termWeights } = subject.config;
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
  onBack,
}: {
  subject: GradeSubject;
  busy: boolean;
  mutate: Mutate;
  onBack: () => void;
}) {
  const [term, setTerm] = useState<Term>(() => latestTermWithNotes(subject));
  const [configuring, setConfiguring] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState('');

  const { config, score } = subject;
  const current = score.terms[term - 1];
  const notes = subject.items.filter(item => item.kind === 'nota' && item.term === term);
  const categoryName = (id: string) => config.categories.find(category => category.id === id)?.name ?? 'Sin categoría';

  function changeTerm(next: Term) {
    setTerm(next);
    setAdding(false);
    setEditingId('');
  }

  return (
    <section className="grades">
      <button className="text-button" onClick={onBack}>
        <ArrowLeft size={15} /> Todas las asignaturas
      </button>

      <header className="panel grades-section grade-subject-head" style={{ borderTopColor: subject.color }}>
        <div>
          <span className="eyebrow">NOTA FINAL</span>
          <h2>{subject.name}</h2>
          <div className="grade-stat-value">
            <strong>{formatGrade(score.final.value)}</strong>
            {score.final.value !== null && score.final.provisional && <Tag tone="provisional">Provisional</Tag>}
            <TargetText value={score.final.value} target={config.courseTarget} />
          </div>
          <p>
            {modeText(subject)}
            {score.final.retake !== null && ` Con la recuperación final: antes ${formatGrade(score.final.beforeRetake)}.`}
            {!config.countsForMean && ' No cuenta para la media.'}
          </p>
        </div>
        <button className="small" aria-expanded={configuring} onClick={() => setConfiguring(open => !open)}>
          <Settings2 size={14} /> Configurar asignatura
        </button>
      </header>

      {configuring && <SubjectConfigForm subject={subject} busy={busy} mutate={mutate} onClose={() => setConfiguring(false)} />}

      <div className="segmented term-tabs" role="tablist" aria-label="Trimestres">
        {TERMS.map(t => (
          <button key={t} role="tab" aria-selected={t === term} className={t === term ? 'selected' : ''} onClick={() => changeTerm(t)}>
            <span>{TERM_NAMES[t]}</span>
            <b>{formatGrade(score.terms[t - 1].value)}</b>
          </button>
        ))}
      </div>

      <section className="panel grades-section" role="tabpanel" aria-label={TERM_NAMES[term]}>
        <div className="grades-section-head">
          <h3>
            {TERM_NAMES[term]}: {formatGrade(current.value)}
          </h3>
          <div className="grade-stat-tags">
            {current.value !== null && current.provisional && <Tag tone="provisional">Provisional</Tag>}
            <TargetText value={current.value} target={config.termTarget} />
          </div>
        </div>
        {current.retake !== null && (
          <p className="grades-hint">
            Con recuperación: tenías {formatGrade(current.beforeRetake)} y en la recuperación sacaste {formatGrade(current.retake)}.
            {config.mode === 'continua' && ' En evaluación continua esto no cambia la nota final.'}
          </p>
        )}

        <div className="category-means">
          {current.categories.map(({ category, mean, count }) => (
            <div className="category-mean" key={category.id}>
              <span>
                {category.name} · {formatNumber(category.percent)} %
              </span>
              <strong>{formatGrade(mean)}</strong>
              <small>{count ? plural(count, 'nota', 'notas') : 'Sin notas'}</small>
            </div>
          ))}
        </div>
        {current.provisional && <p className="grades-hint">Provisional: falta alguna categoría por tener notas en este trimestre.</p>}

        {notes.length ? (
          <ul className="grade-list">
            {notes.map(item =>
              editingId === item.id ? (
                <li key={item.id}>
                  <NoteForm subject={subject} item={item} term={term} busy={busy} mutate={mutate} onClose={() => setEditingId('')} />
                </li>
              ) : (
                <li key={item.id} className="grade-row">
                  <div>
                    <strong>{item.title}</strong>
                    <small>
                      {categoryName(item.category)} · {formatDate(item.date)}
                      {item.weight !== 1 && ` · peso ${formatNumber(item.weight)}`}
                    </small>
                  </div>
                  <span className="grade-row-mark">{formatGrade(item.mark)}</span>
                  <div className="grade-row-actions">
                    <button
                      className="small"
                      disabled={busy}
                      onClick={() => {
                        setEditingId(item.id);
                        setAdding(false);
                      }}
                    >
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
              ),
            )}
          </ul>
        ) : (
          <p className="grades-empty">Aún no hay notas en el {TERM_NAMES[term]}.</p>
        )}

        {adding ? (
          <NoteForm subject={subject} term={term} busy={busy} mutate={mutate} onClose={() => setAdding(false)} />
        ) : (
          <button
            className="primary grades-add"
            disabled={busy}
            onClick={() => {
              setAdding(true);
              setEditingId('');
            }}
          >
            <Plus size={15} /> Añadir nota
          </button>
        )}
      </section>

      {config.mode === 'continua' && (
        <section className="panel grades-section">
          <h3>Todo el curso</h3>
          <p className="grades-hint">En evaluación continua, la nota final sale de estas medias con todas las notas del curso.</p>
          <div className="category-means">
            {score.courseCategories.map(({ category, mean, count }) => (
              <div className="category-mean" key={category.id}>
                <span>
                  {category.name} · {formatNumber(category.percent)} %
                </span>
                <strong>{formatGrade(mean)}</strong>
                <small>{count ? plural(count, 'nota', 'notas') : 'Sin notas'}</small>
              </div>
            ))}
          </div>
        </section>
      )}

      <RetakesSection subject={subject} busy={busy} mutate={mutate} />
    </section>
  );
}

function NoteForm({
  subject,
  item,
  term,
  busy,
  mutate,
  onClose,
}: {
  subject: GradeSubject;
  item?: GradeItem;
  term: Term;
  busy: boolean;
  mutate: Mutate;
  onClose: () => void;
}) {
  const categories = subject.config.categories;
  const knownCategory = item && categories.some(category => category.id === item.category);
  const [id, setId] = useState(() => item?.id ?? crypto.randomUUID());
  const [title, setTitle] = useState(item?.title ?? '');
  const [category, setCategory] = useState(knownCategory ? item!.category : categories[0].id);
  const [noteTerm, setNoteTerm] = useState<number>(item?.term ?? term);
  const [date, setDate] = useState(item?.date ?? todayIso());
  const [mark, setMark] = useState(item ? decimalText(item.mark) : '');
  const [weight, setWeight] = useState(item ? decimalText(item.weight) : '1');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const titleInput = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setNotice('');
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
    });
    if (!result.success) return setError(result.error.issues[0].message);
    setError('');
    if (!(await mutate({ action: 'grades_save_item', item: result.data }))) return setError(SAVE_FAILED);
    if (item) return onClose();
    // Nota nueva: el formulario se queda abierto para meter otra.
    setId(crypto.randomUUID());
    setTitle('');
    setMark('');
    setNotice(noteTerm === term ? 'Nota guardada. Puedes añadir otra.' : `Nota guardada en el ${TERM_NAMES[noteTerm as Term]}.`);
    titleInput.current?.focus();
  }

  return (
    <form className="grades-form" onSubmit={submit}>
      <label>
        Examen, trabajo o actividad
        <input ref={titleInput} value={title} maxLength={120} autoFocus onChange={event => setTitle(event.target.value)} />
      </label>
      <div className="form-grid">
        <label>
          Categoría
          <select value={category} onChange={event => setCategory(event.target.value)}>
            {categories.map(option => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </label>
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
        <label>
          Nota (0 a 10)
          <input inputMode="decimal" placeholder="Ej.: 7,5" value={mark} onChange={event => setMark(event.target.value)} />
        </label>
        <label>
          Fecha
          <input type="date" value={date} onChange={event => setDate(event.target.value)} />
        </label>
        <label>
          Peso en su categoría (opcional)
          <input inputMode="decimal" value={weight} onChange={event => setWeight(event.target.value)} />
        </label>
      </div>
      <p className="grades-hint">Dos notas con peso 1 cuentan igual. Una con peso 2 cuenta el doble.</p>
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
        <button className="primary" disabled={busy}>
          {item ? 'Guardar cambios' : 'Guardar nota'}
        </button>
        <button type="button" className="small" onClick={onClose}>
          {item || !notice ? 'Cancelar' : 'Cerrar'}
        </button>
      </div>
    </form>
  );
}

type RetakeTarget = '1' | '2' | '3' | 'final';
const RETAKE_TARGETS: RetakeTarget[] = ['1', '2', '3', 'final'];

const targetOf = (item: GradeItem): RetakeTarget => (item.kind === 'recuperacion_final' ? 'final' : (String(item.term) as RetakeTarget));
const targetName = (target: RetakeTarget) =>
  target === 'final' ? 'Recuperación final (extraordinaria)' : `Recuperación del ${TERM_NAMES[Number(target) as Term]}`;

function RetakesSection({ subject, busy, mutate }: { subject: GradeSubject; busy: boolean; mutate: Mutate }) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState('');
  const retakes = subject.items
    .filter(item => item.kind !== 'nota')
    .sort((a, b) => RETAKE_TARGETS.indexOf(targetOf(a)) - RETAKE_TARGETS.indexOf(targetOf(b)));
  const used = new Set(retakes.map(targetOf));
  const free = RETAKE_TARGETS.filter(target => !used.has(target));
  const { score, config } = subject;

  const countedText = (item: GradeItem) => {
    if (item.kind === 'recuperacion_final') return `Nota final: ${formatGrade(score.final.value)}`;
    const termScore = score.terms[item.term - 1];
    return `Nota del trimestre: ${formatGrade(termScore.value)}`;
  };

  return (
    <section className="panel grades-section">
      <h3>Recuperaciones</h3>
      <p className="grades-hint">
        {POLICY_TEXT[config.retakePolicy]}
        {config.mode === 'continua' && ' En evaluación continua, la recuperación de un trimestre solo cambia la nota de ese trimestre; la final (extraordinaria) sí cambia la nota final.'}
      </p>
      {retakes.length > 0 && (
        <ul className="grade-list">
          {retakes.map(item =>
            editingId === item.id ? (
              <li key={item.id}>
                <RetakeForm subject={subject} item={item} free={free} busy={busy} mutate={mutate} onClose={() => setEditingId('')} />
              </li>
            ) : (
              <li key={item.id} className="grade-row">
                <div>
                  <strong>{targetName(targetOf(item))}</strong>
                  <small>
                    {item.title} · {formatDate(item.date)} · {countedText(item)}
                  </small>
                </div>
                <span className="grade-row-mark">{formatGrade(item.mark)}</span>
                <div className="grade-row-actions">
                  <button
                    className="small"
                    disabled={busy}
                    onClick={() => {
                      setEditingId(item.id);
                      setAdding(false);
                    }}
                  >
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
            ),
          )}
        </ul>
      )}
      {adding ? (
        <RetakeForm subject={subject} free={free} busy={busy} mutate={mutate} onClose={() => setAdding(false)} />
      ) : (
        free.length > 0 && (
          <button
            className="small grades-add"
            disabled={busy}
            onClick={() => {
              setAdding(true);
              setEditingId('');
            }}
          >
            <Plus size={14} /> Añadir recuperación
          </button>
        )
      )}
    </section>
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
          Título
          <input value={title} maxLength={120} onChange={event => setTitle(event.target.value)} />
        </label>
        <label>
          Nota (0 a 10)
          <input inputMode="decimal" placeholder="Ej.: 6" autoFocus value={mark} onChange={event => setMark(event.target.value)} />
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
        <button className="primary" disabled={busy}>
          {item ? 'Guardar cambios' : 'Guardar recuperación'}
        </button>
        <button type="button" className="small" onClick={onClose}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
