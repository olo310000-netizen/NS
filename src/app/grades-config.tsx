// "Configurar asignatura" de la sección Notas, repartido en pasos para que quepa
// en la pantalla sin scroll.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { TERMS } from '../lib/grades-math';
import type { FinalMode, RetakePolicy } from '../lib/grades-math';
import { MAX_CATEGORIES, subjectConfigSchema } from '../lib/grades-schema';
import type { GradeSubject } from '../lib/grades-model';
import {
  ConfirmButton,
  POLICY_NAMES,
  POLICY_TEXT,
  Pager,
  SAVE_FAILED,
  TERM_NAMES,
  Tabs,
  decimalText,
  fitCount,
  formatNumber,
  parseDecimal,
  plural,
  useElementSize,
  usePages,
} from './grades-ui';
import type { Mutate } from './grades-ui';

interface CategoryDraft {
  id: string;
  name: string;
  percent: string;
}

type Step = 'categorias' | 'final' | 'recuperaciones' | 'otros';

const STEPS: { id: Step; label: string }[] = [
  { id: 'categorias', label: 'Categorías' },
  { id: 'final', label: 'Nota final' },
  { id: 'recuperaciones', label: 'Recuperaciones' },
  { id: 'otros', label: 'Objetivos y media' },
];

const POLICIES: RetakePolicy[] = ['la_mas_alta', 'sustituye', 'maximo_5'];
/** Alto de una fila de categoría en pantallas sin scroll (tiene que coincidir con grades.css). */
const CATEGORY_ROW = 46;
const CATEGORY_GAP = 6;

