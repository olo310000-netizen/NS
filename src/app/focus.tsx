'use client';
// Modo concentración (pomodoro): botón en la barra superior, pantalla limpia con el tiempo,
// «Concentrarme» en las tareas de la Agenda, resumen de la semana y Ajustes → Concentración.
// - El temporizador se guarda en el navegador (localStorage) con su hora de inicio: sigue
//   contando al cambiar de apartado o recargar, y se ve igual en otras pestañas.
// - Al acabar cada bloque: sonido suave y, si las notificaciones están activadas en este
//   dispositivo, notificación. Cada bloque de estudio completado se guarda en D1; si no hay
//   conexión, se guarda más tarde (el servidor no lo repite).
import { useCallback, useEffect, useRef, useState } from 'react';
import { Minimize2, Pause, Play, Timer } from 'lucide-react';
import {
  FOCUS_REST_OPTIONS,
  FOCUS_STUDY_OPTIONS,
  advanceFocus,
  clockText,
  focusRemaining,
  hoursText,
  nextBlock,
  parseStoredTimer,
  pauseFocus,
  resumeFocus,
  startFocus,
  type FocusCompleted,
  type FocusSettings,
  type FocusTimer,
  type FocusWeek,
} from '../lib/focus';
import { colors, subjects } from '../lib/subjects';
import type { Streak } from '../lib/streak';
import { ConfirmButton } from './grades-ui';
import { errorText, postJson } from './api-client';

const TIMER_KEY = 'norte-focus';
const QUEUE_KEY = 'norte-focus-pending';
const API = '/api/workspace';

function readTimer(): FocusTimer | null {
  try {
    return parseStoredTimer(localStorage.getItem(TIMER_KEY));
  } catch {
    return null;
  }
}
function writeTimer(timer: FocusTimer | null) {
  try {
    if (timer) localStorage.setItem(TIMER_KEY, JSON.stringify(timer));
    else localStorage.removeItem(TIMER_KEY);
  } catch {
    // Sin almacenamiento (modo privado): el temporizador vale mientras la página está abierta.
  }
}
function readQueue(): FocusCompleted[] {
  try {
    const value = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]');
    return Array.isArray(value) ? value.slice(-50) : [];
  } catch {
    return [];
  }
}
function writeQueue(queue: FocusCompleted[]) {
  try {
    if (queue.length) localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    else localStorage.removeItem(QUEUE_KEY);
  } catch {
    // Sin almacenamiento.
  }
}

/** Lo que devuelve el servidor al guardar: horas de la semana y racha, ya al día. */
export type FocusSaved = { week: FocusWeek; streak: Streak };

/** Manda una sesión: 'ok', 'drop' (el servidor no la acepta: no se reintenta) o 'retry'. */
async function sendSession(session: FocusCompleted): Promise<{ result: 'ok' | 'drop' | 'retry'; saved?: FocusSaved }> {
  try {
    const response = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'focus_session', session }),
    });
    if (response.ok) return { result: 'ok', saved: (await response.json()) as FocusSaved };
    return { result: response.status === 400 ? 'drop' : 'retry' };
  } catch {
    return { result: 'retry' };
  }
}

// ---------- Aviso: sonido suave y notificación ----------

let audio: AudioContext | null = null;
/** El navegador solo deja sonar audio después de un clic: se prepara al pulsar «Empezar». */
function primeSound() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    audio = null;
  }
}
function chime() {
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    void ctx.resume();
    const t = ctx.currentTime + 0.05;
    for (const [frequency, delay] of [
      [660, 0],
      [880, 0.22],
    ]) {
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      tone.type = 'sine';
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, t + delay);
      gain.gain.exponentialRampToValueAtTime(0.12, t + delay + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + delay + 1.4);
      tone.connect(gain).connect(ctx.destination);
      tone.start(t + delay);
      tone.stop(t + delay + 1.5);
    }
  } catch {
    // Sin audio: se queda el aviso en pantalla.
  }
}
/** Notificación solo si están activadas en este dispositivo (Ajustes → Notificaciones). */
async function notify(title: string, body: string) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return;
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration || !(await registration.pushManager?.getSubscription())) return;
    await registration.showNotification(title, {
      body,
      tag: 'norte-focus',
      lang: 'es',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      data: { url: '/' },
    });
  } catch {
    // Sin notificación: el sonido y la pantalla ya avisan.
  }
}

