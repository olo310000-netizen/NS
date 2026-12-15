'use client';
// Añadir a la Agenda por voz: el alumno pulsa el micrófono, habla (hasta 1 minuto) y vuelve
// a pulsar. El audio va a /api/ai (action voice), que devuelve un borrador: exámenes y tareas
// con asignatura, fecha y hora. Se revisa aquí y nada se guarda hasta pulsar «Añadir todo»
// (con la API de siempre de la Agenda). El audio no se guarda en ningún sitio.
import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Square, X } from 'lucide-react';
import { AI_LIMITS } from '../lib/ai/config';
import type { VoiceItem } from '../lib/ai/voice';
import { subjects } from '../lib/subjects';
import { errorText, postJson } from './api-client';

type DraftItem = VoiceItem & { key: string };
type Draft = { items: DraftItem[]; transcript: string };

/** Formatos que se piden al grabar, por orden. Safari graba mp4 y Chrome webm: el modelo entiende los dos. */
const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];

export const canRecord = () => typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

function pickType(): string | undefined {
  return TYPES.find(type => {
    try {
      return MediaRecorder.isTypeSupported(type);
    } catch {
      return false;
    }
  });
}

function micError(error: unknown): string {
  const name = (error as { name?: string } | null)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Para añadir por voz, permite el micrófono en tu navegador.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No encuentro ningún micrófono en este dispositivo.';
  return 'No se ha podido usar el micrófono. Vuelve a intentarlo.';
}

