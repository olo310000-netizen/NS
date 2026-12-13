// Formulario "Configurar asignatura" de la sección Notas.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { TERMS } from '../lib/grades-math';
import type { FinalMode, RetakePolicy } from '../lib/grades-math';
import { MAX_CATEGORIES, subjectConfigSchema } from '../lib/grades-schema';
import type { GradeSubject } from '../lib/grades-model';
import {
  ConfirmButton,
  POLICY_NAMES,
  POLICY_TEXT,
  SAVE_FAILED,
  TERM_NAMES,
  decimalText,
  formatNumber,
  parseDecimal,
  plural,
} from './grades-ui';
import type { Mutate } from './grades-ui';

interface CategoryDraft {
  id: string;
  name: string;
  percent: string;
}

const POLICIES: RetakePolicy[] = ['la_mas_alta', 'sustituye', 'maximo_5'];

export default function SubjectConfigForm({
  subject,
  busy,
  mutate,
  onClose,
}: {
  subject: GradeSubject;
  busy: boolean;
  mutate: Mutate;
  onClose: () => void;
}) {
  const initial = subject.config;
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

  const notesPerCategory = new Map<string, number>();
  for (const item of subject.items) {
    if (item.kind === 'nota') notesPerCategory.set(item.category, (notesPerCategory.get(item.category) ?? 0) + 1);
  }

  const total = categories.reduce((sum, category) => {
    const percent = parseDecimal(category.percent);
    return sum + (percent !== null && !Number.isNaN(percent) ? percent : 0);
  }, 0);
  const addsUp = Math.abs(total - 100) < 1e-6;
  const someLocked = categories.some(category => notesPerCategory.has(category.id));

  function updateCategory(id: string, change: Partial<CategoryDraft>) {
    setCategories(list => list.map(category => (category.id === id ? { ...category, ...change } : category)));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (subject.custom && !name.trim()) return setError('Ponle nombre a la asignatura.');
    const result = subjectConfigSchema.safeParse({
      name: subject.custom ? name : '',
      countsForMean,
      categories: categories.map(category => ({ ...category, percent: parseDecimal(category.percent) })),
      mode,
      termWeights: termWeights.map(parseDecimal),
      retakePolicy,
      termTarget: parseDecimal(termTarget),
      courseTarget: parseDecimal(courseTarget),
    });
    if (!result.success) return setError(result.error.issues[0].message);
    setError('');
    if (await mutate({ action: 'grades_save_subject', subject: subject.id, config: result.data })) onClose();
    else setError(SAVE_FAILED);
  }

  const noteCount = subject.items.length;

  return (
    <form className="panel grades-section grades-config" onSubmit={submit}>
      <div className="grades-section-head">
        <h3>Configurar asignatura</h3>
        <button type="button" className="icon-button" aria-label="Cerrar configuración" onClick={onClose}>
          <X size={18} />
        </button>
      </div>

      {subject.custom && (
        <label>
          Nombre de la asignatura
          <input value={name} maxLength={60} onChange={event => setName(event.target.value)} />
        </label>
      )}

      <label className="grade-toggle">
        <input type="checkbox" checked={countsForMean} onChange={event => setCountsForMean(event.target.checked)} />
        <span>
          <strong>Cuenta para la media</strong>
          <small>Si la quitas, su nota no entra en la media de 2.º ni en la de Bachillerato.</small>
        </span>
      </label>

      <fieldset>
        <legend>Categorías</legend>
        <p className="grades-hint">Cómo te evalúan. Por ejemplo: Exámenes 70 %, Trabajos 20 % y Actitud 10 %.</p>
        {categories.map(category => {
          const notes = notesPerCategory.get(category.id) ?? 0;
          return (
            <div className="category-editor-row" key={category.id}>
              <label>
                Nombre
                <input value={category.name} maxLength={40} onChange={event => updateCategory(category.id, { name: event.target.value })} />
              </label>
              <label>
                %
                <input
                  inputMode="decimal"
                  value={category.percent}
                  aria-label={`Porcentaje de ${category.name || 'la categoría'}`}
                  onChange={event => updateCategory(category.id, { percent: event.target.value })}
                />
              </label>
              <button
                type="button"
                className="small"
                disabled={categories.length === 1 || notes > 0}
                title={notes > 0 ? 'Tiene notas' : undefined}
                aria-label={`Quitar ${category.name || 'categoría'}`}
                onClick={() => setCategories(list => list.filter(item => item.id !== category.id))}
              >
                Quitar
              </button>
            </div>
          );
        })}
        <p className={'percent-status ' + (addsUp ? 'ok' : 'warn')} role="status">
          {addsUp ? 'Suman 100 %.' : `Suman ${formatNumber(total)} %. Tienen que sumar 100 % para poder guardar.`}
        </p>
        {someLocked && <p className="grades-hint">Las categorías que ya tienen notas no se pueden quitar, pero sí puedes cambiarles el nombre.</p>}
        <button
          type="button"
          className="text-button"
          disabled={categories.length >= MAX_CATEGORIES}
          onClick={() => setCategories(list => [...list, { id: 'c-' + crypto.randomUUID().slice(0, 8), name: '', percent: '' }])}
        >
          <Plus size={15} /> Añadir categoría
        </button>
      </fieldset>

      <fieldset>
        <legend>Nota final</legend>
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
      </fieldset>

      <fieldset>
        <legend>Recuperaciones</legend>
        <label>
          Cómo cuentan
          <select value={retakePolicy} onChange={event => setRetakePolicy(event.target.value as RetakePolicy)}>
            {POLICIES.map(policy => (
              <option key={policy} value={policy}>
                {POLICY_NAMES[policy]}
              </option>
            ))}
          </select>
        </label>
        <p className="grades-hint">{POLICY_TEXT[retakePolicy]}</p>
      </fieldset>

      <fieldset>
        <legend>Objetivos (opcional)</legend>
        <div className="form-grid">
          <label>
            Objetivo de cada trimestre
            <input inputMode="decimal" placeholder="—" value={termTarget} onChange={event => setTermTarget(event.target.value)} />
          </label>
          <label>
            Objetivo del curso
            <input inputMode="decimal" placeholder="—" value={courseTarget} onChange={event => setCourseTarget(event.target.value)} />
          </label>
        </div>
      </fieldset>

      {error && (
        <p className="grades-error" role="alert">
          {error}
        </p>
      )}
      <div className="actions grades-actions">
        <button className="primary" disabled={busy || !addsUp}>
          Guardar configuración
        </button>
        <button type="button" className="small" onClick={onClose}>
          Cancelar
        </button>
        {subject.custom && (
          <ConfirmButton
            label="Borrar asignatura"
            question={noteCount ? `¿Borrar ${subject.name} y sus ${plural(noteCount, 'nota', 'notas')}?` : `¿Borrar ${subject.name}?`}
            disabled={busy}
            onConfirm={() => mutate({ action: 'grades_delete_subject', subject: subject.id })}
          />
        )}
      </div>
    </form>
  );
}
