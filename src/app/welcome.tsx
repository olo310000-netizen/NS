'use client';
// Bienvenida la primera vez: nombre, curso, modalidad y asignaturas en 3 pasos, y después la guía
// (5 pantallas cortas con «Siguiente» y «Saltar»). La guía se vuelve a ver en Ajustes → Cuenta.
// El paso en el que está cada alumno lo guarda /api/account (clave welcome de settings).
import { useEffect, useState, type ReactNode } from 'react';
import {
  BookOpen,
  CalendarDays,
  Camera,
  Check,
  GraduationCap,
  Library,
  MessageCircle,
  Mic,
  MonitorDown,
  Bell,
  ClipboardList,
  Share,
  SquarePlus,
  EllipsisVertical,
} from 'lucide-react';
import { bachTrackLabels, bachTracks, allSubjects, firstYearSubjects, suggestedFirstYear, suggestedSubjects } from '../lib/bach-track';
import type { PushStatus } from '../lib/notifications';
import { subjects } from '../lib/subjects';
import { apiJson, errorText, postJson } from './api-client';
import { detectSupport, isInstalled, subscribeDevice } from './push-device';

type Course = '1' | '2';

function Steps({ count, current }: { count: number; current: number }) {
  return (
    <div className="welcome-dots" aria-label={`Paso ${current + 1} de ${count}`}>
      {Array.from({ length: count }, (_, i) => (
        <i key={i} className={i === current ? 'on' : i < current ? 'done' : ''} />
      ))}
    </div>
  );
}

