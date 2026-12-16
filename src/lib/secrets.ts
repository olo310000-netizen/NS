/**
 * Secretos del Worker (Cloudflare → Workers → norte-student → Settings → Variables and Secrets,
 * siempre de tipo «Secret», o `npx wrangler secret put NOMBRE`). Aquí solo se mira si están puestos:
 * los mensajes dicen cuál falta, nunca su valor. Sin dependencias, para los tests y /admin.
 */

export type SecretInfo = { name: string; purpose: string; optional?: boolean };

/** Todos los secretos que usa la app y para qué. */
export const SECRETS: SecretInfo[] = [
  { name: 'GOOGLE_CLIENT_ID', purpose: 'Entrar con Google' },
  { name: 'GOOGLE_CLIENT_SECRET', purpose: 'Entrar con Google' },
  { name: 'CALENDAR_KEY', purpose: 'Importar Google Calendar' },
  { name: 'VAPID_PUBLIC_KEY', purpose: 'Notificaciones' },
  { name: 'VAPID_PRIVATE_KEY', purpose: 'Notificaciones' },
  { name: 'VAPID_SUBJECT', purpose: 'Notificaciones' },
  { name: 'GEMINI_API_KEY', purpose: 'Transcripción de ejercicios con la API gratuita de Gemini' },
  { name: 'TRANSCRIBE_TOKEN', purpose: 'Progreso de la transcripción (/api/transcripciones)' },
  { name: 'ADMIN_EMAILS', purpose: 'Quién entra en /admin' },
  { name: 'RESEND_API_KEY', purpose: 'Correos de la app con Resend (verificar el correo y recuperar la contraseña)', optional: true },
  { name: 'EMAIL_FROM', purpose: 'Remitente de los correos (p. ej. Norte Student <hola@tudominio.es>)', optional: true },
];

type Env = Record<string, unknown>;

/** Valor del secreto sin espacios ('' si no está o no es texto). */
export function secretValue(env: Env, name: string): string {
  const value = env[name];
  return typeof value === 'string' ? value.trim() : '';
}

/** Los que faltan de una lista, en el mismo orden. */
export function missingSecrets(env: Env, names: string[]): string[] {
  return names.filter(name => !secretValue(env, name));
}

/** «Falta el secreto X.» o «Faltan los secretos X e Y.» ('' si no falta ninguno). */
export function missingText(names: string[]): string {
  if (!names.length) return '';
  if (names.length === 1) return `Falta el secreto ${names[0]}.`;
  return `Faltan los secretos ${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}.`;
}

/** Estado de todos los secretos para /admin: solo si están puestos, nunca el valor. */
export function secretsStatus(env: Env): { name: string; purpose: string; set: boolean; optional: boolean }[] {
  return SECRETS.map(secret => ({ name: secret.name, purpose: secret.purpose, set: !!secretValue(env, secret.name), optional: !!secret.optional }));
}