// ---------- Estado ----------

export type Focus = ReturnType<typeof useFocus>;

export function useFocus({
  signedIn,
  settings,
  onSaved,
  onSettings,
}: {
  signedIn: boolean;
  settings: FocusSettings;
  onSaved: (saved: FocusSaved) => void;
  /** Duraciones elegidas al empezar (si cambian, se guardan como las nuevas de Ajustes → Concentración). */
  onSettings?: (settings: FocusSettings) => void;
}) {
  const [timer, setTimer] = useState<FocusTimer | null>(readTimer);
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<{ subject: string; title: string } | null>(null);
  const savedRef = useRef(onSaved);
  savedRef.current = onSaved;
  const sending = useRef(false);

  const save = useCallback((next: FocusTimer | null) => {
    writeTimer(next);
    setTimer(next);
    setNow(Date.now());
  }, []);

  // Sesiones pendientes de guardar (sin conexión o la app cerrada al terminar).
  const flush = useCallback(async () => {
    if (!signedIn || sending.current) return;
    sending.current = true;
    try {
      for (const session of readQueue()) {
        const { result, saved } = await sendSession(session);
        if (result === 'retry') break;
        writeQueue(readQueue().filter(item => item.id !== session.id));
        if (saved?.week && saved.streak) savedRef.current(saved);
      }
    } finally {
      sending.current = false;
    }
  }, [signedIn]);

  useEffect(() => {
    void flush();
    const online = () => void flush();
    addEventListener('online', online);
    return () => removeEventListener('online', online);
  }, [flush]);

  // Otra pestaña ha empezado, pausado o terminado.
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === TIMER_KEY) setTimer(readTimer());
    };
    addEventListener('storage', sync);
    return () => removeEventListener('storage', sync);
  }, []);

  // Cada segundo mientras cuenta; al volver a la pestaña, en el momento.
  useEffect(() => {
    if (!timer || timer.phase === 'done' || timer.pausedAt !== null) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const { timer: next, completed, ended } = advanceFocus(timer, t);
      if (!ended.length) return;
      if (completed) {
        writeQueue([...readQueue().filter(item => item.id !== completed.id), completed]);
        void flush();
      }
      save(next);
      // Solo se avisa si acaba de terminar (no al volver horas después).
      if (t - next.startedAt < 90_000) {
        chime();
        const last = ended[ended.length - 1];
        if (last === 'study') void notify('Bloque terminado', `${next.rest} min de descanso.`);
        else void notify('Descanso terminado', '¿Otro bloque?');
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    const visible = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [timer, flush, save]);

  return {
    timer,
    now,
    open,
    preset,
    settings,
    remaining: timer ? focusRemaining(timer, now) : 0,
    /** Abre la pantalla; desde una tarea de la Agenda, con su asignatura (si no hay otro bloque en marcha). */
    show(from?: { subject: string; title: string }) {
      if (from && (!timer || timer.phase === 'done')) {
        if (timer) save(null);
        setPreset(from);
      }
      setOpen(true);
    },
    hide: () => setOpen(false),
    start(subject: string, title: string, durations: FocusSettings = settings) {
      primeSound();
      save(startFocus({ id: crypto.randomUUID(), subject, title }, durations, Date.now()));
      if (durations.study !== settings.study || durations.rest !== settings.rest) {
        onSettings?.(durations);
        if (signedIn) void postJson(API, { action: 'focus_settings', value: durations }).catch(() => undefined);
      }
    },
    pause: () => timer && save(pauseFocus(timer, Date.now())),
    resume: () => timer && save(resumeFocus(timer, Date.now())),
    again() {
      if (!timer) return;
      primeSound();
      save(nextBlock(timer, settings, Date.now(), crypto.randomUUID()));
    },
    stop() {
      if (timer) setPreset({ subject: timer.subject, title: timer.title });
      save(null);
    },
  };
}

// ---------- Botón de la barra superior ----------

export function FocusButton({ focus }: { focus: Focus }) {
  const { timer, remaining } = focus;
  const running = timer && timer.phase !== 'done';
  const label = !timer
    ? 'Concentrarme'
    : timer.phase === 'done'
      ? 'Concentración: descanso terminado'
      : `Concentración: ${timer.phase === 'study' ? 'estudio' : 'descanso'}, quedan ${clockText(remaining)}${timer.pausedAt !== null ? ' (en pausa)' : ''}`;
  return (
    <button
      type="button"
      className={'focus-chip' + (timer ? ' ' + timer.phase : '') + (timer?.pausedAt != null ? ' paused' : '')}
      aria-label={label}
      title={label}
      onClick={() => focus.show()}
    >
      <Timer size={17} aria-hidden="true" />
      {running && <span>{clockText(remaining)}</span>}
      {timer?.phase === 'done' && <i aria-hidden="true" />}
    </button>
  );
}

// ---------- Pantalla de concentración ----------

const withCurrent = (list: number[], value: number) => (list.includes(value) ? list : [...list, value].sort((a, b) => a - b));

export function FocusScreen({ focus, subjectIds, week }: { focus: Focus; subjectIds: string[]; week: FocusWeek }) {
  const { timer, remaining, preset, settings } = focus;
  const options = ['general', ...subjectIds.filter(id => id !== 'general')];
  const [subject, setSubject] = useState(preset?.subject && options.includes(preset.subject) ? preset.subject : (preset?.subject ?? options[0]));
  const [study, setStudy] = useState(settings.study);
  const [rest, setRest] = useState(settings.rest);
  useEffect(() => {
    if (preset?.subject) setSubject(preset.subject);
  }, [preset]);
  const hide = useRef(focus.hide);
  hide.current = focus.hide;
  useEffect(() => {
    const key = (event: KeyboardEvent) => event.key === 'Escape' && hide.current();
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  const total = week.reduce((sum, row) => sum + row.minutes, 0);
  const shown = timer?.subject ?? subject;
  const length = timer ? (timer.phase === 'study' ? timer.study : timer.rest) * 60_000 : 0;
  const progress = timer && length ? Math.min(1, 1 - remaining / length) : 0;
  const paused = timer?.pausedAt != null;

  return (
    <div className={'focus-screen' + (timer ? ' ' + timer.phase : '')} role="dialog" aria-modal="true" aria-label="Concentración">
      <button type="button" className="focus-hide small" onClick={focus.hide}>
        <Minimize2 size={14} aria-hidden="true" /> Ocultar
      </button>
      <div className="focus-body">
        {!timer ? (
          <>
            <h2>Concentrarme</h2>
            <label className="focus-subject-pick">
              Asignatura
              <select value={subject} onChange={event => setSubject(event.target.value)}>
                {options.includes(subject) ? null : <option value={subject}>{subjects[subject] ?? subject}</option>}
                {options.map(id => (
                  <option key={id} value={id}>
                    {subjects[id] ?? id}
                  </option>
                ))}
              </select>
            </label>
            {preset?.title && <p className="focus-task">{preset.title}</p>}
            <div className="focus-durations">
              <label>
                Estudio
                <select value={study} onChange={event => setStudy(Number(event.target.value))}>
                  {withCurrent(FOCUS_STUDY_OPTIONS, study).map(n => (
                    <option key={n} value={n}>
                      {n} min
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Descanso
                <select value={rest} onChange={event => setRest(Number(event.target.value))}>
                  {withCurrent(FOCUS_REST_OPTIONS, rest).map(n => (
                    <option key={n} value={n}>
                      {n} min
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button type="button" className="primary focus-start" onClick={() => focus.start(subject, preset?.subject === subject ? preset.title : '', { study, rest })}>
              <Play size={16} aria-hidden="true" /> Empezar
            </button>
            {total > 0 && <p className="focus-week-total">Esta semana: {hoursText(total)}</p>}
          </>
        ) : (
          <>
            <span className="focus-phase">{timer.phase === 'study' ? 'Estudio' : timer.phase === 'rest' ? 'Descanso' : 'Descanso terminado'}</span>
            <p className="focus-subject">
              <i style={{ background: colors[shown] ?? 'var(--soft-2)' }} aria-hidden="true" />
              {subjects[shown] ?? shown}
            </p>
            {timer.phase !== 'done' ? (
              <>
                <div className={'focus-clock' + (paused ? ' paused' : '')} role="timer" aria-label={`Quedan ${clockText(remaining)}`}>
                  {clockText(remaining)}
                </div>
                <div className="focus-progress" aria-hidden="true">
                  <i style={{ width: `${progress * 100}%` }} />
                </div>
              </>
            ) : (
              <div className="focus-clock done">{hoursText(timer.study)}</div>
            )}
            {timer.title && <p className="focus-task">{timer.title}</p>}
            <div className="focus-actions">
              {timer.phase === 'done' ? (
                <button type="button" className="primary" onClick={focus.again}>
                  <Play size={16} aria-hidden="true" /> Otro bloque
                </button>
              ) : paused ? (
                <button type="button" className="primary" onClick={focus.resume}>
                  <Play size={16} aria-hidden="true" /> Seguir
                </button>
              ) : (
                <button type="button" className="focus-pause" onClick={focus.pause}>
                  <Pause size={16} aria-hidden="true" /> Pausar
                </button>
              )}
              {timer.phase === 'study' ? (
                <ConfirmButton
                  className="focus-stop"
                  label="Terminar"
                  question="Este bloque no se guardará."
                  confirmLabel="Terminar"
                  onConfirm={async () => focus.stop()}
                />
              ) : (
                <button type="button" className="focus-stop" onClick={focus.stop}>
                  Terminar
                </button>
              )}
            </div>
            {timer.phase === 'rest' && (
              <p className="focus-saved" role="status">
                Bloque completado: {hoursText(timer.study)}.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ---------- Resumen de la semana (Agenda) ----------

export function FocusWeekPill({ week }: { week: FocusWeek }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !ref.current?.contains(event.target as Node)) setOpen(false);
    };
    addEventListener('keydown', close);
    addEventListener('pointerdown', close);
    return () => {
      removeEventListener('keydown', close);
      removeEventListener('pointerdown', close);
    };
  }, [open]);
  const total = week.reduce((sum, row) => sum + row.minutes, 0);
  if (!total) return null;
  const max = Math.max(...week.map(row => row.minutes));
  return (
    <div className="focus-week" ref={ref}>
      <button type="button" className="pau-countdown focus-week-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Timer size={12} aria-hidden="true" /> {hoursText(total)} esta semana
      </button>
      {open && (
        <div className="focus-week-pop panel" role="dialog" aria-label="Horas de concentración de esta semana">
          <span className="eyebrow">ESTA SEMANA</span>
          <ul>
            {week.map(row => (
              <li key={row.subject}>
                <span className="focus-week-name">
                  <i style={{ background: colors[row.subject] ?? 'var(--soft-2)' }} aria-hidden="true" />
                  {subjects[row.subject] ?? row.subject}
                </span>
                <b>{hoursText(row.minutes)}</b>
                <span className="focus-week-bar" aria-hidden="true">
                  <i style={{ width: `${(row.minutes / max) * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ---------- Ajustes → Concentración ----------

export function FocusSettingsPanel({
  settings,
  signedIn,
  onSaved,
}: {
  settings: FocusSettings;
  signedIn: boolean;
  onSaved: (settings: FocusSettings) => void;
}) {
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  async function choose(change: Partial<FocusSettings>) {
    const next = { ...settings, ...change };
    setStatus('');
    setError('');
    try {
      onSaved(await postJson<FocusSettings>(API, { action: 'focus_settings', value: next }));
      setStatus('Guardado. Se usa desde el próximo bloque.');
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <div className="panel focus-settings">
      <section className="settings-block">
        <h3>Concentración</h3>
        <div className="settings-row">
          <label className="settings-field">
            Estudio
            <select value={settings.study} disabled={!signedIn} onChange={event => void choose({ study: Number(event.target.value) })}>
              {withCurrent(FOCUS_STUDY_OPTIONS, settings.study).map(n => (
                <option key={n} value={n}>
                  {n} min
                </option>
              ))}
            </select>
          </label>
          <label className="settings-field">
            Descanso
            <select value={settings.rest} disabled={!signedIn} onChange={event => void choose({ rest: Number(event.target.value) })}>
              {withCurrent(FOCUS_REST_OPTIONS, settings.rest).map(n => (
                <option key={n} value={n}>
                  {n} min
                </option>
              ))}
            </select>
          </label>
        </div>
        {status && (
          <p className="settings-status" role="status">
            {status}
          </p>
        )}
        {error && (
          <p className="settings-status error" role="alert">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
