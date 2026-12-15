// Tipos de los bindings del Worker (ver wrangler.json y Publicar.command).
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    ASSETS: Fetcher;
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
    /** Workers AI (wrangler.json). */
    AI?: Ai;
    /** "fake": respuestas fijas en vez de la IA real (wrangler dev en local). */
    AI_PROVIDER?: string;
    /** Secreto: clave AES de 32 bytes en base64 para cifrar la dirección de Google Calendar. */
    CALENDAR_KEY?: string;
    /** Solo en local (config temporal): descarga los calendarios de este origen en vez de calendar.google.com. */
    CALENDAR_DEV_ORIGIN?: string;
    /** Secretos de las notificaciones Web Push: claves VAPID en base64url y contacto (mailto:…). */
    VAPID_PUBLIC_KEY?: string;
    VAPID_PRIVATE_KEY?: string;
    VAPID_SUBJECT?: string;
    /** Solo en local (config temporal): manda las notificaciones a este origen en vez de al servicio del navegador. */
    PUSH_DEV_ORIGIN?: string;
  }
}

// schema.sql entra en el Worker como texto (esbuild --loader:.sql=text).
declare module '*.sql' {
  const text: string;
  export default text;
}
