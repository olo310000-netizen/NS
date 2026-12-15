'use client';
// /privacidad: qué datos guarda Norte Student y para qué, corto y de tú. Se abre sin sesión
// (enlazada en el registro y en Ajustes → Cuenta).
import { ArrowLeft } from 'lucide-react';

const SECTIONS: [string, string][] = [
  [
    'Qué guardamos',
    'Tu correo y tu nombre; si entras con contraseña, solo su resumen cifrado. Y lo que haces en la app: agenda, notas, ejercicios hechos, sesiones de concentración, ajustes y tus conversaciones con el Profesor IA.',
  ],
  [
    'Lo que no guardamos',
    'Las fotos que mandas al Profesor IA ni las grabaciones de voz: se usan para responderte y se descartan. De una foto solo queda una descripción breve en el historial.',
  ],
  ['Para qué', 'Solo para que la app funcione para ti. No vendemos tus datos, no hay publicidad y no se usan para nada más.'],
  [
    'Dónde',
    'En Cloudflare, donde funciona la app (también la IA, con Workers AI). Si entras con Google, Google nos confirma tu correo y tu nombre. Si la app manda correos, van por un servicio de correo.',
  ],
  [
    'Quién lo ve',
    'Tú. El administrador de la beta solo ve tu correo, tu nombre, tu curso, cuándo entraste y cuánto usas la app en números; nunca tus notas, tareas ni chats.',
  ],
  [
    'Tus derechos',
    'En Ajustes → Mis datos puedes descargar todo lo tuyo o borrarlo todo, también la cuenta. Si tienes menos de 14 años, necesitas el permiso de tu madre, padre o tutor.',
  ],
];

export function PrivacyPage() {
  return (
    <main className="privacy-page">
      <article className="panel privacy-card">
        <a className="auth-brand" href="/">
          <img src="/norte-compass.svg" width="30" height="30" alt="" />
          Norte Student
        </a>
        <h1>Privacidad</h1>
        <p className="privacy-lead">Norte Student está en beta cerrada. Esto es lo que pasa con tus datos.</p>
        <div className="privacy-grid">
          {SECTIONS.map(([title, text]) => (
            <section key={title}>
              <h2>{title}</h2>
              <p>{text}</p>
            </section>
          ))}
        </div>
        <button type="button" className="text-button privacy-back" onClick={() => (history.length > 1 ? history.back() : (location.href = '/'))}>
          <ArrowLeft size={14} /> Volver
        </button>
      </article>
    </main>
  );
}
