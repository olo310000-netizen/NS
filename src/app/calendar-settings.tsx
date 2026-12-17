'use client';
// Ajustes → Calendario (ver src/lib/calendar.ts):
// - Tu agenda en Google Calendar: enlace iCal personal con tus exámenes y tareas.
// - Google Calendar en tu agenda: la «Dirección secreta en formato iCal» de tu Google
//   Calendar; se revisa sola cada 30 minutos. Si Google la devuelve vacía o con muchos menos
//   eventos de golpe, no se borra nada y sale el aviso (con «Quitar los que ya no están»).
import { useState, type FormEvent } from 'react';
import { Check, Copy, RefreshCw } from 'lucide-react';
import type { CalendarStatus } from '../lib/calendar';
import { errorText, postJson } from './api-client';
import { ConfirmButton, plural } from './grades-ui';

const API = '/api/workspace';

/** "hace un momento", "hace 12 min", "hace 3 h" o la fecha. */
function syncedText(iso: string): string {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (!iso || Number.isNaN(minutes)) return 'pendiente';
  if (minutes < 2) return 'hace un momento';
  if (minutes < 60) return `hace ${minutes} min`;
  if (minutes < 24 * 60) return `hace ${Math.round(minutes / 60)} h`;
  return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
}

export default function CalendarSettings({ status, signedIn, onReload }: { status: CalendarStatus | null; signedIn: boolean; onReload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState('');
  const [feedError, setFeedError] = useState('');
  const [googleError, setGoogleError] = useState('');
  const feed = status?.feed ? `${location.origin}/ical/${status.feed}.ics` : '';
  const google = status?.google ?? null;

  async function run(body: object, setError: (text: string) => void) {
    setBusy(true);
    setError('');
    try {
      await postJson(API, body);
      await onReload();
      return true;
    } catch (error) {
      setError(errorText(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(feed);
    } catch {
      const input = document.getElementById('calendar-feed') as HTMLInputElement | null;
      input?.select();
      document.execCommand('copy');
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  async function connect(event: FormEvent) {
    event.preventDefault();
    if (await run({ action: 'calendar_connect', url }, setGoogleError)) setUrl('');
  }

  return (
    <div className="panel calendar-settings">
      <section className="settings-block">
        <h3>Tu agenda en Google Calendar</h3>
        <p>Tus exámenes y tareas, en un enlace solo para ti.</p>
        {feed ? (
          <>
            <div className="feed-link">
              <input id="calendar-feed" readOnly value={feed} aria-label="Tu enlace iCal" onFocus={event => event.currentTarget.select()} />
              <button type="button" className="small with-icon" onClick={copy}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <p className="settings-hint">En Google Calendar: Añadir calendario → Desde URL.</p>
            <div className="settings-actions">
              <ConfirmButton
                label="Regenerar enlace"
                question="El enlace de ahora dejará de funcionar."
                confirmLabel="Sí, regenerar"
                disabled={busy}
                onConfirm={() => run({ action: 'calendar_feed', regenerate: true }, setFeedError)}
              />
            </div>
          </>
        ) : (
          <div className="settings-actions">
            <button type="button" className="small" disabled={busy || !signedIn} onClick={() => run({ action: 'calendar_feed' }, setFeedError)}>
              Crear mi enlace
            </button>
          </div>
        )}
        {feedError && (
          <p className="settings-status error" role="alert">
            {feedError}
          </p>
        )}
      </section>

      <section className="settings-block">
        <h3>Google Calendar en tu agenda</h3>
        {!status?.importEnabled ? (
          <p>La importación desde Google Calendar aún no está activada: falta el secreto CALENDAR_KEY.</p>
        ) : google ? (
          <>
            <p className={'settings-status' + (google.status === 'error' ? ' error' : '')} role="status">
              {google.status === 'error' ? google.error : `Sincronizado ${syncedText(google.syncedAt)} · ${plural(google.events, 'evento', 'eventos')}`}
            </p>
            {google.status === 'aviso' && google.error && <p className="settings-status warning">{google.error}</p>}
            <p className="settings-hint">Se revisa solo cada 30 minutos. Los eventos de Google se cambian en Google.</p>
            <div className="settings-actions">
              <button type="button" className="small with-icon" disabled={busy} onClick={() => run({ action: 'calendar_sync' }, setGoogleError)}>
                <RefreshCw size={14} className={busy ? 'spin' : undefined} />
                Sincronizar ahora
              </button>
              {google.held > 0 && (
                <ConfirmButton
                  label="Quitar los que ya no están"
                  question={`Se quitarán de tu agenda ${plural(google.held, 'evento', 'eventos')} que Google ya no tiene.`}
                  confirmLabel="Sí, quitarlos"
                  disabled={busy}
                  onConfirm={() => run({ action: 'calendar_sync', force: true }, setGoogleError)}
                />
              )}
              <ConfirmButton
                label="Desconectar"
                question="Se quitarán de tu agenda los eventos de Google."
                confirmLabel="Sí, desconectar"
                disabled={busy}
                onConfirm={() => run({ action: 'calendar_disconnect' }, setGoogleError)}
              />
            </div>
          </>
        ) : (
          <form onSubmit={connect}>
            <label className="settings-field calendar-url">
              Dirección secreta en formato iCal
              <input
                type="url"
                required
                value={url}
                onChange={event => setUrl(event.target.value)}
                placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            <p className="settings-hint">En Google Calendar: Configuración → tu calendario → Integrar el calendario.</p>
            <div className="settings-actions">
              <button className="primary" disabled={busy || !signedIn || !url.trim()}>
                {busy ? 'Conectando…' : 'Conectar'}
              </button>
            </div>
          </form>
        )}
        {googleError && (
          <p className="settings-status error" role="alert">
            {googleError}
          </p>
        )}
      </section>
    </div>
  );
}