/** Nombre, curso, modalidad y asignaturas. Al terminar se guarda todo y empieza la guía. */
export function WelcomeData({ initialName, onSaved }: { initialName: string; onSaved: () => void }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initialName);
  const [course, setCourse] = useState<Course>('2');
  const [track, setTrack] = useState('');
  const [ids, setIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function chooseTrack(value: string) {
    setTrack(value);
    // «Otra»: empieza sin ninguna marcada; con modalidad, las suyas.
    setIds(value === 'skipped' ? [] : course === '1' ? suggestedFirstYear(value) : suggestedSubjects(value));
  }
  const options = course === '1' ? firstYearSubjects : allSubjects;

  async function finish() {
    setBusy(true);
    setError('');
    try {
      if (name.trim()) await postJson('/api/account', { action: 'name', name: name.trim() });
      // El servidor pide siempre alguna de 2.º (la Biblioteca y la Calculadora las usan).
      await postJson('/api/workspace', {
        action: 'subject_preferences',
        track: track || 'skipped',
        ids: course === '2' ? ids : suggestedSubjects(track),
        firstIds: course === '1' ? ids : suggestedFirstYear(track),
        course,
      });
      await postJson('/api/account', { action: 'welcome', step: 'guide' });
      onSaved();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const ready = [!!course, !!track, ids.length > 0][step];
  return (
    <div className="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
      <section className="panel welcome-card">
        <Steps count={3} current={step} />
        {step === 0 && (
          <>
            <h1 id="welcome-title">¡Hola! Vamos a preparar tu Norte</h1>
            <label className="auth-field">
              ¿Cómo te llamas?
              <input value={name} maxLength={60} autoComplete="given-name" autoFocus onChange={event => setName(event.target.value)} />
            </label>
            <div className="auth-field">
              <span id="welcome-course">¿En qué curso estás?</span>
              <div className="segmented welcome-course" role="radiogroup" aria-labelledby="welcome-course">
                {(['1', '2'] as const).map(value => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={course === value}
                    className={course === value ? 'selected' : ''}
                    onClick={() => {
                      setCourse(value);
                      if (track) setIds(track === 'skipped' ? [] : value === '1' ? suggestedFirstYear(track) : suggestedSubjects(track));
                    }}
                  >
                    {value}.º de Bachillerato
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <h1 id="welcome-title">¿Qué modalidad haces?</h1>
            <div className="welcome-options" role="radiogroup" aria-labelledby="welcome-title">
              {[...bachTracks, 'skipped'].map(value => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={track === value}
                  className={'welcome-option' + (track === value ? ' selected' : '')}
                  onClick={() => chooseTrack(value)}
                >
                  {value === 'skipped' ? 'Otra (elijo las asignaturas)' : bachTrackLabels[value as keyof typeof bachTrackLabels]}
                  {track === value && <Check size={16} aria-hidden="true" />}
                </button>
              ))}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <h1 id="welcome-title">Tus asignaturas de {course}.º</h1>
            <div className="subject-options welcome-subjects">
              {options.map(id => (
                <label key={id}>
                  <input
                    type="checkbox"
                    checked={ids.includes(id)}
                    onChange={event => setIds(event.target.checked ? [...ids, id] : ids.filter(v => v !== id))}
                  />
                  {subjects[id]}
                </label>
              ))}
            </div>
          </>
        )}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <div className="welcome-actions">
          {step > 0 ? (
            <button type="button" className="text-button" disabled={busy} onClick={() => setStep(step - 1)}>
              Atrás
            </button>
          ) : (
            <span />
          )}
          <button type="button" className="primary" disabled={!ready || busy} onClick={() => (step < 2 ? setStep(step + 1) : void finish())}>
            {step < 2 ? 'Siguiente' : busy ? 'Guardando…' : 'Empezar'}
          </button>
        </div>
      </section>
    </div>
  );
}

// ---------- Guía ----------

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type Platform = 'ios' | 'android' | 'desktop';

function platform(): Platform {
  const agent = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(agent) || (agent.includes('Macintosh') && navigator.maxTouchPoints > 1)) return 'ios';
  return /Android/.test(agent) ? 'android' : 'desktop';
}

/** El aviso de instalar que guarda src/client.tsx (Chrome y Edge), si lo hay. */
const installPrompt = () => (window as { norteInstall?: InstallPrompt | null }).norteInstall ?? null;

function Install() {
  const [prompt, setPrompt] = useState(installPrompt);
  const [done, setDone] = useState(false);
  const where = platform();
  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    const choice = await prompt.userChoice.catch(() => ({ outcome: 'dismissed' }));
    if (choice.outcome === 'accepted') setDone(true);
    (window as { norteInstall?: InstallPrompt | null }).norteInstall = null;
    setPrompt(null);
  }
  if (done) return <p className="guide-text">¡Hecho! Ya la tienes en tu pantalla de inicio.</p>;
  if (where === 'ios') {
    const safari = !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);
    return (
      <>
        <p className="guide-text">
          {safari
            ? 'En Safari, pulsa Compartir y después «Añadir a pantalla de inicio».'
            : 'Ábrela en Safari, pulsa Compartir y después «Añadir a pantalla de inicio».'}
        </p>
        <div className="guide-ios" aria-hidden="true">
          <div className="guide-ios-bar">
            <span />
            <span className="guide-ios-share">
              <Share size={20} />
            </span>
            <span />
          </div>
          <div className="guide-ios-menu">
            Añadir a pantalla de inicio <SquarePlus size={17} />
          </div>
        </div>
      </>
    );
  }
  if (prompt)
    return (
      <>
        <p className="guide-text">Se abre como una app, a pantalla completa y sin pestañas.</p>
        <button type="button" className="primary guide-button" onClick={() => void install()}>
          Instalar
        </button>
      </>
    );
  return where === 'android' ? (
    <p className="guide-text">
      En Chrome, abre el menú <EllipsisVertical size={15} aria-label="(tres puntos)" /> y pulsa «Instalar aplicación».
    </p>
  ) : (
    <p className="guide-text">
      Pulsa el icono de instalar <MonitorDown size={15} aria-label="(pantalla con flecha)" /> en la barra de direcciones de tu navegador.
    </p>
  );
}

function Notifications({ status }: { status: PushStatus | null }) {
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | 'denied' | 'error'>('idle');
  const support = typeof window === 'undefined' ? 'unsupported' : detectSupport();
  if (support === 'ios')
    return <p className="guide-text">En iPhone y iPad, primero añádela a la pantalla de inicio; después actívalas en Ajustes → Notificaciones.</p>;
  if (!status?.enabled || support !== 'ok') return <p className="guide-text">Podrás activarlas cuando quieras en Ajustes → Notificaciones.</p>;
  if (state === 'ok') return <p className="guide-text">Activadas en este dispositivo. Elige qué recibir en Ajustes → Notificaciones.</p>;
  return (
    <>
      <button
        type="button"
        className="primary guide-button"
        disabled={state === 'busy'}
        onClick={async () => {
          setState('busy');
          try {
            setState((await subscribeDevice(status.publicKey)) === 'ok' ? 'ok' : 'denied');
          } catch {
            setState('error');
          }
        }}
      >
        <Bell size={15} /> Activar notificaciones
      </button>
      {state === 'denied' && <p className="guide-note">Sin permiso no te llegarán. Puedes cambiarlo en los ajustes del navegador.</p>}
      {state === 'error' && <p className="guide-note">No se han podido activar aquí. Prueba desde Ajustes → Notificaciones.</p>}
    </>
  );
}