/** El audio en base64, sin «data:…;base64,». */
function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Una hora después (para el final del bloque), sin pasar de las 23:59. */
function hourLater(time: string): string {
  const [hour, minute] = time.split(':').map(Number);
  const total = Math.min(hour * 60 + minute + 60, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export default function VoiceAdd({
  signedIn,
  subjectIds,
  onSaved,
  onError,
}: {
  signedIn: boolean;
  /** Asignaturas del curso del alumno (las de la Agenda). */
  subjectIds: string[];
  onSaved: () => void;
  onError: (text: string) => void;
}) {
  const [state, setState] = useState<'idle' | 'recording' | 'sending'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const timers = useRef<number[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const [supported, setSupported] = useState(false);

  useEffect(() => setSupported(canRecord()), []);
  // Si se sale de la Agenda grabando, se suelta el micrófono.
  useEffect(
    () => () => {
      timers.current.forEach(timer => window.clearTimeout(timer));
      stream.current?.getTracks().forEach(track => track.stop());
    },
    [],
  );

  function clearTimers() {
    timers.current.forEach(timer => {
      window.clearTimeout(timer);
      window.clearInterval(timer);
    });
    timers.current = [];
  }

  async function start() {
    onError('');
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (error) {
      onError(micError(error));
      return;
    }
    stream.current = media;
    const type = pickType();
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(media, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32_000 });
    } catch {
      rec = new MediaRecorder(media);
    }
    const chunks: Blob[] = [];
    rec.ondataavailable = event => {
      if (event.data.size) chunks.push(event.data);
    };
    rec.onstop = () => {
      media.getTracks().forEach(track => track.stop());
      stream.current = null;
      void send(new Blob(chunks, { type: rec.mimeType || type || 'audio/mp4' }));
    };
    recorder.current = rec;
    // Sin trozos (start sin tiempo): un solo archivo entero al parar, también en Safari.
    rec.start();
    const began = Date.now();
    setElapsed(0);
    setState('recording');
    timers.current = [
      window.setInterval(() => setElapsed(Math.floor((Date.now() - began) / 1000)), 250),
      window.setTimeout(stop, AI_LIMITS.voice.maxSeconds * 1000),
    ];
  }

  function stop() {
    clearTimers();
    if (recorder.current?.state === 'recording') recorder.current.stop();
    recorder.current = null;
  }

  async function send(blob: Blob) {
    setState('sending');
    try {
      const audio = await toBase64(blob);
      if (audio.length > AI_LIMITS.voice.maxChars) throw new Error('grande');
      const result = await postJson<{ items: VoiceItem[]; transcript: string }>('/api/ai', { action: 'voice', audio });
      setProblem('');
      setDraft({ transcript: result.transcript, items: result.items.map((item, n) => ({ ...item, key: String(n) })) });
    } catch (error) {
      onError(errorText(error, 'No se ha podido enviar la grabación. Vuelve a intentarlo.'));
    } finally {
      setState('idle');
    }
  }

  const change = (key: string, values: Partial<VoiceItem>) =>
    setDraft(current => current && { ...current, items: current.items.map(item => (item.key === key ? { ...item, ...values } : item)) });
  const remove = (key: string) => setDraft(current => current && { ...current, items: current.items.filter(item => item.key !== key) });

  /** Guarda uno a uno con la API de la Agenda; si uno falla, se quedan en el borrador los que faltan. */
  async function saveAll() {
    if (!draft) return;
    setSaving(true);
    setProblem('');
    let left = draft.items;
    try {
      for (const item of draft.items) {
        await postJson('/api/workspace', {
          action: 'save',
          entry: {
            title: item.title.trim(),
            subject: item.subject,
            date: item.date,
            kind: item.kind,
            start: item.time,
            end: item.time ? hourLater(item.time) : '',
            endDate: '',
            notes: '',
          },
        });
        left = left.filter(other => other.key !== item.key);
      }
      setDraft(null);
    } catch (error) {
      setDraft({ ...draft, items: left });
      setProblem(errorText(error, 'No se ha podido guardar. Vuelve a intentarlo.'));
    } finally {
      setSaving(false);
      if (left.length < draft.items.length) onSaved();
    }
  }

  if (!supported) return null;
  const options = (current: string) => Object.entries(subjects).filter(([id]) => id === 'general' || subjectIds.includes(id) || id === current);
  const ready = !!draft?.items.length && draft.items.every(item => item.title.trim() && item.date);

  return (
    <>
      {state === 'recording' ? (
        <button className="voice-button recording" onClick={stop} aria-label="Parar la grabación">
          <span className="voice-dot" aria-hidden="true" />
          <span aria-live="polite">{clock(elapsed)}</span>
          <Square size={13} aria-hidden="true" />
        </button>
      ) : (
        <button
          className="voice-button"
          disabled={!signedIn || state === 'sending'}
          onClick={() => void start()}
          aria-label={state === 'sending' ? 'Entendiendo lo que has dicho' : 'Añadir por voz'}
          title="Añadir por voz"
        >
          {state === 'sending' ? <Loader2 size={17} className="spin" /> : <Mic size={17} />}
        </button>
      )}
      {draft && (
        <div className="overlay">
          <section className="modal voice-draft" role="dialog" aria-modal="true" aria-label="Revisa lo que has dicho">
            <button className="close icon" aria-label="Cerrar" onClick={() => setDraft(null)}>
              <X />
            </button>
            <h2>Revisa antes de añadir</h2>
            <p className="voice-transcript" title={draft.transcript}>
              «{draft.transcript}»
            </p>
            <div className="voice-items">
              {draft.items.map(item => (
                <article className="voice-item" key={item.key}>
                  <div className="voice-item-top">
                    <div className="segmented" role="group" aria-label="Tipo">
                      {(['exam', 'task'] as const).map(kind => (
                        <button
                          key={kind}
                          type="button"
                          className={item.kind === kind ? 'selected' : ''}
                          aria-pressed={item.kind === kind}
                          onClick={() => change(item.key, { kind })}
                        >
                          {kind === 'exam' ? 'Examen' : 'Tarea'}
                        </button>
                      ))}
                    </div>
                    <input aria-label="Título" value={item.title} maxLength={180} onChange={event => change(item.key, { title: event.target.value })} />
                    <button type="button" className="icon" aria-label={'Quitar «' + item.title + '»'} onClick={() => remove(item.key)}>
                      <X size={15} />
                    </button>
                  </div>
                  <div className="voice-item-fields">
                    <label>
                      Asignatura
                      <select value={item.subject} onChange={event => change(item.key, { subject: event.target.value })}>
                        {options(item.subject).map(([id, name]) => (
                          <option key={id} value={id}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className={item.dateSure ? '' : 'check-date'}>
                      {item.dateSure ? 'Fecha' : 'Fecha (revísala)'}
                      <input type="date" required value={item.date} onChange={event => change(item.key, { date: event.target.value, dateSure: true })} />
                    </label>
                    <label>
                      Hora
                      <input type="time" value={item.time} onChange={event => change(item.key, { time: event.target.value })} />
                    </label>
                  </div>
                </article>
              ))}
              {!draft.items.length && <p className="voice-empty">Has quitado todo. Cancela o vuelve a grabar.</p>}
            </div>
            {problem && (
              <p className="voice-problem" role="alert">
                {problem}
              </p>
            )}
            <div className="actions">
              <button type="button" className="voice-cancel" onClick={() => setDraft(null)}>
                Cancelar
              </button>
              <button type="button" className="primary" disabled={!ready || saving} onClick={() => void saveAll()}>
                {saving ? 'Añadiendo…' : draft.items.length === 1 ? 'Añadir' : 'Añadir todo'}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
