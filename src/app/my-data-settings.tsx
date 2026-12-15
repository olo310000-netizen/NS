'use client';
// Ajustes → Mis datos (ver src/lib/my-data.ts): descargar todo en un JSON y borrarlo todo.
// Para borrar hay que escribir BORRAR; después se cierra la sesión.
import { useState, type FormEvent } from 'react';
import { Download } from 'lucide-react';
import { errorText, postJson } from './api-client';

const WORD = 'BORRAR';

export default function MyDataSettings({ signedIn }: { signedIn: boolean }) {
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function remove(event: FormEvent) {
    event.preventDefault();
    if (typed.trim() !== WORD) return;
    setBusy(true);
    setError('');
    try {
      await postJson('/api/workspace', { action: 'delete_my_data', confirm: WORD });
      // Lo que queda en este navegador: lo guardado aquí y la suscripción de notificaciones.
      try {
        localStorage.clear();
        const registration = await navigator.serviceWorker?.getRegistration();
        await (await registration?.pushManager.getSubscription())?.unsubscribe();
      } catch {
        // Nada que limpiar.
      }
      location.href = '/oauth2/sign_out';
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  function cancel() {
    setAsking(false);
    setTyped('');
    setError('');
  }

  return (
    <div className="panel my-data">
      <section className="settings-block">
        <h3>Descargar mis datos</h3>
        <p>Tu agenda, notas, ajustes, progreso, sesiones de concentración y chats con la IA, en un archivo JSON.</p>
        <div className="settings-actions">
          {signedIn ? (
            <a className="small with-icon button-link" href="/api/export" download>
              <Download size={14} />
              Descargar
            </a>
          ) : (
            <button type="button" className="small" disabled>
              Descargar
            </button>
          )}
        </div>
      </section>

      <section className="settings-block">
        <h3>Borrar mis datos</h3>
        <p>Se borra todo lo tuyo de Norte Student, también tu cuenta, y se cierra la sesión. No se puede deshacer.</p>
        {asking ? (
          <form className="delete-confirm" onSubmit={remove}>
            <label className="settings-field">
              Escribe {WORD} para confirmar
              <input
                value={typed}
                onChange={event => setTyped(event.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                autoFocus
              />
            </label>
            <div className="settings-actions">
              <button className="danger-button" disabled={busy || typed.trim() !== WORD}>
                {busy ? 'Borrando…' : 'Borrar todo'}
              </button>
              <button type="button" className="small" disabled={busy} onClick={cancel}>
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <div className="settings-actions">
            <button type="button" className="small danger-outline" disabled={!signedIn} onClick={() => setAsking(true)}>
              Borrar mis datos
            </button>
          </div>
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
