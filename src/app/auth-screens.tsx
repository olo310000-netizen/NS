'use client';
// Entrar en Norte Student (/entrar): con Google o con correo y contraseña (entrar, crear cuenta y
// «He olvidado mi contraseña»), y elegir contraseña nueva con un enlace (/restablecer).
// Hablan con /api/auth (src/lib/account-api.ts); al entrar, el servidor pone la cookie de sesión.
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { PASSWORD } from '../lib/accounts';
import { errorText, postJson } from './api-client';

type View = 'login' | 'register' | 'forgot';

const NOTICES: Record<string, string> = {
  caducado: 'Ese enlace ya no vale: ha caducado o ya se ha usado.',
  desactivada: 'Esta cuenta está desactivada. Habla con quien te invitó a Norte Student.',
};

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="auth-page">
      <section className="panel auth-card" aria-labelledby="auth-title">
        <a className="auth-brand" href="/">
          <img src="/norte-compass.svg" width="34" height="34" alt="" />
          Norte Student
        </a>
        <h1 id="auth-title">{title}</h1>
        {children}
      </section>
    </main>
  );
}

function PasswordField({ value, onChange, label, autoComplete }: { value: string; onChange: (value: string) => void; label: string; autoComplete: string }) {
  const [shown, setShown] = useState(false);
  const id = useId();
  // El botón del ojo va fuera de la etiqueta: así no entra en el nombre del campo.
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <span className="auth-password">
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          value={value}
          required
          minLength={autoComplete === 'new-password' ? PASSWORD.minLength : undefined}
          maxLength={PASSWORD.maxLength}
          autoComplete={autoComplete}
          onChange={event => onChange(event.target.value)}
        />
        <button type="button" className="auth-eye" aria-label={shown ? 'Ocultar la contraseña' : 'Ver la contraseña'} onClick={() => setShown(!shown)}>
          {shown ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </span>
    </div>
  );
}

export function AuthScreen() {
  const params = new URLSearchParams(location.search);
  const [view, setView] = useState<View>(params.get('registro') !== null ? 'register' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(NOTICES[params.get('enlace') ?? ''] ?? NOTICES[params.get('cuenta') ?? ''] ?? '');
  const [sent, setSent] = useState('');

  function go(next: View) {
    setView(next);
    setError('');
    setSent('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (view === 'forgot') {
        const result = await postJson<{ message: string }>('/api/auth', { action: 'forgot', email });
        setSent(result.message);
        return;
      }
      await postJson('/api/auth', view === 'register' ? { action: 'register', email, password, name } : { action: 'login', email, password });
      // Desde /admin se vuelve allí; si no, a la app (nunca a otra dirección).
      location.href = params.get('volver') === 'admin' ? '/admin' : '/';
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (view === 'forgot')
    return (
      <Shell title="Recupera tu contraseña">
        <p className="auth-lead">Te mandamos un enlace a tu correo para elegir una nueva.</p>
        <form className="auth-form" onSubmit={submit}>
          <label className="auth-field">
            Correo
            <input type="email" value={email} required maxLength={200} autoComplete="email" onChange={event => setEmail(event.target.value)} />
          </label>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          {sent && (
            <p className="auth-ok" role="status">
              {sent}
            </p>
          )}
          <button className="primary" disabled={busy || !!sent}>
            {busy ? 'Mandando…' : 'Mandar enlace'}
          </button>
        </form>
        <button type="button" className="text-button auth-back" onClick={() => go('login')}>
          <ArrowLeft size={14} /> Volver a entrar
        </button>
      </Shell>
    );

  const registering = view === 'register';
  return (
    <Shell title={registering ? 'Crea tu cuenta' : 'Entra en Norte Student'}>
      <a className="auth-google" href="/auth/start">
        <span className="auth-g" aria-hidden="true">
          G
        </span>
        Continuar con Google
      </a>
      <p className="auth-or">
        <span>o con tu correo</span>
      </p>
      <div className="segmented auth-tabs" role="tablist" aria-label="Entrar o crear cuenta">
        {(['login', 'register'] as const).map(option => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={view === option}
            className={view === option ? 'selected' : ''}
            onClick={() => go(option)}
          >
            {option === 'login' ? 'Entrar' : 'Crear cuenta'}
          </button>
        ))}
      </div>
      <form className="auth-form" onSubmit={submit}>
        {registering && (
          <label className="auth-field">
            Nombre
            <input value={name} maxLength={60} autoComplete="given-name" onChange={event => setName(event.target.value)} />
          </label>
        )}
        <label className="auth-field">
          Correo
          <input type="email" value={email} required maxLength={200} autoComplete="email" onChange={event => setEmail(event.target.value)} />
        </label>
        <PasswordField
          label={registering ? `Contraseña (mínimo ${PASSWORD.minLength} caracteres)` : 'Contraseña'}
          value={password}
          onChange={setPassword}
          autoComplete={registering ? 'new-password' : 'current-password'}
        />
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? 'Un momento…' : registering ? 'Crear cuenta' : 'Entrar'}
        </button>
      </form>
      {registering ? (
        <p className="auth-small">
          Al crear la cuenta aceptas la <a href="/privacidad">política de privacidad</a>.
        </p>
      ) : (
        <p className="auth-small">
          <button type="button" className="text-button" onClick={() => go('forgot')}>
            He olvidado mi contraseña
          </button>
          <span aria-hidden="true"> · </span>
          <a href="/privacidad">Privacidad</a>
        </p>
      )}
    </Shell>
  );
}

/** /restablecer?token=…: contraseña nueva con el enlace del correo o del administrador. */
export function ResetScreen() {
  const token = new URLSearchParams(location.search).get('token') ?? '';
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(token ? '' : NOTICES.caducado);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await postJson('/api/auth', { action: 'reset', token, password });
      location.href = '/';
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="Elige una contraseña nueva">
      <p className="auth-lead">Al guardarla se cierra la sesión en tus otros dispositivos.</p>
      <form className="auth-form" onSubmit={submit}>
        <PasswordField
          label={`Contraseña nueva (mínimo ${PASSWORD.minLength} caracteres)`}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
        />
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy || !token}>
          {busy ? 'Guardando…' : 'Guardar y entrar'}
        </button>
      </form>
      <a className="text-button auth-back" href="/entrar">
        <ArrowLeft size={14} /> Volver a entrar
      </a>
    </Shell>
  );
}
