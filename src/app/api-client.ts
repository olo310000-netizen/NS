/**
 * Peticiones a la API desde el navegador. Los errores siempre llegan en español: el del
 * servidor si lo da, o uno propio (sin conexión, sesión caducada…), nunca el del navegador
 * («Failed to fetch», «Unexpected token <»…).
 */
export const OFFLINE = 'No se ha podido conectar. Comprueba la conexión y vuelve a intentarlo.';

export class ApiError extends Error {}

function statusText(status: number): string {
  if (status === 401) return 'Tu sesión ha caducado. Recarga la página para volver a entrar.';
  if (status === 413) return 'Demasiados datos de una vez.';
  if (status === 429) return 'Demasiadas peticiones seguidas. Espera un momento.';
  if (status >= 500) return 'El servidor no responde ahora mismo. Inténtalo en un momento.';
  return 'No se ha podido hacer. Inténtalo otra vez.';
}

/** GET o POST a la API; devuelve el JSON o lanza ApiError con un mensaje para el alumno. */
export async function apiJson<T = any>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new ApiError(OFFLINE);
  }
  let data: any = null;
  try {
    data = await response.json();
  } catch {
    // Sin JSON (una página de error, una respuesta cortada…).
  }
  if (!response.ok || data === null) {
    throw new ApiError(typeof data?.error === 'string' && data.error ? data.error : statusText(response.ok ? 500 : response.status));
  }
  return data as T;
}

/** POST con JSON a la API. */
export const postJson = <T = any>(url: string, body: unknown) =>
  apiJson<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** El mensaje para el alumno de cualquier error. */
export const errorText = (error: unknown, fallback = 'No se ha podido hacer. Inténtalo otra vez.') =>
  error instanceof ApiError ? error.message : fallback;