const FEATURES: [typeof CalendarDays, string, string][] = [
  [CalendarDays, 'Agenda', 'Tareas y exámenes, también por voz, sincronizada con tu Google Calendar.'],
  [Library, 'Biblioteca PAU', 'Exámenes de Andalucía por temas y «Qué cae más».'],
  [MessageCircle, 'Profesor IA', 'Tus dudas resueltas a cualquier hora.'],
  [ClipboardList, 'Plan de estudio', 'Sesiones en tu agenda y simulacros con nota.'],
  [BookOpen, 'Notas', 'Tus notas, tus medias y lo que necesitas sacar.'],
  [GraduationCap, 'Calculadora', 'Tu nota de acceso y de admisión.'],
];

type Screen = { id: string; title: string; body: ReactNode; art?: ReactNode };

export function Guide({ notifications, onClose }: { notifications: PushStatus | null; onClose: () => void }) {
  const [step, setStep] = useState(0);
  // Los números de verdad (config.ts o /admin), los mismos que ve el Profesor IA.
  const [limits, setLimits] = useState<{ questions: number; photos: number } | null>(null);
  useEffect(() => {
    apiJson<{ limit: number; photos?: { limit: number } }>('/api/ai')
      .then(data => setLimits({ questions: data.limit, photos: data.photos?.limit ?? 0 }))
      .catch(() => setLimits(null));
  }, []);
  const screens: Screen[] = [
    {
      id: 'norte',
      art: <img src="/norte-compass.svg" width="64" height="64" alt="" />,
      title: 'Norte Student',
      body: <p className="guide-text">Organiza el Bachillerato y prepara la PAU en un solo sitio.</p>,
    },
    {
      id: 'todo',
      title: 'Lo que tienes',
      body: (
        <ul className="guide-features">
          {FEATURES.map(([Icon, name, line]) => (
            <li key={name}>
              <Icon size={18} aria-hidden="true" />
              <strong>{name}</strong>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      ),
    },
    {
      id: 'profesor',
      art: (
        <span className="guide-art">
          <MessageCircle size={30} />
          <Mic size={22} />
          <Camera size={22} />
        </span>
      ),
      title: 'Tu Profesor IA',
      body: (
        <>
          <p className="guide-text">Te explica cualquier ejercicio de la PAU. Háblale o mándale fotos de tus ejercicios o apuntes.</p>
          {limits && (
            <p className="guide-chips">
              <span>Hasta {limits.photos} fotos al día, gratis</span>
              <span>{limits.questions} preguntas al día</span>
            </p>
          )}
        </>
      ),
    },
    ...(isInstalled()
      ? []
      : [
          {
            id: 'instalar',
            art: <img src="/icons/icon-192.png" width="56" height="56" alt="" className="guide-icon" />,
            title: 'Tenla a mano',
            body: <Install />,
          },
        ]),
    {
      id: 'avisos',
      art: (
        <span className="guide-art">
          <Bell size={30} />
        </span>
      ),
      title: 'Que no se te pase nada',
      body: (
        <>
          <p className="guide-text">Te avisamos de exámenes y tareas.</p>
          <Notifications status={notifications} />
        </>
      ),
    },
  ];
  const screen = screens[Math.min(step, screens.length - 1)];
  const last = step >= screens.length - 1;
  return (
    <div className="welcome" role="dialog" aria-modal="true" aria-labelledby="guide-title">
      <section className="panel welcome-card guide-card" key={screen.id}>
        <Steps count={screens.length} current={step} />
        {screen.art && <div className="guide-top">{screen.art}</div>}
        <h1 id="guide-title">{screen.title}</h1>
        {screen.body}
        <div className="welcome-actions">
          {last ? (
            <span />
          ) : (
            <button type="button" className="text-button" onClick={onClose}>
              Saltar
            </button>
          )}
          <button type="button" className="primary" onClick={() => (last ? onClose() : setStep(step + 1))}>
            {last ? 'Listo' : 'Siguiente'}
          </button>
        </div>
      </section>
    </div>
  );
}
