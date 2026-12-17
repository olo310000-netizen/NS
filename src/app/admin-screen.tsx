'use client';
// Panel /admin (solo ADMIN_EMAILS): resumen de usuarios, lista con su uso en números, límites
// de la IA, uso de hoy, transcripción de ejercicios (Gemini) y secretos. Nunca enseña notas, tareas ni chats.
// Datos: GET/POST /api/admin (src/lib/admin.ts). Sin scroll en ordenador e iPad: pestañas y páginas.
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, Copy, KeyRound, Search, Trash2, UserX, UserCheck, X } from 'lucide-react';
import { apiJson, errorText, postJson } from './api-client';
import { Pager, Tabs, useElementSize } from './fit-screen';

type Limits = { studentDailyMessages: number; photoDailyLimit: number; globalDailyNeurons: number };
type Secret = { name: string; purpose: string; set: boolean; optional: boolean };
type Counts = {
  ejercicios: number;
  hechos: number;
  dudosos: number;
  errores: number;
  pendientes: number;
  en_curso: number;
  comparados: number;
  revisados: number;
};
type Stage = 'primera' | 'segunda' | 'pdf' | 'revision' | 'fin';
type GeminiModel = {
  clave: string;
  nombre: string;
  id: string | null;
  estado: 'listo' | 'esperando' | 'no está' | 'sin comprobar';
  espera_hasta: string | null;
  hoy: { peticiones: number; tope: number; limite: number };
  ejercicios: number;
  ultimo_error: string | null;
};
/** Progreso de la transcripción (transcriptionProgress de src/lib/ai/transcribe-store.ts). */
type Transcription = {
  total: Counts;
  etapas: Record<Stage, number>;
  /** De los que están en la revisión, los que esperan al último modelo. */
  revision_final: number;
  /** Clasificar por tipo (de los transcritos bien con algún tema que tiene lista). */
  tipos?: { clasificados: number; sin_tipo: number; pendientes: number };
  asignaturas: (Counts & { asignatura: string; nombre: string; desde: 'imagen' | 'pdf'; preparada: boolean })[];
  modelos: GeminiModel[];
  estimacion: { horas_que_faltan: number | null; revisiones_previstas: number; dudosos_por_ciento: number };
};
type Overview = {
  users: Record<'total' | 'active7' | 'active30' | 'google' | 'password' | 'unverified' | 'disabled' | 'legacy', number>;
  signups: { day: string; count: number }[];
  aiToday: { day: string; questions: number; photos: number; neurons: number };
  limits: Limits;
  defaults: Limits;
  secrets: Secret[];
  transcription: Transcription;
};
type Usage = {
  aiToday: number;
  ai30: number;
  photos30: number;
  entries: number;
  exercises: number;
  grades: number;
  focusMinutes: number;
  conversations: number;
};
type UserRow = {
  id: string;
  email: string;
  name: string;
  method: string;
  emailVerified: boolean;
  disabled: boolean;
  course: string | null;
  createdAt: string;
  lastSeen: string;
  usage: Usage;
};
type UserList = { total: number; page: number; pages: number; users: UserRow[] };

const number = (value: number) => value.toLocaleString('es-ES');
const shortDate = (value: string) => (value ? new Date(value).toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'short' }) : '—');
const dayLabel = (day: string) => new Date(day + 'T12:00:00Z').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
function ago(value: string) {
  if (!value) return '—';
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60_000);
  if (minutes < 60) return 'hace un rato';
  if (minutes < 24 * 60) return `hace ${Math.round(minutes / 60)} h`;
  const days = Math.round(minutes / 1440);
  return days === 1 ? 'ayer' : days < 30 ? `hace ${days} días` : shortDate(value);
}

const TABS = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'usuarios', label: 'Usuarios' },
  { id: 'ia', label: 'IA' },
  { id: 'transcripcion', label: 'Transcripción' },
  { id: 'plantillas', label: 'Plantillas' },
  { id: 'sistema', label: 'Secretos' },
] as const;
type Tab = (typeof TABS)[number]['id'];

