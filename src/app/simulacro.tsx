'use client';
/**
 * Simulacros del Plan de estudio: elegir (asignatura, temas, origen, ejercicios, duración y
 * nivel), hacerlo (un ejercicio por vista con flechas, cronómetro y respuesta escrita o en
 * foto) y la corrección de la IA (nota por ejercicio y sobre 10, qué está bien y qué falla).
 * Las respuestas se guardan en el navegador mientras se hace (localStorage); las fotos, no.
 */
import { ArrowLeft, Camera, Check, ChevronLeft, ChevronRight, ExternalLink, Library, Loader2, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { examStructure } from '../lib/exam-structure';
import { pauTopicName, type PauExercise } from '../lib/pau-model';
import { exerciseOutOfSyllabus } from '../lib/pau-syllabus';
import { SIMULACRO_MAX_EXERCISES } from '../lib/simulacro';
import type { SimExercise, SimResult, Simulacro } from '../lib/study-store';
import { AI_LIMITS } from '../lib/ai/config';
import { colors, subjects } from '../lib/subjects';
import { errorText, postJson, ApiError } from './api-client';
import { Markdown } from './ai-markdown';
import { firstImage, PhotoError, preparePhoto } from './ai-photo';
import { ConfirmButton, Modal, Tabs } from './grades-ui';
import { usePauLibrary } from './pau-library';
import { toneStyle } from './tone';

export type SimulacroStart = { subject: string; topics: string[]; planId?: string };
type Costs = { plan: number; generate: number; correct: number };

const questions = (n: number) => `${n} ${n === 1 ? 'pregunta' : 'preguntas'}`;
const points = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
const clock = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(s % 60).padStart(2, '0');
};
const levelLabel = (level: number) =>
  level === 8 ? 'como la PAU' : level > 8 ? 'más difícil que la PAU' : level <= 3 ? 'básico' : level <= 5 ? 'intermedio' : 'cerca de la PAU';

// ---------- Elegir ----------

