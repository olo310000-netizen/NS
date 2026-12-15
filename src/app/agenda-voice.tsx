'use client';
// Añadir a la Agenda por voz: el alumno pulsa el micrófono, habla (hasta 1 minuto) y vuelve
// a pulsar. El audio va a /api/ai (action voice), que devuelve un borrador: exámenes y tareas
// con asignatura, fecha y hora. Se revisa aquí y nada se guarda hasta pulsar «Añadir todo»
// (con la API de siempre de la Agenda). El audio no se guarda en ningún sitio.
import { useState } from 'react';
import { Loader2, Mic, Square, X } from 'lucide-react';
import type { VoiceItem } from '../lib/ai/voice';
import { subjects } from '../lib/subjects';
import { errorText, postJson } from './api-client';
import { clock, useRecorder } from './voice-recorder';

type DraftItem = VoiceItem & { key: string };
type Draft = { items: DraftItem[]; transcript: string };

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
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const { state, elapsed, supported, start, stop } = useRecorder({
    onError,
    onAudio: async audio => {
      try {
        const result = await postJson<{ items: VoiceItem[]; transcript: string }>('/api/ai', { action: 'voice', audio });
        setProblem('');
        setDraft({ transcript: result.transcript, items: result.items.map((item, n) => ({ ...item, key: String(n) })) });
      } catch (error) {
        onError(errorText(error, 'No se ha podido enviar la grabación. Vuelve a intentarlo.'));
      }
    },
  });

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