export default function SubjectConfigForm({
  subject,
  busy,
  mutate,
  fit,
  onClose,
}: {
  subject: GradeSubject;
  busy: boolean;
  mutate: Mutate;
  fit: boolean;
  onClose: () => void;
}) {
  const initial = subject.config;
  const [step, setStep] = useState<Step>('categorias');
  const [name, setName] = useState(initial.name);
  const [countsForMean, setCountsForMean] = useState(initial.countsForMean);
  const [categories, setCategories] = useState<CategoryDraft[]>(
    initial.categories.map(category => ({ id: category.id, name: category.name, percent: decimalText(category.percent) })),
  );
  const [mode, setMode] = useState<FinalMode>(initial.mode);
  const [termWeights, setTermWeights] = useState(initial.termWeights.map(decimalText));
  const [retakePolicy, setRetakePolicy] = useState<RetakePolicy>(initial.retakePolicy);
  const [termTarget, setTermTarget] = useState(decimalText(initial.termTarget));
  const [courseTarget, setCourseTarget] = useState(decimalText(initial.courseTarget));
  const [error, setError] = useState('');

  const total = categories.reduce((sum, category) => {
    const percent = parseDecimal(category.percent);
    return sum + (percent !== null && !Number.isNaN(percent) ? percent : 0);
  }, 0);
  const addsUp = Math.abs(total - 100) < 1e-6;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (subject.custom && !name.trim()) {
      setStep('otros');
      return setError('Ponle nombre a la asignatura.');
    }
    const result = subjectConfigSchema.safeParse({
      name: subject.custom ? name : '',
      // El curso de una asignatura propia no se cambia aquí.
      course: initial.course,
      countsForMean,
      categories: categories.map(category => ({ ...category, percent: parseDecimal(category.percent) })),
      mode,
      termWeights: termWeights.map(parseDecimal),
      retakePolicy,
      termTarget: parseDecimal(termTarget),
      courseTarget: parseDecimal(courseTarget),
    });
    if (!result.success) {
      const issue = result.error.issues[0];
      const field = String(issue.path[0] ?? '');
      if (field === 'categories') setStep('categorias');
      else if (field === 'termWeights' || field === 'mode') setStep('final');
      else if (field === 'termTarget' || field === 'courseTarget' || field === 'name') setStep('otros');
      return setError(issue.message);
    }
    setError('');
    if (await mutate({ action: 'grades_save_subject', subject: subject.id, config: result.data })) onClose();
    else setError(SAVE_FAILED);
  }

  const noteCount = subject.items.length;

  return (
    <form className="grade-config" onSubmit={submit}>
      <div className="grades-toolbar">
        <Tabs tabs={STEPS} value={step} onChange={setStep} label="Partes de la configuración" />
      </div>

      <div className="panel grades-fill grade-config-body">
        {step === 'categorias' && (
          <CategoriesStep subject={subject} categories={categories} setCategories={setCategories} total={total} addsUp={addsUp} fit={fit} />
        )}

        {step === 'final' && (
          <div className="grade-config-step">
            <h3>Cómo se calcula la nota final</h3>
            <div className="segmented" role="radiogroup" aria-label="Cómo se calcula la nota final">
              <button type="button" role="radio" aria-checked={mode === 'trimestres'} className={mode === 'trimestres' ? 'selected' : ''} onClick={() => setMode('trimestres')}>
                Media de los trimestres
              </button>
              <button type="button" role="radio" aria-checked={mode === 'continua'} className={mode === 'continua' ? 'selected' : ''} onClick={() => setMode('continua')}>
                Evaluación continua
              </button>
            </div>
            {mode === 'trimestres' ? (
              <>
                <p className="grades-hint">La nota final es la media de los tres trimestres. Con el mismo peso cuentan igual; con 1, 1 y 2, el 3.º cuenta el doble.</p>
                <div className="term-weights" role="group" aria-label="Peso de cada trimestre">
                  {TERMS.map((term, index) => (
                    <label key={term}>
                      Peso {TERM_NAMES[term]}
                      <input
                        inputMode="decimal"
                        value={termWeights[index]}
                        onChange={event => setTermWeights(list => list.map((weight, i) => (i === index ? event.target.value : weight)))}
                      />
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <p className="grades-hint">Todas las notas del curso cuentan juntas, aplicando los porcentajes de cada categoría.</p>
            )}
          </div>
        )}

        {step === 'recuperaciones' && (
          <div className="grade-config-step">
            <h3>Cómo cuentan las recuperaciones</h3>
            <label>
              Regla
              <select value={retakePolicy} onChange={event => setRetakePolicy(event.target.value as RetakePolicy)}>
                {POLICIES.map(policy => (
                  <option key={policy} value={policy}>
                    {POLICY_NAMES[policy]}
                  </option>
                ))}
              </select>
            </label>
            <p className="grades-hint">{POLICY_TEXT[retakePolicy]}</p>
          </div>
        )}

        {step === 'otros' && (
          <div className="grade-config-step">
            {subject.custom && (
              <label>
                Nombre de la asignatura
                <input value={name} maxLength={60} onChange={event => setName(event.target.value)} />
              </label>
            )}
            <div className="form-grid">
              <label>
                Objetivo de cada trimestre (opcional)
                <input inputMode="decimal" placeholder="—" value={termTarget} onChange={event => setTermTarget(event.target.value)} />
              </label>
              <label>
                Objetivo del curso (opcional)
                <input inputMode="decimal" placeholder="—" value={courseTarget} onChange={event => setCourseTarget(event.target.value)} />
              </label>
            </div>
            <label className="grade-toggle">
              <input type="checkbox" checked={countsForMean} onChange={event => setCountsForMean(event.target.checked)} />
              <span>
                <strong>Cuenta para la media</strong>
                <small>Si la quitas, su nota no entra en la media de 2.º ni en la de Bachillerato.</small>
              </span>
            </label>
          </div>
        )}
      </div>

      <div className="grade-config-foot">
        {error && (
          <p className="grades-error" role="alert">
            {error}
          </p>
        )}
        <div className="actions grades-actions">
          {subject.custom && (
            <ConfirmButton
              label="Borrar asignatura"
              question={noteCount ? `¿Borrar ${subject.name} y sus ${plural(noteCount, 'nota', 'notas')}?` : `¿Borrar ${subject.name}?`}
              disabled={busy}
              onConfirm={() => mutate({ action: 'grades_delete_subject', subject: subject.id })}
            />
          )}
          <button type="button" className="small" onClick={onClose}>
            Cancelar
          </button>
          <button className="primary" disabled={busy || !addsUp}>
            Guardar configuración
          </button>
        </div>
      </div>
    </form>
  );
}

function CategoriesStep({
  subject,
  categories,
  setCategories,
  total,
  addsUp,
  fit,
}: {
  subject: GradeSubject;
  categories: CategoryDraft[];
  setCategories: (update: (list: CategoryDraft[]) => CategoryDraft[]) => void;
  total: number;
  addsUp: boolean;
  fit: boolean;
}) {
  const [listRef, listSize] = useElementSize<HTMLDivElement>();
  const perPage = fit ? fitCount(listSize.height, CATEGORY_ROW, CATEGORY_GAP) : MAX_CATEGORIES;
  const { page, pages, setPage, start, end } = usePages(categories.length, perPage);

  const notesPerCategory = new Map<string, number>();
  for (const item of subject.items) {
    if (item.kind === 'nota') notesPerCategory.set(item.category, (notesPerCategory.get(item.category) ?? 0) + 1);
  }
  const someLocked = categories.some(category => notesPerCategory.has(category.id));

  const update = (id: string, change: Partial<CategoryDraft>) =>
    setCategories(list => list.map(category => (category.id === id ? { ...category, ...change } : category)));

  function add() {
    setCategories(list => [...list, { id: 'c-' + crypto.randomUUID().slice(0, 8), name: '', percent: '' }]);
    setPage(Math.floor(categories.length / Math.max(1, perPage)));
  }

  return (
    <div className="grade-config-step categories-step">
      <div>
        <h3>Categorías</h3>
        <p className="grades-hint">Cómo te evalúan. Por ejemplo: Exámenes 70 %, Trabajos 20 % y Actitud 10 %.</p>
      </div>
      <div className="category-editor-head" aria-hidden="true">
        <span>Nombre</span>
        <span>%</span>
        <span />
      </div>
      <div className="category-editor-list" ref={listRef}>
        {categories.slice(start, end).map(category => {
          const notes = notesPerCategory.get(category.id) ?? 0;
          return (
            <div className="category-editor-row" key={category.id}>
              <input
                value={category.name}
                maxLength={40}
                aria-label="Nombre de la categoría"
                placeholder="Ej.: Exámenes"
                onChange={event => update(category.id, { name: event.target.value })}
              />
              <input
                inputMode="decimal"
                value={category.percent}
                aria-label={`Porcentaje de ${category.name || 'la categoría'}`}
                onChange={event => update(category.id, { percent: event.target.value })}
              />
              <button
                type="button"
                className="small"
                disabled={categories.length === 1 || notes > 0}
                title={notes > 0 ? `Tiene ${plural(notes, 'nota', 'notas')}` : undefined}
                aria-label={`Quitar ${category.name || 'categoría'}`}
                onClick={() => setCategories(list => list.filter(item => item.id !== category.id))}
              >
                Quitar
              </button>
            </div>
          );
        })}
      </div>
      <div className="categories-foot">
        <p className={'percent-status ' + (addsUp ? 'ok' : 'warn')} role="status">
          {addsUp ? 'Suman 100 %.' : `Suman ${formatNumber(total)} %. Tienen que sumar 100 % para poder guardar.`}
        </p>
        <Pager page={page} pages={pages} onChange={setPage} label="Páginas de categorías" />
      </div>
      {someLocked && <p className="grades-hint">Las categorías con notas no se pueden quitar, pero sí puedes cambiarles el nombre.</p>}
      <button type="button" className="text-button" disabled={categories.length >= MAX_CATEGORIES} onClick={add}>
        <Plus size={15} /> Añadir categoría
      </button>
    </div>
  );
}
