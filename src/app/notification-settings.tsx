'use client';
// Ajustes → Notificaciones (ver src/lib/notifications.ts y web/sw.js): activarlas en este
// dispositivo y elegir qué recibir (vale para todos los dispositivos del alumno).
import { useEffect, useState } from 'react';
import type { NotificationSettings, PushStatus } from '../lib/notifications';
import { b64urlDecode } from '../lib/web-push';
import { detectSupport, sameKey, worker, type Support } from './push-device';
import { errorText, postJson } from './api-client';
import { missingText } from '../lib/secrets';

const API = '/api/workspace';
// Las mismas horas que acepta el servidor (EXAM_TIMES y TASK_TIMES de src/lib/notifications.ts).
const halfHours = (from: number, to: number) =>
  Array.from({ length: (to - from) * 2 + 1 }, (_, i) => `${String(from + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const EXAM_TIMES = halfHours(16, 22);
const TASK_TIMES = halfHours(6, 11);

export default function NotificationSettingsPanel({
  status,
  signedIn,
  onReload,
}: {
  status: PushStatus | null;
  signedIn: boolean;
  onReload: () => Promise<void>;
}) {
  const [support, setSupport] = useState<Support>('checking');
  const [device, setDevice] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [choices, setChoices] = useState<NotificationSettings | null>(status?.settings ?? null);
  const enabled = !!status?.enabled;

  useEffect(() => setChoices(status?.settings ?? null), [status?.settings]);

  // ¿Está activado en este dispositivo? (suscripción del navegador con la clave de ahora)
  useEffect(() => {
    if (!enabled) return;
    const found = detectSupport();
    setSupport(found);
    if (found !== 'ok' || Notification.permission !== 'granted') return;
    let alive = true;
    worker()
      .then(registration => registration.pushManager.getSubscription())
      .then(subscription => alive && setDevice(subscription && sameKey(subscription, status!.publicKey) ? subscription : null))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [enabled, status?.publicKey]);

  async function activate() {
    if (!status) return;
    setBusy(true);
    setError('');
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        if (permission === 'denied') setSupport('denied');
        else setError('Para recibirlas, permite las notificaciones cuando te lo pregunte el navegador.');
        return;
      }
      const registration = await worker();
      let subscription = await registration.pushManager.getSubscription();
      if (subscription && !sameKey(subscription, status.publicKey)) {
        await subscription.unsubscribe();
        subscription = null;
      }
      subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlDecode(status.publicKey) });
      await postJson(API, { action: 'push_subscribe', subscription: subscription.toJSON() });
      setDevice(subscription);
      await onReload();
    } catch (e) {
      setError(errorText(e, 'No se han podido activar en este navegador. Vuelve a intentarlo.'));
    } finally {
      setBusy(false);
    }
  }

  async function deactivate() {
    if (!device) return;
    setBusy(true);
    setError('');
    try {
      const endpoint = device.endpoint;
      await device.unsubscribe().catch(() => false);
      await postJson(API, { action: 'push_unsubscribe', endpoint });
      setDevice(null);
      await onReload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function choose(change: Partial<NotificationSettings>) {
    if (!choices) return;
    const before = choices;
    const next = { ...choices, ...change };
    setChoices(next);
    setError('');
    try {
      await postJson(API, { action: 'notifications', value: next });
    } catch (e) {
      setChoices(before);
      setError(errorText(e));
    }
  }

  let state;
  if (!enabled) state = <p>Las notificaciones aún no están activadas. {missingText(status?.missing ?? [])}</p>;
  else if (support === 'checking') state = null;
  else if (support === 'ios') state = <p>En iPhone y iPad funcionan con la app en la pantalla de inicio: Compartir → Añadir a pantalla de inicio.</p>;
  else if (support === 'unsupported') state = <p>Este navegador no permite notificaciones.</p>;
  else if (support === 'denied') state = <p>Has bloqueado las notificaciones de Norte Student: permítelas en los ajustes del navegador.</p>;
  else if (device)
    state = (
      <>
        <p className="settings-status">Activadas en este dispositivo.</p>
        <div className="settings-actions">
          <button type="button" className="small" disabled={busy} onClick={deactivate}>
            Desactivar
          </button>
        </div>
      </>
    );
  else
    state = (
      <>
        <p>Avisos de tus exámenes y tareas en este dispositivo.</p>
        <div className="settings-actions">
          <button type="button" className="primary" disabled={busy || !signedIn} onClick={activate}>
            {busy ? 'Activando…' : 'Activar'}
          </button>
        </div>
      </>
    );

  return (
    <div className="panel notification-settings">
      <section className="settings-block">
        <h3>Notificaciones</h3>
        {state}
        {error && (
          <p className="settings-status error" role="alert">
            {error}
          </p>
        )}
      </section>
      {enabled && choices && (status?.devices ?? 0) > 0 && (
        <section className="settings-block">
          <h3>Qué recibir</h3>
          <div className="notification-choices">
            <label>
              <input type="checkbox" checked={choices.examTomorrow} onChange={event => choose({ examTomorrow: event.target.checked })} />
              Examen mañana
            </label>
            <select
              aria-label="Hora del aviso de examen"
              value={choices.examTime}
              disabled={!choices.examTomorrow}
              onChange={event => choose({ examTime: event.target.value })}
            >
              {EXAM_TIMES.map(time => (
                <option key={time}>{time}</option>
              ))}
            </select>
            <label>
              <input type="checkbox" checked={choices.tasksToday} onChange={event => choose({ tasksToday: event.target.checked })} />
              Tareas de hoy
            </label>
            <select
              aria-label="Hora del aviso de tareas"
              value={choices.tasksTime}
              disabled={!choices.tasksToday}
              onChange={event => choose({ tasksTime: event.target.value })}
            >
              {TASK_TIMES.map(time => (
                <option key={time}>{time}</option>
              ))}
            </select>
            <label>
              <input type="checkbox" checked={choices.weekly} onChange={event => choose({ weekly: event.target.checked })} />
              Resumen del domingo
            </label>
            <span className="notification-fixed">19:00</span>
            <label>
              <input type="checkbox" checked={choices.streak} onChange={event => choose({ streak: event.target.checked })} />
              Recordarme mantener la racha
            </label>
            <span className="notification-fixed">21:00</span>
          </div>
        </section>
      )}
    </div>
  );
}
