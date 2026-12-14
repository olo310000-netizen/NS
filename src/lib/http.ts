/** Utilidades HTTP del Worker (sin dependencias). */

/**
 * Lee el cuerpo de una petición (o de una respuesta) sin pasar de `max` bytes, diga lo
 * que diga Content-Length. null si es más grande.
 */
export async function readBody(req: { headers: Headers; body: ReadableStream<Uint8Array> | null }, max: number): Promise<string | null> {
  if (Number(req.headers.get('content-length') || 0) > max) return null;
  if (!req.body) return '';
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/** Error con un mensaje pensado para el alumno: la API lo devuelve tal cual (400). */
export class UserError extends Error {}