export default function AdminScreen() {
  const [tab, setTab] = useState<Tab>('resumen');
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const load = () =>
    apiJson<Overview>('/api/admin')
      .then(value => {
        setData(value);
        setError('');
      })
      .catch(e => setError(errorText(e)));
  useEffect(() => void load(), []);

  return (
    <div className="admin-page">
      <header className="admin-top">
        <a className="admin-back" href="/" aria-label="Volver a la app">
          <ArrowLeft size={17} />
        </a>
        <h1>Administración</h1>
        {data && <Tabs tabs={TABS} value={tab} onChange={setTab} label="Apartados del panel" />}
      </header>
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p className="admin-muted">Cargando…</p>}
      {data && (
        <main className="admin-body">
          {tab === 'resumen' && <Summary data={data} />}
          {tab === 'usuarios' && <Users onChanged={load} />}
          {tab === 'ia' && <AiPanel data={data} onSaved={limits => setData({ ...data, limits })} />}
          {tab === 'transcripcion' && <TranscriptionPanel t={data.transcription} />}
          {tab === 'plantillas' && <TemplatesPanel />}
          {tab === 'sistema' && <SecretsPanel secrets={data.secrets} />}
        </main>
      )}
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="panel admin-stat">
      <span>{label}</span>
      <strong>{number(value)}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

function Summary({ data }: { data: Overview }) {
  const { users, signups } = data;
  const month = signups.reduce((sum, day) => sum + day.count, 0);
  return (
    <div className="admin-summary">
      <div className="admin-stats">
        <Stat label="Usuarios" value={users.total} note={users.legacy ? `y ${number(users.legacy)} sin ficha todavía` : undefined} />
        <Stat label="Activos en 7 días" value={users.active7} />
        <Stat label="Activos en 30 días" value={users.active30} />
        <Stat label="Altas en 30 días" value={month} />
      </div>
      <section className="panel admin-chart-card">
        <SignupChart signups={signups} />
      </section>
      <p className="admin-facts">
        <span>Con Google: {number(users.google)}</span>
        <span>Con contraseña: {number(users.password)}</span>
        <span>Correo sin verificar: {number(users.unverified)}</span>
        <span>Desactivadas: {number(users.disabled)}</span>
      </p>
    </div>
  );
}

/** Altas por día (30 días): una sola serie, barras finas y el dato del día al pasar por encima. */
function SignupChart({ signups }: { signups: { day: string; count: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  // Se dibuja al tamaño real del hueco (en píxeles), para que el texto no se estire.
  const [ref, size] = useElementSize<HTMLDivElement>();
  const max = Math.max(1, ...signups.map(day => day.count));
  const width = Math.max(200, size.width);
  const height = Math.max(80, size.height - 22);
  const top = 16;
  const slot = width / signups.length;
  const bar = Math.max(3, Math.min(24, slot - 4));
  const shown = hover === null ? null : signups[hover];
  return (
    <figure className="admin-chart">
      <figcaption>
        <strong>Altas por día</strong>
        <span>{shown ? `${dayLabel(shown.day)}: ${shown.count} ${shown.count === 1 ? 'alta' : 'altas'}` : 'Últimos 30 días'}</span>
      </figcaption>
      <div className="admin-chart-box" ref={ref}>
        {size.width > 0 && (
          <svg
            width={width}
            height={height + 22}
            role="img"
            aria-label={`Altas por día en los últimos 30 días. Máximo: ${max}.`}
            onMouseLeave={() => setHover(null)}
          >
            <line x1="0" x2={width} y1={top} y2={top} style={{ stroke: 'var(--chart-grid)', strokeDasharray: '3 4' }} />
            <text x={width} y={top - 5} textAnchor="end" style={{ fill: 'var(--muted)', fontSize: 11 }}>
              {max}
            </text>
            {signups.map((day, i) => {
              const h = (day.count / max) * (height - top);
              const x = i * slot + (slot - bar) / 2;
              const r = Math.min(4, bar / 2, h);
              const y = height - h;
              return (
                <g key={day.day} onMouseEnter={() => setHover(i)}>
                  <rect x={i * slot} y={0} width={slot} height={height} style={{ fill: hover === i ? 'var(--soft)' : 'transparent' }} />
                  {h > 0 && (
                    <path
                      d={`M${x},${height} V${y + r} Q${x},${y} ${x + r},${y} H${x + bar - r} Q${x + bar},${y} ${x + bar},${y + r} V${height} Z`}
                      style={{ fill: hover === i ? 'var(--accent-ink)' : 'var(--accent-fill)' }}
                    />
                  )}
                </g>
              );
            })}
            <line x1="0" x2={width} y1={height} y2={height} style={{ stroke: 'var(--line-strong)' }} />
            {[0, 14, 29].map(i => (
              <text
                key={i}
                x={i === 0 ? 0 : i === 29 ? width : i * slot + slot / 2}
                y={height + 16}
                textAnchor={i === 0 ? 'start' : i === 29 ? 'end' : 'middle'}
                style={{ fill: 'var(--muted)', fontSize: 11 }}
              >
                {dayLabel(signups[i].day)}
              </text>
            ))}
          </svg>
        )}
      </div>
    </figure>
  );
}

function Users({ onChanged }: { onChanged: () => void }) {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [list, setList] = useState<UserList | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<UserRow | null>(null);
  const load = () =>
    apiJson<UserList>(`/api/admin?lista=1&pagina=${page}&q=${encodeURIComponent(search)}`)
      .then(value => {
        setList(value);
        setError('');
      })
      .catch(e => setError(errorText(e)));
  useEffect(() => void load(), [page, search]);

  function submit(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setSearch(query.trim());
  }
  return (
    <div className="admin-users">
      <form className="admin-search" onSubmit={submit} role="search">
        <Search size={15} aria-hidden="true" />
        <input
          value={query}
          placeholder="Buscar por correo o nombre"
          aria-label="Buscar por correo o nombre"
          onChange={event => setQuery(event.target.value)}
        />
        {list && <span className="admin-muted">{number(list.total)} en total</span>}
      </form>
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      {list && (
        <div className="panel admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Cuenta</th>
                <th>Curso</th>
                <th>Alta</th>
                <th>Último acceso</th>
                <th title="Preguntas a la IA hoy y en 30 días">IA hoy · 30 d</th>
                <th title="Fotos en 30 días">Fotos</th>
                <th title="Tareas y bloques de la Agenda">Agenda</th>
                <th title="Ejercicios hechos">Ejercicios</th>
              </tr>
            </thead>
            <tbody>
              {list.users.map(user => (
                <tr key={user.id} className={user.disabled ? 'off' : ''} onClick={() => setOpen(user)}>
                  <td>
                    <button type="button" className="admin-user" onClick={() => setOpen(user)}>
                      <strong>{user.name || 'Sin nombre'}</strong>
                      <span>
                        {user.email}
                        {!user.emailVerified && <em> · sin verificar</em>}
                        {user.disabled && <em> · desactivada</em>}
                      </span>
                    </button>
                  </td>
                  <td>{user.course ? `${user.course}.º` : '—'}</td>
                  <td>{shortDate(user.createdAt)}</td>
                  <td>{ago(user.lastSeen)}</td>
                  <td>
                    {user.usage.aiToday} · {user.usage.ai30}
                  </td>
                  <td>{user.usage.photos30}</td>
                  <td>{user.usage.entries}</td>
                  <td>{user.usage.exercises}</td>
                </tr>
              ))}
              {!list.users.length && (
                <tr>
                  <td colSpan={8} className="admin-muted">
                    No hay ninguna cuenta{search ? ' con esa búsqueda' : ''}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <Pager page={list.page - 1} pages={list.pages} onChange={value => setPage(value + 1)} label="Páginas de usuarios" />
        </div>
      )}
      {open && (
        <UserPanel
          user={open}
          onClose={() => setOpen(null)}
          onChanged={() => {
            setOpen(null);
            void load();
            onChanged();
          }}
        />
      )}
    </div>
  );
}

function UserPanel({ user, onClose, onChanged }: { user: UserRow; onClose: () => void; onChanged: () => void }) {
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  const [confirm, setConfirm] = useState<'disable' | 'delete' | null>(null);
  const [typed, setTyped] = useState('');
  const [link, setLink] = useState<{ link: string; hours: number } | null>(null);
  const [copied, setCopied] = useState(false);

  async function act(body: object, after: (data: any) => void) {
    setState({ busy: true });
    try {
      after(await postJson('/api/admin', body));
      setState({});
    } catch (e) {
      setState({ error: errorText(e) });
    }
  }
  const facts: [string, number | string][] = [
    ['Preguntas a la IA hoy', user.usage.aiToday],
    ['Preguntas en 30 días', user.usage.ai30],
    ['Fotos en 30 días', user.usage.photos30],
    ['Conversaciones', user.usage.conversations],
    ['Bloques de la Agenda', user.usage.entries],
    ['Ejercicios hechos', user.usage.exercises],
    ['Notas', user.usage.grades],
    ['Minutos de concentración', user.usage.focusMinutes],
  ];
  return (
    <div className="overlay" onClick={event => event.target === event.currentTarget && onClose()}>
      <section className="modal admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-user-title">
        <button className="close icon" aria-label="Cerrar" onClick={onClose}>
          <X />
        </button>
        <h2 id="admin-user-title">{user.name || 'Sin nombre'}</h2>
        <p className="admin-muted">
          {user.email} · {user.method.includes('google') ? 'Google' : ''}
          {user.method.includes('google') && user.method.includes('password') ? ' y ' : ''}
          {user.method.includes('password') ? 'contraseña' : ''} · alta {shortDate(user.createdAt)} · {ago(user.lastSeen)}
        </p>
        <dl className="admin-facts-grid">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {link ? (
          <div className="admin-link">
            <p>Mándale este enlace. Sirve una vez y caduca en {link.hours} horas.</p>
            <div>
              <input readOnly value={link.link} aria-label="Enlace para elegir contraseña nueva" onFocus={event => event.target.select()} />
              <button
                type="button"
                className="small with-icon"
                onClick={() =>
                  navigator.clipboard?.writeText(link.link).then(
                    () => setCopied(true),
                    () => setCopied(false),
                  )
                }
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>
        ) : confirm === 'delete' ? (
          <div className="admin-confirm danger-zone">
            <p>Se borra la cuenta y todo lo suyo. No se puede deshacer. Escribe su correo para confirmar.</p>
            <input value={typed} aria-label="Correo de la cuenta" autoComplete="off" onChange={event => setTyped(event.target.value)} />
            <div className="admin-actions">
              <button type="button" className="text-button" onClick={() => setConfirm(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="danger"
                disabled={state.busy || typed.trim().toLowerCase() !== user.email}
                onClick={() => void act({ action: 'delete', id: user.id, confirm: typed }, onChanged)}
              >
                Borrar la cuenta
              </button>
            </div>
          </div>
        ) : confirm === 'disable' ? (
          <div className="admin-confirm">
            <p>{user.disabled ? 'Podrá volver a entrar.' : 'No podrá entrar y se cerrarán sus sesiones. Sus datos se quedan.'}</p>
            <div className="admin-actions">
              <button type="button" className="text-button" onClick={() => setConfirm(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="primary"
                disabled={state.busy}
                onClick={() => void act({ action: 'disable', id: user.id, disabled: !user.disabled }, onChanged)}
              >
                {user.disabled ? 'Activar' : 'Desactivar'}
              </button>
            </div>
          </div>
        ) : (
          <div className="admin-actions">
            <button type="button" className="small with-icon" disabled={state.busy} onClick={() => void act({ action: 'reset_link', id: user.id }, setLink)}>
              <KeyRound size={14} /> Enlace para nueva contraseña
            </button>
            <button type="button" className="small with-icon" onClick={() => setConfirm('disable')}>
              {user.disabled ? <UserCheck size={14} /> : <UserX size={14} />}
              {user.disabled ? 'Activar' : 'Desactivar'}
            </button>
            <button type="button" className="small with-icon danger" onClick={() => setConfirm('delete')}>
              <Trash2 size={14} /> Borrar
            </button>
          </div>
        )}
        {state.error && (
          <p className="admin-error" role="alert">
            {state.error}
          </p>
        )}
      </section>
    </div>
  );
}

const LIMIT_FIELDS: { key: keyof Limits; label: string; unit: string }[] = [
  { key: 'studentDailyMessages', label: 'Preguntas al día por alumno', unit: 'preguntas' },
  { key: 'photoDailyLimit', label: 'Fotos al día por alumno', unit: 'fotos' },
  { key: 'globalDailyNeurons', label: 'Tope diario de toda la app', unit: 'neuronas' },
];

function AiPanel({ data, onSaved }: { data: Overview; onSaved: (limits: Limits) => void }) {
  const [form, setForm] = useState(
    () => Object.fromEntries(LIMIT_FIELDS.map(field => [field.key, String(data.limits[field.key])])) as Record<keyof Limits, string>,
  );
  const [state, setState] = useState<{ busy?: boolean; ok?: boolean; error?: string }>({});
  const changed = LIMIT_FIELDS.some(field => Number(form[field.key]) !== data.limits[field.key]);
  const today = data.aiToday;
  const used = Math.min(100, Math.round((today.neurons / Math.max(1, data.limits.globalDailyNeurons)) * 100));

  async function save(event: FormEvent) {
    event.preventDefault();
    setState({ busy: true });
    try {
      const limits = Object.fromEntries(LIMIT_FIELDS.map(field => [field.key, Number(form[field.key])]));
      const result = await postJson<{ limits: Limits }>('/api/admin', { action: 'limits', limits });
      onSaved(result.limits);
      setState({ ok: true });
    } catch (e) {
      setState({ error: errorText(e) });
    }
  }
  return (
    <div className="admin-two">
      <section className="panel admin-card">
        <h2>Uso de hoy</h2>
        <p className="admin-muted">Día {today.day} (UTC, como el contador de Cloudflare)</p>
        <div className="admin-stats compact">
          <Stat label="Preguntas" value={today.questions} />
          <Stat label="Fotos" value={today.photos} />
          <Stat label="Neuronas" value={Math.round(today.neurons)} note={`de ${number(data.limits.globalDailyNeurons)}`} />
        </div>
        <div className="admin-meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={used} aria-label="Neuronas gastadas hoy">
          <i style={{ width: used + '%' }} />
        </div>
      </section>
      <form className="panel admin-card" onSubmit={save}>
        <h2>Límites de la IA</h2>
        <p className="admin-muted">Se aplican al momento, sin publicar nada.</p>
        {LIMIT_FIELDS.map(field => (
          <label key={field.key} className="admin-field">
            <span>{field.label}</span>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              required
              value={form[field.key]}
              onChange={event => {
                setForm({ ...form, [field.key]: event.target.value });
                setState({});
              }}
            />
            <small>
              {field.unit} · de partida {number(data.defaults[field.key])}
            </small>
          </label>
        ))}
        <div className="admin-actions">
          {state.ok && (
            <span className="admin-ok" role="status">
              <Check size={14} /> Guardado
            </span>
          )}
          <button className="primary" disabled={!changed || state.busy}>
            {state.busy ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
        {state.error && (
          <p className="admin-error" role="alert">
            {state.error}
          </p>
        )}
      </form>
    </div>
  );
}

type ClassTemplate = { code: string; name: string; version: number; updatedAt: string; users: number; data: { name: string; subjects: unknown[] } };

/** Plantillas de clase de Notas: código, nombre y la configuración de cada asignatura en JSON. */
function TemplatesPanel() {
  const [list, setList] = useState<ClassTemplate[] | null>(null);
  const [editing, setEditing] = useState<{ code: string; text: string; existing: boolean } | null>(null);
  const [state, setState] = useState<{ busy?: boolean; ok?: string; error?: string; confirm?: boolean }>({});
  const load = () =>
    apiJson<{ templates: ClassTemplate[] }>('/api/admin?plantillas')
      .then(value => setList(value.templates))
      .catch(e => setState({ error: errorText(e) }));
  useEffect(() => void load(), []);

  const open = (template: ClassTemplate) => {
    setEditing({ code: template.code, text: JSON.stringify(template.data, null, 2), existing: true });
    setState({});
  };

  /** La configuración de Notas del propio administrador como punto de partida. */
  async function fromMyGrades() {
    setState({ busy: true });
    try {
      const workspace = await apiJson<{ grades?: { configs?: Record<string, Record<string, unknown>> } }>('/api/workspace');
      const configs = Object.entries(workspace.grades?.configs ?? {});
      if (!configs.length) return setState({ error: 'Aún no has configurado ninguna asignatura en Notas.' });
      const subjects = configs.map(([id, config]) => ({
        subject: id.startsWith('propia-') ? '' : id,
        config: { ...config, template: null, termTarget: null, courseTarget: null },
      }));
      setEditing(current => ({
        code: current?.code ?? '',
        existing: current?.existing ?? false,
        text: JSON.stringify({ name: current?.code || 'Mi clase', note: '', subjects }, null, 2),
      }));
      setState({});
    } catch (e) {
      setState({ error: errorText(e) });
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    let data: unknown;
    try {
      data = JSON.parse(editing.text);
    } catch {
      return setState({ error: 'El JSON no es válido: revisa comas y comillas.' });
    }
    setState({ busy: true });
    try {
      const result = await postJson<{ code: string; version: number }>('/api/admin', { action: 'template_save', code: editing.code, data });
      setEditing({ ...editing, code: result.code, existing: true });
      setState({ ok: `Guardada (versión ${result.version}).` });
      void load();
    } catch (e) {
      setState({ error: errorText(e) });
    }
  }

  async function remove() {
    if (!editing) return;
    setState({ busy: true });
    try {
      await postJson('/api/admin', { action: 'template_delete', code: editing.code });
      setEditing(null);
      setState({});
      void load();
    } catch (e) {
      setState({ error: errorText(e) });
    }
  }

  return (
    <div className="admin-two admin-templates">
      <section className="panel admin-card">
        <h2>Plantillas de clase</h2>
        <p className="admin-muted">Los alumnos las importan en Notas con el código. Solo configuración, nunca notas.</p>
        {!list && <p className="admin-muted">Cargando…</p>}
        <ul className="admin-template-list">
          {list?.map(template => (
            <li key={template.code}>
              <button type="button" className={editing?.code === template.code ? 'selected' : ''} onClick={() => open(template)}>
                <strong>{template.code}</strong>
                <span>{template.name}</span>
                <small>
                  v{template.version} · {template.data.subjects.length} asignaturas · {template.users} {template.users === 1 ? 'alumno' : 'alumnos'}
                </small>
              </button>
            </li>
          ))}
        </ul>
        <div className="admin-actions">
          <button
            type="button"
            className="small"
            onClick={() => {
              setEditing({ code: '', text: JSON.stringify({ name: '', note: '', subjects: [] }, null, 2), existing: false });
              setState({});
            }}
          >
            Nueva plantilla
          </button>
        </div>
      </section>
      {editing && (
        <form className="panel admin-card admin-template-editor" onSubmit={save}>
          <h2>{editing.existing ? `Plantilla ${editing.code}` : 'Nueva plantilla'}</h2>
          <label className="admin-field">
            <span>Código</span>
            <input value={editing.code} maxLength={16} required disabled={editing.existing} placeholder="2BA" onChange={event => setEditing({ ...editing, code: event.target.value })} />
          </label>
          <textarea
            className="admin-json"
            spellCheck={false}
            aria-label="Plantilla en JSON"
            value={editing.text}
            onChange={event => {
              setEditing({ ...editing, text: event.target.value });
              setState({});
            }}
          />
          <p className="admin-muted">
            Cada asignatura: «subject» (id de la PAU o de 1.º; vacío en las propias, con «config.name») y su «config» como en Notas (method, categories,
            tests con id, name, term, criteria, special y averageWith). Al guardar con cambios sube la versión y los alumnos ven el aviso.
          </p>
          {state.error && (
            <p className="admin-error" role="alert">
              {state.error}
            </p>
          )}
          <div className="admin-actions">
            {state.ok && (
              <span className="admin-ok" role="status">
                <Check size={14} /> {state.ok}
              </span>
            )}
            {editing.existing &&
              (state.confirm ? (
                <>
                  <span className="admin-muted">Quien la importó conserva su configuración.</span>
                  <button type="button" className="danger" disabled={state.busy} onClick={() => void remove()}>
                    Sí, borrar
                  </button>
                  <button type="button" className="small" onClick={() => setState({})}>
                    Cancelar
                  </button>
                </>
              ) : (
                <button type="button" className="small" onClick={() => setState({ confirm: true })}>
                  <Trash2 size={14} /> Borrar
                </button>
              ))}
            <button type="button" className="small" disabled={state.busy} onClick={() => void fromMyGrades()}>
              Rellenar con mis Notas
            </button>
            <button className="primary" disabled={state.busy}>
              {state.busy ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function SecretsPanel({ secrets }: { secrets: Secret[] }) {
  return (
    <section className="panel admin-card">
      <h2>Secretos</h2>
      <p className="admin-muted">Solo si están puestos, nunca su valor.</p>
      <ul className="admin-secrets two">
        {secrets.map(secret => (
          <li key={secret.name} className={secret.set ? 'set' : secret.optional ? 'optional' : 'missing'}>
            <span className="admin-dot" aria-hidden="true" />
            <code>{secret.name}</code>
            <span>{secret.set ? 'Puesto' : secret.optional ? 'Opcional' : 'Falta'}</span>
            <small>{secret.purpose}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Etapas que se enseñan: la revisión, partida entre los que revisan dudosos y el último modelo. */
const STAGES: { label: string; count: (t: Transcription) => number }[] = [
  { label: 'Primera', count: t => t.etapas.primera },
  { label: 'Segunda', count: t => t.etapas.segunda },
  { label: 'PDF', count: t => t.etapas.pdf },
  { label: 'Revisión', count: t => t.etapas.revision - t.revision_final },
  { label: 'Revisión final', count: t => t.revision_final },
];
const MODEL_STATE: Record<GeminiModel['estado'], { label: string; tone: string }> = {
  listo: { label: 'Listo', tone: 'set' },
  esperando: { label: 'Esperando', tone: 'optional' },
  'no está': { label: 'No está', tone: 'missing' },
  'sin comprobar': { label: 'Sin comprobar', tone: 'optional' },
};
const clock = (value: string) => new Date(value).toLocaleTimeString('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' });

/** «unas 3 horas», «unos 2 días» o «menos de una hora». */
function remaining(hours: number) {
  if (hours < 1) return 'menos de una hora';
  if (hours < 48) return `unas ${number(Math.ceil(hours))} horas`;
  return `unos ${number(Math.ceil(hours / 24))} días`;
}

function TranscriptionPanel({ t }: { t: Transcription }) {
  const hours = t.estimacion.horas_que_faltan;
  return (
    <div className="admin-two">
      <section className="panel admin-card">
        <h2>Progreso</h2>
        <p className="admin-muted">Con la API gratuita de Gemini, cada minuto y a cualquier hora, hasta acabar.</p>
        <p className="admin-big">
          {number(t.etapas.fin)} <span>de {number(t.total.ejercicios)} ejercicios terminados</span>
        </p>
        <p className="admin-facts">
          <span>Hechos: {number(t.total.hechos)}</span>
          <span>Dudosos: {number(t.total.dudosos)}</span>
          <span>Errores: {number(t.total.errores)}</span>
          <span>{hours === null ? 'Sin estimación: falta algún modelo' : hours === 0 ? 'No falta nada' : `Faltan ${remaining(hours)}`}</span>
        </p>
        <p className="admin-facts">
          {STAGES.map(stage => (
            <span key={stage.label}>
              {stage.label}: {number(stage.count(t))}
            </span>
          ))}
        </p>
        {t.tipos && (
          <p className="admin-facts">
            <span>Tipos: {number(t.tipos.clasificados)} clasificados</span>
            <span>Sin tipo: {number(t.tipos.sin_tipo)}</span>
            <span>Por clasificar: {number(t.tipos.pendientes)}</span>
          </p>
        )}
        <ul className="admin-subjects">
          {t.asignaturas.map(subject => {
            const done = subject.ejercicios - subject.pendientes;
            return (
              <li key={subject.asignatura} title={`Hechos ${subject.hechos} · dudosos ${subject.dudosos} · errores ${subject.errores}`}>
                <span>
                  {subject.nombre}
                  {subject.desde === 'pdf' && <em> · PDF</em>}
                </span>
                <span className="admin-meter thin" aria-hidden="true">
                  <i style={{ width: (subject.ejercicios ? Math.round((done / subject.ejercicios) * 100) : 0) + '%' }} />
                </span>
                <small>{subject.preparada ? `${number(done)}/${number(subject.ejercicios)}` : 'en cola'}</small>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="panel admin-card">
        <h2>Modelos</h2>
        <p className="admin-muted">Peticiones de hoy con su tope (con margen). El día de Google acaba a medianoche de California, hacia las 9:00 en Madrid.</p>
        <ul className="admin-secrets admin-models">
          {t.modelos.map(model => {
            const state = MODEL_STATE[model.estado];
            return (
              <li key={model.clave} className={state.tone}>
                <span className="admin-dot" aria-hidden="true" />
                <strong>{model.nombre}</strong>
                <span>{model.estado === 'esperando' && model.espera_hasta ? `Hasta las ${clock(model.espera_hasta)}` : state.label}</span>
                <small>
                  {model.id && <code>{model.id}</code>} Hoy {number(model.hoy.peticiones)} de {number(model.hoy.tope)} · {number(model.ejercicios)} ejercicios
                </small>
                {model.ultimo_error && <small className="admin-model-error">{model.ultimo_error}</small>}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
