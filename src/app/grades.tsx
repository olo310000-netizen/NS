'use client';
// Sección Notas: vista general (medias y tarjetas por asignatura) y vista de cada asignatura.
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Plus } from 'lucide-react';
import type { BachilleratoMean, FirstYear, SecondYearMean } from '../lib/grades-math';
import { MAX_CUSTOM_SUBJECTS, defaultSubjectConfig, firstYearSchema, newCustomSubjectId } from '../lib/grades-schema';
import type { GradesData } from '../lib/grades-schema';
import { summarizeGrades } from '../lib/grades-model';
import type { GradeSubject } from '../lib/grades-model';
import SubjectView from './grades-subject';
import { SAVE_FAILED, Tag, TargetText, decimalText, formatGrade, parseDecimal, plural } from './grades-ui';
import type { Mutate } from './grades-ui';

export default function Grades({
  allowed,
  data,
  busy,
  mutate,
}: {
  allowed: string[];
  /** undefined: cargando. null: no se han podido leer. */
  data: GradesData | null | undefined;
  busy: boolean;
  mutate: Mutate;
}) {
  const [openId, setOpenId] = useState('');
  const allowedKey = allowed.join(',');
  const summary = useMemo(() => (data ? summarizeGrades(data, allowedKey.split(',')) : null), [data, allowedKey]);

  if (data === undefined) return <p className="coverage-note">Cargando tus notas…</p>;
  if (!summary) {
    return (
      <section className="panel grades-section">
        <h3>No se han podido cargar tus notas</h3>
        <p>Tus datos no se han cambiado. Recarga la página para intentarlo de nuevo.</p>
      </section>
    );
  }

  function open(id: string) {
    setOpenId(id);
    window.scrollTo({ top: 0 });
  }

  const subject = summary.subjects.find(item => item.id === openId);
  if (subject) {
    return <SubjectView key={subject.id} subject={subject} busy={busy} mutate={mutate} onBack={() => setOpenId('')} />;
  }

  const customCount = summary.subjects.filter(item => item.custom).length;

  return (
    <section className="grades">
      <div className="grades-summary">
        <SecondYearCard second={summary.second} />
        <BachilleratoCard bach={summary.bach} second={summary.second} firstYear={data!.firstYear} busy={busy} mutate={mutate} />
      </div>

      <div className="library-heading">
        <h2>Mis asignaturas</h2>
      </div>
      {summary.subjects.length ? (
        <div className="topic-grid grade-cards">
          {summary.subjects.map(item => (
            <SubjectCard key={item.id} subject={item} onOpen={() => open(item.id)} />
          ))}
        </div>
      ) : (
        <p className="grades-empty">Elige tus asignaturas en Ajustes o añade una propia.</p>
      )}

      <AddCustomSubject count={customCount} busy={busy} mutate={mutate} onCreated={open} />

      <p className="coverage-note">
        La nota de cada asignatura sale de tus notas y de cómo la hayas configurado. «Provisional» quiere decir que aún faltan notas de
        algún trimestre o categoría. Las asignaturas de la PAU se eligen en Ajustes.
      </p>
    </section>
  );
}

function SecondYearCard({ second }: { second: SecondYearMean }) {
  return (
    <article className="panel grade-stat">
      <span className="eyebrow">MEDIA DE 2.º</span>
      <div className="grade-stat-value">
        <strong>{formatGrade(second.value)}</strong>
        {second.value !== null && second.provisional && <Tag tone="provisional">Provisional</Tag>}
      </div>
      <p>
        {second.value === null
          ? 'Añade notas en tus asignaturas para ver tu media.'
          : `Media de ${plural(second.count, 'asignatura', 'asignaturas')} con notas.`}
        {second.value !== null && second.provisional && ' Aún faltan notas en alguna asignatura.'}
      </p>
    </article>
  );
}

