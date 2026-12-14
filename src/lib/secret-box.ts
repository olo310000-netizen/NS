/**
 * Cifrado con Web Crypto (sin dependencias), para guardar en D1 la dirección secreta del
 * Google Calendar de cada alumno. AES-GCM de 256 bits; la clave está en un secreto de
 * Cloudflare (CALENDAR_KEY: 32 bytes en base64, p. ej. `openssl rand -base64 32`).
 * El texto cifrado va ligado al alumno: no se puede abrir con el id de otro.
 */

const encoder = new TextEncoder();

function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const raw = atob(text);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function importKey(keyBase64: string): Promise<CryptoKey> {
  let raw: Uint8Array<ArrayBuffer>;
  try {
    raw = fromBase64(keyBase64.trim());
  } catch {
    raw = new Uint8Array();
  }
  if (raw.length !== 32) throw new Error('La clave tiene que ser de 32 bytes en base64 (openssl rand -base64 32).');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** "v1.<iv>.<cifrado>" en base64. */
export async function sealBox(text: string, keyBase64: string, context: string): Promise<string> {
  const key = await importKey(keyBase64);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(context) }, key, encoder.encode(text));
  return `v1.${toBase64(iv)}.${toBase64(new Uint8Array(sealed))}`;
}

/** Descifra lo de sealBox. Falla si la clave o el contexto no son los mismos. */
export async function openBox(box: string, keyBase64: string, context: string): Promise<string> {
  const [version, iv, data] = box.split('.');
  if (version !== 'v1' || !iv || !data) throw new Error('Formato cifrado desconocido.');
  const key = await importKey(keyBase64);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(iv), additionalData: encoder.encode(context) }, key, fromBase64(data));
  return new TextDecoder().decode(plain);
}

/** Token aleatorio de 32 bytes en base64url (43 caracteres), para enlaces secretos. */
export function randomToken(): string {
  return toBase64(crypto.getRandomValues(new Uint8Array(32)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
