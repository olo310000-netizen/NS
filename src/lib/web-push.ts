/**
 * Notificaciones Web Push solo con Web Crypto (funciona en el Worker y en node, sin
 * dependencias):
 * - Cifrado del mensaje para el navegador (RFC 8291, "aes128gcm" del RFC 8188).
 * - Cabecera VAPID (RFC 8292): JWT ES256 firmado con la clave privada del servidor.
 * Las claves VAPID van en base64url: la pública sin comprimir (65 bytes) y la privada en
 * bruto (32 bytes), como las da `npx web-push generate-vapid-keys` o scripts/vapid-keys.ts.
 */

export type PushSubscriptionData = { endpoint: string; p256dh: string; auth: string };
export type VapidKeys = { publicKey: string; privateKey: string };
export type VapidConfig = VapidKeys & { subject: string };
export type PushMessage = { title: string; body?: string; tag?: string; url?: string };
export type PushResult = { ok: boolean; gone: boolean; status: number };
export type PushFetcher = (url: string, init?: RequestInit) => Promise<Response>;

/** Servicios de notificaciones de los navegadores (Chrome/Android, Firefox, Safari, Edge). */
const PUSH_HOSTS = ['fcm.googleapis.com', 'android.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com'];
const RECORD_SIZE = 4096;
const encoder = new TextEncoder();

export function b64urlEncode(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecode(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(parts.reduce((sum, part) => sum + part.length, 0)));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** true si la dirección es https y de un servicio de notificaciones conocido. */
export function checkPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return false;
  return PUSH_HOSTS.some(host => url.hostname === host || url.hostname.endsWith('.' + host));
}

/** Clave privada P-256 (JWK) a partir de la pública sin comprimir y la privada en bruto. */
function privateJwk(keys: VapidKeys): JsonWebKey {
  const pub = b64urlDecode(keys.publicKey);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('La clave pública VAPID no es válida.');
  if (b64urlDecode(keys.privateKey).length !== 32) throw new Error('La clave privada VAPID no es válida.');
  return { kty: 'EC', crv: 'P-256', d: keys.privateKey, x: b64urlEncode(pub.slice(1, 33)), y: b64urlEncode(pub.slice(33, 65)), ext: true };
}

async function hkdf(salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bytes: number) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}

/**
 * Cifra el mensaje para una suscripción (un solo registro). `salt` y `serverKeys` solo
 * se fijan en los tests: por defecto cada mensaje lleva su sal y su clave efímera.
 */
export async function encryptPayload(
  plaintext: Uint8Array,
  subscription: { p256dh: string; auth: string },
  fixed: { salt?: Uint8Array<ArrayBuffer>; serverKeys?: VapidKeys } = {},
): Promise<Uint8Array<ArrayBuffer>> {
  const uaPublic = b64urlDecode(subscription.p256dh);
  const auth = b64urlDecode(subscription.auth);
  if (uaPublic.length !== 65 || auth.length < 16) throw new Error('Suscripción no válida.');
  if (plaintext.length > RECORD_SIZE - 17 - 86) throw new Error('Mensaje demasiado largo.');
  const ecdh = { name: 'ECDH', namedCurve: 'P-256' } as const;
  let serverPrivate: CryptoKey;
  let serverPublic: Uint8Array<ArrayBuffer>;
  if (fixed.serverKeys) {
    serverPrivate = await crypto.subtle.importKey('jwk', privateJwk(fixed.serverKeys), ecdh, false, ['deriveBits']);
    serverPublic = b64urlDecode(fixed.serverKeys.publicKey);
  } else {
    const pair = (await crypto.subtle.generateKey(ecdh, true, ['deriveBits'])) as CryptoKeyPair;
    serverPrivate = pair.privateKey;
    serverPublic = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  }
  const browserKey = await crypto.subtle.importKey('raw', uaPublic, ecdh, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: browserKey }, serverPrivate, 256));
  const salt = fixed.salt ?? crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const ikm = await hkdf(auth, shared, concat(encoder.encode('WebPush: info\0'), uaPublic, serverPublic), 32);
  const cek = await hkdf(salt, ikm, encoder.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, encoder.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // Un registro: el texto y el delimitador 0x02 de último registro.
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(plaintext, new Uint8Array([2]))));
  const header = new Uint8Array(new ArrayBuffer(21));
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = serverPublic.length;
  return concat(header, serverPublic, cipher);
}

/** Cabecera Authorization VAPID para el servicio de esa suscripción (válida 12 horas). */
export async function vapidAuthorization(endpoint: string, vapid: VapidConfig, now: Date): Promise<string> {
  const json = (value: object) => b64urlEncode(encoder.encode(JSON.stringify(value)));
  const head = json({ typ: 'JWT', alg: 'ES256' });
  const claims = json({ aud: new URL(endpoint).origin, exp: Math.floor(now.getTime() / 1000) + 12 * 3600, sub: vapid.subject });
  const key = await crypto.subtle.importKey('jwk', privateJwk(vapid), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(`${head}.${claims}`)));
  return `vapid t=${head}.${claims}.${b64urlEncode(signature)}, k=${vapid.publicKey}`;
}

/**
 * Manda una notificación (la cabecera VAPID se puede pasar ya hecha: vale para todas las
 * suscripciones del mismo servicio durante 12 horas). gone: el servicio dice que la suscripción ya no existe (404 o
 * 410) y hay que borrarla. status 0: no se ha podido conectar.
 */
export async function sendPush(
  subscription: PushSubscriptionData,
  message: PushMessage,
  vapid: VapidConfig,
  now: Date,
  options: { ttl?: number; fetcher?: PushFetcher; authorization?: string } = {},
): Promise<PushResult> {
  const body = await encryptPayload(encoder.encode(JSON.stringify(message)), subscription);
  const fetcher = options.fetcher ?? ((url, init) => fetch(url, init));
  try {
    const response = await fetcher(subscription.endpoint, {
      method: 'POST',
      headers: {
        Authorization: options.authorization ?? (await vapidAuthorization(subscription.endpoint, vapid, now)),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(options.ttl ?? 12 * 3600),
        Urgency: 'normal',
      },
      body: body.buffer,
      redirect: 'manual',
    });
    await response.body?.cancel();
    return { ok: response.status >= 200 && response.status < 300, gone: response.status === 404 || response.status === 410, status: response.status };
  } catch {
    return { ok: false, gone: false, status: 0 };
  }
}

/** Claves VAPID nuevas (para scripts/vapid-keys.ts y los tests). */
export async function generateVapidKeys(): Promise<VapidKeys> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const publicKey = b64urlEncode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  const privateKey = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d!;
  return { publicKey, privateKey };
}