function BachilleratoCard({
  bach,
  second,
  firstYear,
  busy,
  mutate,
}: {
  bach: BachilleratoMean;
  second: SecondYearMean;
  firstYear: FirstYear;
  busy: boolean;
  mutate: Mutate;
}) {
  const [editing, setEditing] = useState(false);

  let explanation: string;
  if (firstYear.mean === null) explanation = 'Añade tu media de 1.º para calcularla.';
  else if (second.value === null) explanation = 'Falta la media de 2.º: añade notas en tus asignaturas.';
  else if (bach.approximate) explanation = 'Aproximada: (1.º + 2.º) / 2. Añade cuántas asignaturas tuviste en 1.º para calcularla como la oficial.';
  else explanation = `Media de las ${firstYear.subjects! + second.count} asignaturas de los dos cursos (${firstYear.subjects} de 1.º y ${second.count} de 2.º).`;

  return (
    <article className="panel grade-stat">
      <span className="eyebrow">MEDIA DE BACHILLERATO</span>
      <div className="grade-stat-value">
        <strong>{formatGrade(bach.value)}</strong>
        {bach.value !== null && bach.approximate && <Tag>Aproximada</Tag>}
        {bach.value !== null && bach.provisional && <Tag tone="provisional">Provisional</Tag>}
      </div>
      <p>{explanation}</p>
      {firstYear.mean !== null && !editing && (
        <p className="grades-hint">
          1.º: {formatGrade(firstYear.mean)}
          {firstYear.subjects !== null && ` · ${plural(firstYear.subjects, 'asignatura', 'asignaturas')}`}
        </p>
      )}
      {editing ? (
        <FirstYearForm firstYear={firstYear} busy={busy} mutate={mutate} onClose={() => setEditing(false)} />
      ) : (
        <button className="text-button" onClick={() => setEditing(true)}>
          {firstYear.mean === null ? 'Añadir media de 1.º' : 'Cambiar media de 1.º'}
        </button>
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
        <button className="primary" disabled={busy}>
          Guardar
        </button>
        <button type="button" className="small" onClick={onClose}>
          Cancelar
        </button>
        {firstYear.mean !== null && (
          <button type="button" className="small" disabled={busy} onClick={() => void save({ mean: null, subjects: null })}>
            Quitar media de 1.º
          </button>
        )}
      </div>
    </form>
  );
}

function SubjectCard({ subject, onOpen }: { subject: GradeSubject; onOpen: () => void }) {
  const { final, hasMarks } = subject.score;
  return (
    <button className="subject-card grade-card" style={{ background: subject.color }} onClick={onOpen}>
      <strong>{subject.name}</strong>
      {hasMarks ? <span className="grade-card-mark">{formatGrade(final.value)}</span> : <span className="grade-card-mark no-marks">Sin notas</span>}
      <span className="grade-card-meta">
        {final.value !== null && final.provisional && <Tag tone="provisional">Provisional</Tag>}
        <TargetText value={final.value} target={subject.config.courseTarget} />
        {!subject.config.countsForMean && <span>No cuenta para la media</span>}
      </span>
    </button>
  );
}

function AddCustomSubject({
  count,
  busy,
  mutate,
  onCreated,
}: {
  count: number;
  busy: boolean;
  mutate: Mutate;
  onCreated: (id: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  if (count >= MAX_CUSTOM_SUBJECTS) {
    return <p className="grades-hint">Ya tienes {MAX_CUSTOM_SUBJECTS} asignaturas propias, que es el máximo.</p>;
  }
  if (!adding) {
    return (
      <button className="text-button" onClick={() => setAdding(true)}>
        <Plus size={15} /> Añadir asignatura propia
      </button>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError('Escribe el nombre de la asignatura.');
    const id = newCustomSubjectId();
    if (await mutate({ action: 'grades_save_subject', subject: id, config: defaultSubjectConfig(name.trim()) })) {
      setAdding(false);
      setName('');
      setError('');
      onCreated(id);
    } else {
      setError(SAVE_FAILED);
    }
  }

  return (
    <form className="panel grades-section grades-new-subject" onSubmit={submit}>
      <label>
        Nombre de la asignatura
        <input value={name} maxLength={60} autoFocus placeholder="Ej.: Latín II, Religión, Psicología…" onChange={event => setName(event.target.value)} />
      </label>
      <p className="grades-hint">Para optativas y asignaturas que no son de la PAU. Luego podrás configurar cómo te evalúan.</p>
      {error && (
        <p className="grades-error" role="alert">
          {error}
        </p>
      )}
      <div className="actions grades-actions">
        <button className="primary" disabled={busy}>
          Añadir asignatura
        </button>
        <button
          type="button"
          className="small"
          onClick={() => {
            setAdding(false);
            setError('');
          }}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
