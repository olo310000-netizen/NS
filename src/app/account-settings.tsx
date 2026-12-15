'use client';
// Ajustes → Cuenta: nombre, correo, volver a ver la guía, privacidad, el panel de administración
// (solo para ADMIN_EMAILS) y cerrar la sesión (ya no está en la barra lateral).
import { useState } from 'react';
import { Compass, LogOut, Shield, ShieldCheck } from 'lucide-react';
import type { WelcomeStep } from '../lib/account-api';
import { errorText, postJson } from './api-client';

/** Lo que devuelve GET /api/account. */
export type AccountInfo = { email: string; name: string; method: string; emailVerified: boolean; admin: boolean; welcome: WelcomeStep; mail: boolean };

const methodText = (method: string) =>
  method.includes('google') && method.includes('password')
    ? 'Google y contraseña'
    : method.includes('google')
      ? 'Google'
      : method
        ? 'Correo y contraseña'
        : 'Google';

export default function AccountSettings({
  account,
  onChanged,
  onGuide,
}: {
  account: AccountInfo | null;
  onChanged: (account: AccountInfo) => void;
  onGuide: () => void;
}) {
  const [name, setName] = useState(account?.name ?? '');
  const [state, setState] = useState<{ busy?: boolean; ok?: string; error?: string }>({});
  const changed = !!account && name.trim() !== account.name;

  async function run(body: object, ok: string, after?: () => void) {
    setState({ busy: true });
    try {
      await postJson('/api/account', body);
      after?.();
      setState({ ok });
    } catch (e) {
      setState({ error: errorText(e) });
    }
  }

  return (
    <div className="panel account-settings">
      {account && (
        <section className="settings-block">
          <h3>Tu cuenta</h3>
          <form
            className="settings-row account-name"
            onSubmit={event => {
              event.preventDefault();
              if (changed && name.trim())
                void run({ action: 'name', name: name.trim() }, 'Nombre guardado.', () => onChanged({ ...account, name: name.trim() }));
            }}
          >
            <label className="settings-field">
              Nombre
              <input value={name} maxLength={60} autoComplete="given-name" onChange={event => setName(event.target.value)} />
            </label>
            {changed && (
              <button className="small" disabled={state.busy || !name.trim()}>
                Guardar
              </button>
            )}
          </form>
          <p className="account-line">
            {account.email || 'Sin correo'} · {methodText(account.method)}
            {account.emailVerified && <ShieldCheck size={14} aria-label="Correo verificado" className="account-verified" />}
          </p>
          {!account.emailVerified && account.email && (
            <p className="account-note">
              Tu correo aún no está verificado.{' '}
              {account.mail && (
                <button
                  type="button"
                  className="text-button"
                  disabled={state.busy}
                  onClick={() => void run({ action: 'verify_again' }, 'Te lo hemos vuelto a mandar. Mira tu correo.')}
                >
                  Volver a mandar
                </button>
              )}
            </p>
          )}
          {state.ok && (
            <p className="account-ok" role="status">
              {state.ok}
            </p>
          )}
          {state.error && (
            <p className="account-error" role="alert">
              {state.error}
            </p>
          )}
          <div className="settings-actions">
            <button type="button" className="small with-icon" onClick={onGuide}>
              <Compass size={14} />
              Ver guía
            </button>
            <a className="small with-icon button-link" href="/privacidad">
              <Shield size={14} />
              Privacidad
            </a>
            {account?.admin && (
              <a className="small with-icon button-link" href="/admin">
                <ShieldCheck size={14} />
                Administración
              </a>
            )}
          </div>
        </section>
      )}
      <section className="settings-block">
        <h3>Sesión</h3>
        <p>Sales de Norte Student en este dispositivo. Tus datos se quedan guardados.</p>
        <div className="settings-actions">
          <a className="small with-icon button-link" href="/oauth2/sign_out">
            <LogOut size={14} />
            Cerrar sesión
          </a>
        </div>
      </section>
    </div>
  );
}
