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
  }
}

// schema.sql entra en el Worker como texto (esbuild --loader:.sql=text).
declare module '*.sql' {
  const text: string;
  export default text;
}
