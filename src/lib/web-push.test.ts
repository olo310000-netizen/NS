import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  b64urlDecode,
  b64urlEncode,
  checkPushEndpoint,
  encryptPayload,
  generateVapidKeys,
  sendPush,
  vapidAuthorization,
  type PushSubscriptionData,
} from './web-push.ts';

// Ejemplo del RFC 8291 (apéndice A): claves, sal y mensaje cifrado fijos.
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  message:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

/** Lo que hace el navegador al recibir: descifra con su clave privada (RFC 8291). */
async function decrypt(body: Uint8Array<ArrayBuffer>, uaPrivate: string, uaPublic: string, auth: string): Promise<string> {
  const salt = body.slice(0, 16);
  const idLength = body[20];
  const asPublic = body.slice(21, 21 + idLength);
  const ua = b64urlDecode(uaPublic);
  const jwk = { kty: 'EC', crv: 'P-256', d: uaPrivate, x: b64urlEncode(ua.slice(1, 33)), y: b64urlEncode(ua.slice(33, 65)) };
  const priv = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const pub = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256));
  const hkdf = async (salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bytes: number) =>
    new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'HKDF', hash: 'SHA-256', salt, info },
        await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']),
        bytes * 8,
      ),
    );
  const text = new TextEncoder();
  const keyInfo = new Uint8Array([...text.encode('WebPush: info\0'), ...ua, ...asPublic]);
  const ikm = await hkdf(b64urlDecode(auth), shared, keyInfo, 32);
  const cek = await hkdf(salt, ikm, text.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, text.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, body.slice(21 + idLength)));
  let end = plain.length - 1;
  while (plain[end] === 0) end--;
  assert.equal(plain[end], 2, 'el último registro acaba en 0x02');
  return new TextDecoder().decode(plain.slice(0, end));
}

async function browserKeys() {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const publicKey = b64urlEncode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  const privateKey = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d!;
  const auth = b64urlEncode(crypto.getRandomValues(new Uint8Array(16)));
  return { publicKey, privateKey, auth };
}

test('cifra igual que el ejemplo del RFC 8291', async () => {
  const body = await encryptPayload(
    new TextEncoder().encode(RFC.plaintext),
    { p256dh: RFC.uaPublic, auth: RFC.auth },
    { salt: b64urlDecode(RFC.salt), serverKeys: { publicKey: RFC.asPublic, privateKey: RFC.asPrivate } },
  );
  assert.equal(b64urlEncode(body), RFC.message);
});

test('el navegador descifra un mensaje con claves y sal al azar', async () => {
  const ua = await browserKeys();
  const text = JSON.stringify({ title: 'Mañana tienes examen', body: 'Física · 9:00 ✓' });
  const body = await encryptPayload(new TextEncoder().encode(text), { p256dh: ua.publicKey, auth: ua.auth });
  assert.equal(await decrypt(body, ua.privateKey, ua.publicKey, ua.auth), text);
  const again = await encryptPayload(new TextEncoder().encode(text), { p256dh: ua.publicKey, auth: ua.auth });
  assert.notEqual(b64urlEncode(again), b64urlEncode(body), 'cada mensaje lleva su propia sal y clave');
});

test('cabecera VAPID: JWT ES256 firmado, para el origen del servicio y válido 12 horas', async () => {
  const keys = await generateVapidKeys();
  assert.equal(b64urlDecode(keys.publicKey).length, 65);
  assert.equal(b64urlDecode(keys.privateKey).length, 32);
  const now = new Date('2026-12-14T18:00:00Z');
  const header = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc:123', { ...keys, subject: 'mailto:norte@example.com' }, now);
  const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(header);
  assert.ok(match, header);
  const [, head, claims, signature, k] = match;
  assert.equal(k, keys.publicKey);
  assert.deepEqual(JSON.parse(new TextDecoder().decode(b64urlDecode(head))), { typ: 'JWT', alg: 'ES256' });
  assert.deepEqual(JSON.parse(new TextDecoder().decode(b64urlDecode(claims))), {
    aud: 'https://fcm.googleapis.com',
    exp: Math.floor(now.getTime() / 1000) + 12 * 3600,
    sub: 'mailto:norte@example.com',
  });
  const pub = await crypto.subtle.importKey('raw', b64urlDecode(keys.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, b64urlDecode(signature), new TextEncoder().encode(`${head}.${claims}`));
  assert.ok(ok, 'la firma se verifica con la clave pública');
});

test('solo se aceptan servicios de notificaciones conocidos y por https', () => {
  for (const url of [
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/QH2bQ',
    'https://wns2-db5p.notify.windows.com/w/?token=abc',
  ]) {
    assert.equal(checkPushEndpoint(url), true, url);
  }
  for (const url of [
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://evil.example.com/fcm/send/abc',
    'https://fcm.googleapis.com.evil.com/x',
    'https://user:pw@fcm.googleapis.com/x',
    'https://fcm.googleapis.com:8443/x',
    'no es una url',
  ]) {
    assert.equal(checkPushEndpoint(url), false, url);
  }
});

test('sendPush manda el mensaje cifrado con sus cabeceras y distingue las suscripciones caducadas', async () => {
  const ua = await browserKeys();
  const vapid = { ...(await generateVapidKeys()), subject: 'mailto:norte@example.com' };
  const subscription: PushSubscriptionData = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: ua.publicKey, auth: ua.auth };
  let seen: { url: string; init: RequestInit } | null = null;
  const result = await sendPush(subscription, { title: 'Hola', body: 'Prueba' }, vapid, new Date(), {
    ttl: 600,
    fetcher: async (url, init) => {
      seen = { url, init: init! };
      return new Response(null, { status: 201 });
    },
  });
  assert.deepEqual(result, { ok: true, gone: false, status: 201 });
  assert.ok(seen);
  const { url, init } = seen as { url: string; init: RequestInit };
  assert.equal(url, subscription.endpoint);
  assert.equal(init.method, 'POST');
  const headers = new Headers(init.headers);
  assert.equal(headers.get('content-encoding'), 'aes128gcm');
  assert.equal(headers.get('ttl'), '600');
  assert.match(headers.get('authorization')!, /^vapid t=/);
  const text = await decrypt(new Uint8Array(init.body as ArrayBuffer), ua.privateKey, ua.publicKey, ua.auth);
  assert.deepEqual(JSON.parse(text), { title: 'Hola', body: 'Prueba' });

  for (const [status, gone] of [
    [404, true],
    [410, true],
    [500, false],
    [429, false],
  ] as const) {
    const r = await sendPush(subscription, { title: 'x' }, vapid, new Date(), { fetcher: async () => new Response(null, { status }) });
    assert.deepEqual(r, { ok: false, gone, status });
  }
  const offline = await sendPush(subscription, { title: 'x' }, vapid, new Date(), {
    fetcher: async () => {
      throw new Error('sin red');
    },
  });
  assert.deepEqual(offline, { ok: false, gone: false, status: 0 });
});