export function SimulacroForm({
  start,
  subjectIds,
  course,
  costs,
  remaining,
  onClose,
  onCreated,
}: {
  start: SimulacroStart;
  subjectIds: string[];
  course: 1 | 2;
  costs?: Costs;
  remaining: number | null;
  onClose: () => void;
  onCreated: (simulacro: Simulacro) => void;
}) {
  const [subject, setSubject] = useState(start.subject || subjectIds[0] || '');
  const structure = course === 2 ? examStructure(subject) : null;
  const [origin, setOrigin] = useState<'real' | 'ia'>(structure ? 'real' : 'ia');
  const [topics, setTopics] = useState<string[]>(start.subject === subject ? start.topics : []);
  const [count, setCount] = useState(4);
  const [minutes, setMinutes] = useState(structure?.minutes ?? 60);
  const [level, setLevel] = useState(8);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const library = usePauLibrary(course === 2 ? subject : '', () => {});
  const options = useMemo(
    () => (course === 2 ? library.topics.filter(topic => !exerciseOutOfSyllabus(subject, [topic])) : []),
    [library.topics, subject, course],
  );
  const whole = origin === 'real' && structure?.mode === 'exam';
  const max = origin === 'ia' ? AI_LIMITS.study.maxGenerated : SIMULACRO_MAX_EXERCISES;

  const changeSubject = (id: string) => {
    setSubject(id);
    setTopics([]);
    const next = course === 2 ? examStructure(id) : null;
    if (!next) setOrigin('ia');
    setMinutes(next?.minutes ?? 60);
  };
  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await postJson<{ simulacro: Simulacro }>('/api/plan', {
        action: 'simulacro',
        subject,
        topics,
        origin,
        count: Math.min(count, max),
        minutes,
        level,
        ...(start.planId && start.subject === subject ? { planId: start.planId } : {}),
      });
      onCreated(result.simulacro);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Modal title="Simulacro" onClose={busy ? () => {} : onClose}>
      <form
        className="grades-form sim-form"
        onSubmit={event => {
          event.preventDefault();
          void create();
        }}
      >
        <div className="form-grid">
          <label>
            Asignatura
            <select value={subject} onChange={event => changeSubject(event.target.value)} disabled={busy}>
              {subjectIds.map(id => (
                <option key={id} value={id}>
                  {subjects[id] ?? id}
                </option>
              ))}
            </select>
          </label>
          <label>
            Duración
            <select value={minutes} onChange={event => setMinutes(Number(event.target.value))} disabled={busy}>
              {[15, 30, 45, 60, 90, 120].map(m => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="sim-origin segmented" role="group" aria-label="Origen de los ejercicios">
          <button
            type="button"
            className={origin === 'real' ? 'selected' : ''}
            aria-pressed={origin === 'real'}
            disabled={!structure || busy}
            onClick={() => setOrigin('real')}
          >
            Exámenes reales
          </button>
          <button type="button" className={origin === 'ia' ? 'selected' : ''} aria-pressed={origin === 'ia'} disabled={busy} onClick={() => setOrigin('ia')}>
            Generados por IA
          </button>
        </div>
        {!!options.length && (
          <div className="sim-topics">
            <span className="plan-label">Temas {topics.length ? `· ${topics.length}` : '(si no eliges, todos)'}</span>
            <div className="plan-chips">
              {options.map(topic => (
                <button
                  key={topic}
                  type="button"
                  className={topics.includes(topic) ? 'chip on' : 'chip'}
                  aria-pressed={topics.includes(topic)}
                  disabled={busy}
                  onClick={() => setTopics(t => (t.includes(topic) ? t.filter(x => x !== topic) : [...t, topic].slice(0, 12)))}
                >
                  {pauTopicName(topic)}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="form-grid">
          {whole ? (
            <p className="sim-hint">Un examen completo, como el de la PAU.</p>
          ) : (
            <label>
              Ejercicios
              <select value={Math.min(count, max)} onChange={event => setCount(Number(event.target.value))} disabled={busy}>
                {Array.from({ length: max }, (_, i) => i + 1).map(n => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          {origin === 'ia' && (
            <label>
              Nivel {level} · {levelLabel(level)}
              <input type="range" min={1} max={10} value={level} onChange={event => setLevel(Number(event.target.value))} disabled={busy} />
            </label>
          )}
        </div>
        {error && (
          <p className="plan-note error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          {busy && origin === 'ia' ? (
            <small className="sim-cost">Puede tardar un minuto.</small>
          ) : (
            <small className="sim-cost">
              {origin === 'ia' ? `Prepararlo gasta ${questions(costs?.generate ?? AI_LIMITS.study.generateCost)}` : 'Prepararlo no gasta preguntas'}; corregir,{' '}
              {questions(costs?.correct ?? AI_LIMITS.study.correctCost)} por ejercicio{remaining !== null ? ` · te quedan ${remaining}` : ''}.
            </small>
          )}
          <button type="submit" className="primary" disabled={busy || !subject}>
            {busy ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
            {busy ? (origin === 'ia' ? 'La IA lo está preparando…' : 'Preparando…') : 'Empezar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------- Enunciados ----------

function RealStatement({ exercise }: { exercise: PauExercise }) {
  return (
    <div className="sim-statement">
      {exercise.context && <p>{exercise.context}</p>}
      {exercise.pdf ? (
        <iframe title={exercise.number} className="sheet-view" src={exercise.pdf} loading="lazy" />
      ) : exercise.statement && exercise.statement.origin !== 'automatica' ? (
        <p className="sim-text">{exercise.statement.text}</p>
      ) : exercise.images.length ? (
        exercise.images.map(src => <img key={src} src={src} alt={'Enunciado · ' + exercise.number} />)
      ) : exercise.statement ? (
        <pre>{exercise.statement.text}</pre>
      ) : null}
      <a className="text-button" href={exercise.original} target="_blank" rel="noreferrer">
        Examen original {exercise.page ? '· pág. ' + exercise.page : ''} <ExternalLink size={13} />
      </a>
    </div>
  );
}

function Statement({ simulacro, exercise }: { simulacro: Simulacro; exercise: SimExercise }) {
  const library = usePauLibrary(exercise.kind === 'real' ? simulacro.subject : '', () => {});
  if (exercise.kind === 'ia')
    return (
      <div className="sim-statement">
        <Markdown text={exercise.statement} />
      </div>
    );
  const found = library.exercises.find(e => e.id === exercise.id);
  if (!found)
    return (
      <p className="plan-loading" aria-busy={library.loading}>
        {library.loading || !library.indexLoaded ? 'Cargando…' : 'No se encuentra este ejercicio.'}
      </p>
    );
  return <RealStatement exercise={found} />;
}

function ExerciseHead({ simulacro, index, extra }: { simulacro: Simulacro; index: number; extra?: ReactNode }) {
  const exercise = simulacro.exercises[index];
  return (
    <div className="sim-exercise-head">
      <span className="exercise-index tone" style={toneStyle(colors[simulacro.subject])}>
        {String(index + 1).padStart(2, '0')}
      </span>
      <div>
        <h3>{exercise.part}</h3>
        <p>
          {points(exercise.points)} {exercise.points === 1 ? 'punto' : 'puntos'}
          {exercise.kind === 'ia' && exercise.topic ? ' · ' + exercise.topic : ''}
        </p>
      </div>
      {exercise.kind === 'ia' && <span className="sim-ai-tag">Generado por IA</span>}
      {extra}
    </div>
  );
}

// ---------- Hacer el simulacro ----------

type Saved = { started: number; answers: Record<string, string> };
const storageKey = (id: string) => 'norte-simulacro-' + id;
function readSaved(id: string): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(id)) ?? 'null');
    if (saved && typeof saved.started === 'number') return { started: saved.started, answers: saved.answers ?? {} };
  } catch {}
  return { started: Date.now(), answers: {} };
}

export function SimulacroRunner({
  simulacro,
  costs,
  onBack,
  onFinished,
}: {
  simulacro: Simulacro;
  costs?: Costs;
  onBack: () => void;
  onFinished: (simulacro: Simulacro) => void;
}) {
  const [saved, setSaved] = useState<Saved>(() => readSaved(simulacro.id));
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Record<string, SimResult>>(simulacro.results);
  const [at, setAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [asking, setAsking] = useState(false);
  const [correcting, setCorrecting] = useState<number | null>(null);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const total = simulacro.exercises.length;
  const exercise = simulacro.exercises[at];
  const key = String(at);
  const photoFirst = examStructure(simulacro.subject)?.answer === 'foto';
  const elapsed = (now - saved.started) / 1000;
  const limit = simulacro.minutes * 60;

  useEffect(() => {
    localStorage.setItem(storageKey(simulacro.id), JSON.stringify(saved));
  }, [saved]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  // ← → para cambiar de ejercicio, salvo escribiendo.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if ((event.target as HTMLElement | null)?.closest('input, select, textarea') || document.querySelector('.overlay')) return;
      setAt(i => Math.max(0, Math.min(total - 1, i + (event.key === 'ArrowLeft' ? -1 : 1))));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total]);

  const answered = (i: number) => !!(saved.answers[String(i)]?.trim() || photos[String(i)]);
  const pending = simulacro.exercises.map((_, i) => i).filter(i => !results[String(i)]);
  const toCorrect = pending.filter(answered);
  const blank = pending.length - toCorrect.length;

  const attach = async (file: File | null) => {
    if (!file) return;
    try {
      const data = await preparePhoto(file);
      setPhotos(p => ({ ...p, [key]: data }));
    } catch (e) {
      setError(e instanceof PhotoError ? e.message : 'No se ha podido abrir la foto. Prueba con otra.');
    }
  };

  const finish = async () => {
    setAsking(false);
    setError('');
    const got = { ...results };
    try {
      for (const i of pending) {
        setCorrecting(i);
        const answer = saved.answers[String(i)] ?? '';
        const photo = photos[String(i)];
        const result = await postJson<{ result: SimResult }>('/api/plan', {
          action: 'correct',
          id: simulacro.id,
          index: i,
          answer: answer.slice(0, AI_LIMITS.study.answerChars),
          ...(photo ? { photo } : {}),
        });
        got[String(i)] = result.result;
        setResults({ ...got });
      }
      const seconds = Math.min(6 * 3600, Math.round(elapsed));
      const done = await postJson<{ simulacro: Simulacro }>('/api/plan', { action: 'finish', id: simulacro.id, seconds });
      localStorage.removeItem(storageKey(simulacro.id));
      onFinished(done.simulacro);
    } catch (e) {
      setError(errorText(e) + (e instanceof ApiError && Object.keys(got).length ? ' Lo ya corregido se queda guardado.' : ''));
      setCorrecting(null);
    }
  };

  const busy = correcting !== null;
  const corrected = results[key];
  return (
    <div className="sim-runner panel">
      <header className="sim-head">
        <button
          type="button"
          className="icon"
          aria-label="Salir (tus respuestas se quedan guardadas)"
          title="Salir: tus respuestas escritas se quedan guardadas"
          onClick={onBack}
          disabled={busy}
        >
          <ArrowLeft size={17} />
        </button>
        <div className="sim-title">
          <strong>{subjects[simulacro.subject] ?? simulacro.subject}</strong>
          <span>
            Ejercicio {at + 1} de {total}
          </span>
        </div>
        <div className="sim-dots" role="group" aria-label="Ejercicios">
          {simulacro.exercises.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-current={i === at ? 'step' : undefined}
              className={(i === at ? 'current ' : '') + (results[String(i)] ? 'done' : answered(i) ? 'answered' : '')}
              onClick={() => setAt(i)}
              aria-label={`Ejercicio ${i + 1}${answered(i) ? ', respondido' : ''}`}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <span className={'sim-clock' + (elapsed > limit ? ' over' : '')} role="timer" aria-label="Tiempo">
          {clock(elapsed)} <small>/ {clock(limit)}</small>
        </span>
        <button type="button" className="primary" disabled={busy} onClick={() => setAsking(true)}>
          <Check size={16} /> Terminar
        </button>
      </header>
      {asking && (
        <div className="plan-banner" role="group" aria-label="Terminar el simulacro">
          <span>
            {toCorrect.length
              ? `Se corrigen ${toCorrect.length} ${toCorrect.length === 1 ? 'ejercicio' : 'ejercicios'} (${questions(toCorrect.length * (costs?.correct ?? AI_LIMITS.study.correctCost))}).`
              : 'No has respondido ninguno.'}
            {blank ? ` ${blank} sin responder cuentan 0.` : ''}
          </span>
          <button type="button" className="small" onClick={() => setAsking(false)}>
            Seguir
          </button>
          <button type="button" className="primary" onClick={() => void finish()}>
            Corregir
          </button>
        </div>
      )}
      {busy && (
        <p className="plan-note" role="status">
          <Loader2 size={15} className="spin" /> Corrigiendo el ejercicio {correcting! + 1}…
        </p>
      )}
      {error && (
        <p className="plan-note error" role="alert">
          {error}
        </p>
      )}
      <div className="sim-body">
        <section className="sim-exercise">
          <ExerciseHead simulacro={simulacro} index={at} />
          <div className="sim-scroll">
            <Statement simulacro={simulacro} exercise={exercise} />
          </div>
        </section>
        <section className="sim-answer">
          <div className="sim-answer-head">
            <h3>Tu respuesta</h3>
            {corrected && <span className="sim-ai-tag">Corregido</span>}
          </div>
          <textarea
            value={saved.answers[key] ?? ''}
            disabled={busy || !!corrected}
            maxLength={AI_LIMITS.study.answerChars}
            placeholder={
              photoFirst
                ? 'Haz una foto de tu lámina (y escribe aquí si quieres añadir algo).'
                : 'Escribe tu respuesta. Fórmulas como x^2, sqrt(x) o $\\frac{a}{b}$.'
            }
            onChange={event => setSaved(s => ({ ...s, answers: { ...s.answers, [key]: event.target.value } }))}
          />
          <div className="sim-answer-tools">
            {photos[key] ? (
              <span className="sim-photo">
                <img src={photos[key]} alt="Tu foto" />
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Quitar la foto"
                  disabled={busy || !!corrected}
                  onClick={() => setPhotos(p => ({ ...p, [key]: '' }))}
                >
                  <X size={14} />
                </button>
              </span>
            ) : (
              <button type="button" className="small" disabled={busy || !!corrected} onClick={() => fileInput.current?.click()}>
                <Camera size={15} /> {photoFirst ? 'Foto de tu lámina' : 'Foto de tu hoja'}
              </button>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              hidden
              onChange={event => {
                void attach(firstImage(event.target.files));
                event.target.value = '';
              }}
            />
            <small>Con foto gasta además 1 foto de tu cupo. La foto no se guarda.</small>
          </div>
          <div className="sim-arrows">
            <button type="button" className="small" disabled={at === 0} onClick={() => setAt(at - 1)}>
              <ChevronLeft size={15} /> Anterior
            </button>
            <button type="button" className="small" disabled={at >= total - 1} onClick={() => setAt(at + 1)}>
              Siguiente <ChevronRight size={15} />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

// ---------- Corrección ----------

export function SimulacroResult({
  simulacro,
  onBack,
  onOpenExercise,
  onDeleted,
}: {
  simulacro: Simulacro;
  onBack: () => void;
  onOpenExercise: (card: { subject: string; id: string }) => void;
  onDeleted: () => void;
}) {
  const [at, setAt] = useState(0);
  const [tab, setTab] = useState<'correccion' | 'enunciado' | 'solucion'>('correccion');
  const [error, setError] = useState('');
  const exercise = simulacro.exercises[at];
  const result = simulacro.results[String(at)];
  const score = simulacro.score ?? 0;
  const tabs = [
    { id: 'correccion' as const, label: 'Corrección' },
    { id: 'enunciado' as const, label: 'Enunciado' },
    ...(exercise.kind === 'ia' ? [{ id: 'solucion' as const, label: 'Solución' }] : []),
  ];
  const view = tab === 'solucion' && exercise.kind !== 'ia' ? 'correccion' : tab;
  return (
    <div className="sim-runner panel sim-result">
      <header className="sim-head">
        <button type="button" className="icon" aria-label="Volver" onClick={onBack}>
          <ArrowLeft size={17} />
        </button>
        <div className="sim-title">
          <strong>{subjects[simulacro.subject] ?? simulacro.subject}</strong>
          <span>
            {simulacro.origin === 'ia' ? `Generado por IA · nivel ${simulacro.level}` : 'Exámenes reales'}
            {simulacro.seconds ? ` · ${clock(simulacro.seconds)}` : ''}
          </span>
        </div>
        <span className={'sim-total ' + (score >= 5 ? 'pass' : 'fail')} aria-label={`Nota: ${points(score)} sobre 10`}>
          {points(score)}
          <small>/10</small>
        </span>
        <ConfirmButton
          label="Borrar"
          question="¿Borrar este simulacro?"
          onConfirm={async () => {
            try {
              await postJson('/api/plan', { action: 'delete_simulacro', id: simulacro.id });
              onDeleted();
            } catch (e) {
              setError(errorText(e));
            }
          }}
        />
      </header>
      {error && (
        <p className="plan-note error" role="alert">
          {error}
        </p>
      )}
      <div className="sim-body result">
        <div className="sim-list" role="group" aria-label="Ejercicios">
          {simulacro.exercises.map((e, i) => {
            const r = simulacro.results[String(i)];
            return (
              <button key={i} type="button" className={i === at ? 'current' : ''} aria-current={i === at ? 'true' : undefined} onClick={() => setAt(i)}>
                <span>{e.part}</span>
                <span className="sim-pts">
                  {points(r?.score ?? 0)} / {points(e.points)}
                </span>
              </button>
            );
          })}
        </div>
        <section className="sim-exercise">
          <ExerciseHead
            simulacro={simulacro}
            index={at}
            extra={
              exercise.kind === 'real' ? (
                <button type="button" className="small" onClick={() => onOpenExercise({ subject: simulacro.subject, id: exercise.id })}>
                  <Library size={14} /> Ver en la Biblioteca
                </button>
              ) : undefined
            }
          />
          <Tabs tabs={tabs} value={view} onChange={setTab} label="Ejercicio" />
          <div className="sim-scroll">
            {view === 'enunciado' ? (
              <Statement simulacro={simulacro} exercise={exercise} />
            ) : view === 'solucion' && exercise.kind === 'ia' ? (
              <div className="sim-statement">
                <Markdown text={exercise.solution || 'Sin solución.'} />
                {exercise.criteria && (
                  <>
                    <h4>Criterios</h4>
                    <Markdown text={exercise.criteria} />
                  </>
                )}
              </div>
            ) : (
              <div className="sim-feedback">
                <p className="sim-score-line">
                  <b>{points(result?.score ?? 0)}</b> de {points(exercise.points)} {exercise.points === 1 ? 'punto' : 'puntos'}
                </p>
                {result?.good && (
                  <div className="sim-good">
                    <h4>Bien</h4>
                    <Markdown text={result.good} />
                  </div>
                )}
                {result?.wrong && (
                  <div className="sim-wrong">
                    <h4>Falla</h4>
                    <Markdown text={result.wrong} />
                  </div>
                )}
                {result?.tip && (
                  <div className="sim-tip">
                    <h4>Para la próxima</h4>
                    <Markdown text={result.tip} />
                  </div>
                )}
                {(result?.answer || result?.photo) && (
                  <div className="sim-your">
                    <h4>Tu respuesta</h4>
                    {result.answer && <p className="sim-text">{result.answer}</p>}
                    {result.photo && <p className="sim-hint">(con una foto, que no se guarda)</p>}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
      <footer className="sim-foot">
        <small>Corregido por IA: puede equivocarse. Compáralo con la solución y los criterios.</small>
      </footer>
    </div>
  );
}
