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
import { Composer } from './ai-chat';
import { DictateButton, appendDictation } from './ai-dictate';
import { Markdown } from './ai-markdown';
import { PhotoError, preparePhoto } from './ai-photo';
import { ExamStatement } from './exam-statement';
import { ConfirmButton, Modal, Tabs } from './grades-ui';
import { usePauLibrary } from './pau-library';
import { toneStyle } from './tone';

/** notes: lo que especifica el alumno (el texto libre del plan, si viene de uno). */
export type SimulacroStart = { subject: string; topics: string[]; planId?: string; notes?: string };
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
  const [notes, setNotes] = useState(start.notes ?? '');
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
        notes: notes.trim(),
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
        <label className="sim-notes">
          Especifica (opcional)
          <textarea
            rows={2}
            maxLength={300}
            value={notes}
            disabled={busy}
            placeholder="Por ejemplo: solo integrales por partes y cambio de variable"
            onChange={event => setNotes(event.target.value)}
          />
        </label>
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

function RealStatement({ exercise, transcript, subject }: { exercise: PauExercise; transcript?: string; subject: string }) {
  const [original, setOriginal] = useState(false);
  useEffect(() => setOriginal(false), [exercise.id]);
  return (
    <div className="sim-statement">
      {exercise.context && <p>{exercise.context}</p>}
      {transcript && !original ? (
        <ExamStatement text={transcript} subject={subject} images={exercise.images} alt={'Enunciado · ' + exercise.number} />
      ) : exercise.pdf ? (
        <iframe title={exercise.number} className="sheet-view" src={exercise.pdf} loading="lazy" />
      ) : exercise.statement && exercise.statement.origin !== 'automatica' ? (
        <p className="sim-text">{exercise.statement.text}</p>
      ) : exercise.images.length ? (
        exercise.images.map(src => <img key={src} src={src} alt={'Enunciado · ' + exercise.number} />)
      ) : exercise.statement ? (
        <pre>{exercise.statement.text}</pre>
      ) : null}
      <div className="sim-source">
        {transcript && (
          <button type="button" className="text-button" onClick={() => setOriginal(o => !o)}>
            {original ? 'Ver texto' : 'Ver original'}
          </button>
        )}
        <a className="text-button" href={exercise.original} target="_blank" rel="noreferrer">
          Examen original {exercise.page ? '· pág. ' + exercise.page : ''} <ExternalLink size={13} />
        </a>
      </div>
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
  return <RealStatement exercise={found} transcript={library.transcript(found.id)} subject={simulacro.subject} />;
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

/** Lo que va escribiendo el alumno en el mini chat de cada ejercicio (en el navegador; las fotos, solo en memoria). */
type Saved = { started: number; answers: Record<string, string[]> };
const storageKey = (id: string) => 'norte-simulacro-' + id;
function readSaved(id: string): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(id)) ?? 'null');
    if (saved && typeof saved.started === 'number') {
      const answers: Record<string, string[]> = {};
      // Antes, una sola respuesta por ejercicio (texto).
      for (const [key, value] of Object.entries((saved.answers ?? {}) as Record<string, unknown>)) {
        const list = Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && !!v.trim()) : typeof value === 'string' && value.trim() ? [value] : [];
        if (list.length) answers[key] = list;
      }
      return { started: saved.started, answers };
    }
  } catch {}
  return { started: Date.now(), answers: {} };
}
const answerOf = (saved: Saved, index: number) => (saved.answers[String(index)] ?? []).join('\n\n');
const ANSWER_CHARS = AI_LIMITS.study.answerChars;
const SHEET_PHOTOS = AI_LIMITS.study.sheetPhotos;
const listOf = (numbers: number[]) => (numbers.length === 1 ? `el ${numbers[0]}` : `el ${numbers.slice(0, -1).join(', el ')} y el ${numbers.at(-1)}`);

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
  const [draft, setDraft] = useState('');
  const [preparing, setPreparing] = useState(false);
  // Terminar: preguntar cómo corregir, o subir las fotos de la hoja.
  const [step, setStep] = useState<'ask' | 'sheet' | null>(null);
  const [sheet, setSheet] = useState<string[]>([]);
  const [missing, setMissing] = useState<number[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const sheetInput = useRef<HTMLInputElement>(null);
  const total = simulacro.exercises.length;
  const exercise = simulacro.exercises[at];
  const key = String(at);
  const photoFirst = examStructure(simulacro.subject)?.answer === 'foto';
  const elapsed = (now - saved.started) / 1000;
  const limit = simulacro.minutes * 60;
  const busy = !!status;
  const messages = saved.answers[key] ?? [];
  const corrected = results[key];
  const correctCost = costs?.correct ?? AI_LIMITS.study.correctCost;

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
  // El mini chat, siempre al final.
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [at, messages.length, photos[key]]);

  const answered = (i: number) => !!(answerOf(saved, i).trim() || photos[String(i)]);
  const pending = simulacro.exercises.map((_, i) => i).filter(i => !results[String(i)]);
  const toCorrect = pending.filter(answered);
  const blank = pending.length - toCorrect.length;

  const send = () => {
    const text = draft.trim();
    if (!text || corrected) return;
    const next = [...messages, text];
    if (next.join('\n\n').length > ANSWER_CHARS) {
      setError(`Tu respuesta a este ejercicio es demasiado larga (máximo ${ANSWER_CHARS} caracteres).`);
      return;
    }
    setSaved(s => ({ ...s, answers: { ...s.answers, [key]: next } }));
    setDraft('');
    setError('');
  };
  const removeMessage = (n: number) => setSaved(s => ({ ...s, answers: { ...s.answers, [key]: messages.filter((_, i) => i !== n) } }));
  const photoOf = async (file: File): Promise<string | null> => {
    try {
      return await preparePhoto(file);
    } catch (e) {
      setError(e instanceof PhotoError ? e.message : 'No se ha podido abrir la foto. Prueba con otra.');
      return null;
    }
  };
  const attach = async (file: File) => {
    const target = key;
    setPreparing(true);
    const data = await photoOf(file);
    setPreparing(false);
    if (data) setPhotos(p => ({ ...p, [target]: data }));
  };
  const addSheet = async (files: FileList | null) => {
    const images = Array.from(files ?? []).filter(file => file.type.startsWith('image/')).slice(0, SHEET_PHOTOS - sheet.length);
    setPreparing(true);
    for (const file of images) {
      const data = await photoOf(file);
      if (data) setSheet(s => [...s, data].slice(0, SHEET_PHOTOS));
    }
    setPreparing(false);
  };

  /** Corrige uno a uno lo respondido en el mini chat. */
  const correctChat = async (indices: number[], got: Record<string, SimResult>) => {
    for (const i of indices) {
      setStatus(`Corrigiendo el ejercicio ${i + 1}…`);
      const photo = photos[String(i)];
      const result = await postJson<{ result: SimResult }>('/api/plan', {
        action: 'correct',
        id: simulacro.id,
        index: i,
        answer: answerOf(saved, i).slice(0, ANSWER_CHARS),
        ...(photo ? { photo } : {}),
      });
      got[String(i)] = result.result;
      setResults({ ...got });
    }
  };
  /**
   * Terminar: lo del mini chat, uno a uno; con fotos de la hoja, el resto de una vez. Si en la
   * hoja falta alguno, se puede responder en el chat antes de cerrar. Lo no respondido cuenta 0.
   */
  const finish = async (withSheet: string[] | null) => {
    setStep(null);
    setError('');
    setMissing([]);
    const got = { ...results };
    try {
      await correctChat(pending.filter(answered), got);
      const rest = pending.filter(i => !got[String(i)]);
      if (withSheet && rest.length) {
        setStatus('Leyendo tu hoja y corrigiendo…');
        const sheetResult = await postJson<{ results: Record<string, SimResult>; missing: number[] }>('/api/plan', {
          action: 'correct_sheet',
          id: simulacro.id,
          photos: withSheet,
        });
        Object.assign(got, sheetResult.results);
        setResults({ ...got });
        setSheet([]);
        if (sheetResult.missing.length) {
          setMissing(sheetResult.missing);
          setAt(sheetResult.missing[0]);
          setStatus('');
          return;
        }
      }
      setStatus('Calculando la nota…');
      const seconds = Math.min(6 * 3600, Math.round(elapsed));
      const done = await postJson<{ simulacro: Simulacro }>('/api/plan', { action: 'finish', id: simulacro.id, seconds });
      localStorage.removeItem(storageKey(simulacro.id));
      onFinished(done.simulacro);
    } catch (e) {
      const kept = Object.keys(got).length > Object.keys(simulacro.results).length;
      setError(errorText(e) + (e instanceof ApiError && kept ? ' Lo ya corregido se queda guardado.' : ''));
      setStatus('');
    }
  };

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
              aria-label={`Ejercicio ${i + 1}${results[String(i)] ? ', corregido' : answered(i) ? ', respondido' : ''}`}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <button type="button" className="primary" disabled={busy} onClick={() => setStep('ask')}>
          <Check size={16} /> Terminar
        </button>
      </header>
      {step === 'ask' && (
        <div className="plan-banner" role="group" aria-label="Terminar el simulacro">
          <span>
            {toCorrect.length
              ? `Se corrigen ${toCorrect.length} ${toCorrect.length === 1 ? 'ejercicio' : 'ejercicios'} (${questions(toCorrect.length * correctCost)}).`
              : 'No has respondido ninguno aquí.'}
            {blank ? ` ${blank} sin responder cuentan 0, salvo que subas tu hoja.` : ''}
          </span>
          <button type="button" className="small" onClick={() => setStep(null)}>
            Seguir
          </button>
          {!!blank && (
            <button type="button" className="small" onClick={() => setStep('sheet')}>
              <Camera size={14} /> Fotos de mi hoja
            </button>
          )}
          <button type="button" className="primary" onClick={() => void finish(null)}>
            Corregir
          </button>
        </div>
      )}
      {!!missing.length && !busy && (
        <div className="plan-banner" role="status">
          <span>
            En tu hoja no he encontrado {listOf(missing.map(i => i + 1))}: respóndelos aquí o termina (cuentan 0).
          </span>
          <button type="button" className="primary" onClick={() => void finish(null)}>
            Terminar
          </button>
        </div>
      )}
      {busy && (
        <p className="plan-note" role="status">
          <Loader2 size={15} className="spin" /> {status}
        </p>
      )}
      {error && (
        <p className="plan-note error" role="alert">
          {error}
        </p>
      )}
      <div className="sim-body run">
        <section className="sim-exercise">
          <ExerciseHead
            simulacro={simulacro}
            index={at}
            extra={
              <div className="sim-nav">
                <button type="button" className="icon-button" aria-label="Ejercicio anterior" disabled={at === 0} onClick={() => setAt(at - 1)}>
                  <ChevronLeft size={17} />
                </button>
                <span className={'sim-clock' + (elapsed > limit ? ' over' : '')} role="timer" aria-label="Tiempo">
                  {clock(elapsed)} <small>/ {clock(limit)}</small>
                </span>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Ejercicio siguiente"
                  disabled={at >= total - 1}
                  onClick={() => setAt(at + 1)}
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            }
          />
          <div className="sim-scroll">
            <Statement simulacro={simulacro} exercise={exercise} />
          </div>
        </section>
        <section className="sim-chat" aria-label={`Tu respuesta al ejercicio ${at + 1}`}>
          <div className="sim-chat-log" ref={log}>
            {corrected ? (
              <p className="sim-chat-empty">Corregido. Verás la nota al terminar.</p>
            ) : !messages.length && !photos[key] ? (
              <p className="sim-chat-empty">
                {photoFirst ? 'Haz una foto de tu lámina' : 'Escribe, dicta o haz una foto de tu respuesta'}. Se corrige al terminar.
              </p>
            ) : null}
            {messages.map((text, n) => (
              <div key={n} className="sim-bubble">
                <Markdown text={text} />
                {!corrected && (
                  <button type="button" className="icon-button" aria-label="Borrar este mensaje" disabled={busy} onClick={() => removeMessage(n)}>
                    <X size={12} />
                  </button>
                )}
              </div>
            ))}
            {photos[key] && (
              <div className="sim-bubble photo">
                <img src={photos[key]} alt="Tu foto" />
                {!corrected && (
                  <button type="button" className="icon-button" aria-label="Quitar la foto" disabled={busy} onClick={() => setPhotos(p => ({ ...p, [key]: '' }))}>
                    <X size={12} />
                  </button>
                )}
              </div>
            )}
          </div>
          <Composer
            value={draft}
            onChange={setDraft}
            onSend={send}
            disabled={busy || !!corrected}
            placeholder={`Respuesta al ${at + 1}`}
            photo={{ photo: null, loading: preparing, onPick: file => void attach(file), onRemove: () => {}, left: null }}
            mic={<DictateButton disabled={busy || !!corrected} onText={text => setDraft(d => appendDictation(d, text))} onError={setError} />}
          />
          <small className="sim-chat-foot">Fórmulas como x^2 o $\frac{'{a}{b}'}$. Una foto por ejercicio: gasta 1 de tu cupo y no se guarda.</small>
        </section>
      </div>
      {step === 'sheet' && (
        <Modal title="Corregir con tu hoja" onClose={() => setStep(null)}>
          <div className="sim-sheet">
            <p>
              Haz 1 o {SHEET_PHOTOS} fotos con todas tus respuestas, con el número de cada ejercicio. La IA busca cada una y las corrige a la vez.
            </p>
            <div className="sim-sheet-photos">
              {sheet.map((src, n) => (
                <span key={n} className="sim-photo">
                  <img src={src} alt={`Foto ${n + 1} de tu hoja`} />
                  <button type="button" className="icon-button" aria-label="Quitar la foto" onClick={() => setSheet(s => s.filter((_, i) => i !== n))}>
                    <X size={14} />
                  </button>
                </span>
              ))}
              {sheet.length < SHEET_PHOTOS && (
                <button type="button" className="small" disabled={preparing} onClick={() => sheetInput.current?.click()}>
                  {preparing ? <Loader2 size={15} className="spin" /> : <Camera size={15} />} {sheet.length ? 'Otra foto' : 'Añadir fotos'}
                </button>
              )}
              <input
                ref={sheetInput}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={event => {
                  void addSheet(event.target.files);
                  event.target.value = '';
                }}
              />
            </div>
            <div className="actions">
              <small className="sim-cost">
                {questions(correctCost)} por ejercicio que encuentre y {sheet.length > 1 ? `${sheet.length} fotos` : '1 foto'} de tu cupo. Las fotos no se guardan.
              </small>
              <button type="button" className="primary" disabled={!sheet.length || preparing} onClick={() => void finish(sheet)}>
                <Sparkles size={16} /> Corregir
              </button>
            </div>
          </div>
        </Modal>
      )}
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
