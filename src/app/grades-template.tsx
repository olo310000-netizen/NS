// Notas: importar una plantilla de clase (código que da el profesor o el administrador) y
// el aviso de que una plantilla importada ha cambiado. Solo cambia la configuración: las
// notas no se tocan.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { postJson, errorText } from './api-client';
import type { GradesData } from '../lib/grades-schema';
import type { PreviewSubject } from '../lib/class-templates';
import { SAVE_FAILED, formatNumber, plural } from './grades-ui';
import type { Mutate } from './grades-ui';

interface Preview {
  code: string;
  name: string;
  note: string;
  version: number;
  subjects: PreviewSubject[];
}

/** Plantillas importadas que han cambiado desde que se aplicaron (código → nombre). */
export function outdatedTemplates(data: GradesData): { code: string; name: string }[] {
  const outdated = new Map<string, string>();
  for (const config of Object.values(data.configs)) {
    const ref = config.template;
    const current = ref && data.templates?.[ref.code];
    if (ref && current && current.version > ref.version) outdated.set(ref.code, current.name);
  }
  return [...outdated].map(([code, name]) => ({ code, name }));
}

/** Aviso de la barra de Notas: la plantilla ha cambiado; se aplica con un toque. */
export function TemplateUpdate({ code, name, busy, mutate }: { code: string; name: string; busy: boolean; mutate: Mutate }) {
  const [error, setError] = useState('');
  return (
    <span className="template-update" role="status">
      <span>
        La plantilla {code} ({name}) ha cambiado.
      </span>
      <button
        type="button"
        className="small"
        disabled={busy}
        onClick={async () => setError((await mutate({ action: 'grades_apply_template', code })) ? '' : SAVE_FAILED)}
      >
        Aplicar
      </button>
      {error && <span className="grades-error">{error}</span>}
    </span>
  );
}

function subjectText(subject: PreviewSubject): string {
  if (subject.method === 'criterios') return `Por criterios · ${plural(subject.tests, 'prueba', 'pruebas')}`;
  return subject.categories.map(category => `${category.name} ${formatNumber(category.percent)} %`).join(' · ');
}

function warnings(subject: PreviewSubject): string[] {
  const list: string[] = [];
  if (subject.upToDate) list.push('Ya la tienes al día.');
  else if (subject.exists) list.push('Sustituye tu configuración (tus notas se quedan).');
  if (subject.custom && !subject.target) list.push('Se crea como asignatura propia.');
  if (subject.moved) list.push(`${plural(subject.moved, 'nota pasa', 'notas pasan')} a la categoría que más pesa.`);
  if (subject.unlinked) list.push(`${plural(subject.unlinked, 'nota se queda', 'notas se quedan')} sin prueba.`);
  if (subject.withoutTest) list.push(`${plural(subject.withoutTest, 'nota no contará', 'notas no contarán')} hasta que le elijas su prueba.`);
  return list;
}

export function TemplateImport({
  allowed,
  busy,
  mutate,
  onDone,
}: {
  /** Asignaturas elegidas en Ajustes (1.º y 2.º): las demás salen sin marcar. */
  allowed: readonly string[];
  busy: boolean;
  mutate: Mutate;
  onDone: (message: string) => void;
}) {
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [chosen, setChosen] = useState<number[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function look(event: FormEvent) {
    event.preventDefault();
    if (!code.trim()) return setError('Escribe el código que te han dado.');
    setLoading(true);
    setError('');
    try {
      const result = await postJson<Preview>('/api/workspace', { action: 'grades_template_get', code });
      setPreview(result);
      setChosen(result.subjects.filter(subject => !subject.upToDate && (subject.custom || allowed.includes(subject.target))).map(subject => subject.index));
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setLoading(false);
    }
  }

  async function apply() {
    if (!preview) return;
    setConfirming(false);
    if (!(await mutate({ action: 'grades_apply_template', code: preview.code, subjects: chosen }))) return setError(SAVE_FAILED);
    onDone(`Plantilla ${preview.code} importada en ${plural(chosen.length, 'asignatura', 'asignaturas')}.`);
  }

  if (!preview) {
    return (
      <form className="grades-form" onSubmit={look}>
        <label>
          Código de la plantilla
          <input value={code} autoFocus maxLength={16} placeholder="Ej.: 2BA" autoCapitalize="characters" onChange={event => setCode(event.target.value)} />
        </label>
        <p className="grades-hint">Trae la configuración de tu clase: categorías, criterios y pruebas. Antes de cambiar nada verás qué trae.</p>
        {error && (
          <p className="grades-error" role="alert">
            {error}
          </p>
        )}
        <div className="actions grades-actions">
          <button className="primary" disabled={loading}>
            {loading ? 'Buscando…' : 'Ver plantilla'}
          </button>
        </div>
      </form>
    );
  }

  const replacing = preview.subjects.filter(subject => chosen.includes(subject.index) && subject.exists);
  return (
    <div className="grades-form template-preview">
      <p className="template-preview-head">
        <strong>{preview.name}</strong> · {preview.code}
        {preview.note && <small>{preview.note}</small>}
      </p>
      <ul className="template-subjects" aria-label="Asignaturas de la plantilla">
        {preview.subjects.map(subject => {
          const notes = warnings(subject);
          const selectable = allowed.includes(subject.target) || subject.custom;
          return (
            <li key={subject.index}>
              <label className="template-subject">
                <input
                  type="checkbox"
                  checked={chosen.includes(subject.index)}
                  onChange={event => setChosen(list => (event.target.checked ? [...list, subject.index] : list.filter(index => index !== subject.index)))}
                />
                <span>
                  <strong>{subject.name}</strong>
                  <small>{subjectText(subject)}</small>
                  {!selectable && <small>No la tienes elegida en Ajustes.</small>}
                  {notes.map(text => (
                    <small key={text} className="template-warning">
                      {text}
                    </small>
                  ))}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {error && (
        <p className="grades-error" role="alert">
          {error}
        </p>
      )}
      {confirming ? (
        <div className="inline-confirm template-confirm" role="group">
          <span>
            Se sustituye la configuración de {plural(replacing.length, 'asignatura', 'asignaturas')} ({replacing.map(subject => subject.name).join(', ')}). Tus notas
            no se borran.
          </span>
          <button type="button" className="danger-button" disabled={busy} onClick={() => void apply()}>
            Sí, sustituir
          </button>
          <button type="button" className="small" autoFocus onClick={() => setConfirming(false)}>
            Cancelar
          </button>
        </div>
      ) : (
        <div className="actions grades-actions">
          <button type="button" className="small" onClick={() => setPreview(null)}>
            Otro código
          </button>
          <button className="primary" type="button" disabled={busy || !chosen.length} onClick={() => (replacing.length ? setConfirming(true) : void apply())}>
            Importar {plural(chosen.length, 'asignatura', 'asignaturas')}
          </button>
        </div>
      )}
    </div>
  );
}
