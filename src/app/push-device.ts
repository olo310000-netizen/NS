'use client';
// Notificaciones en este dispositivo: si se pueden activar y suscribirse (Ajustes → Notificaciones
// y la última pantalla de la guía de bienvenida). Ver src/lib/notifications.ts y web/sw.js.
import { b64urlDecode } from '../lib/web-push';
import { postJson } from './api-client';

export type Support = 'checking' | 'ok' | 'ios' | 'unsupported' | 'denied';

export function detectSupport(): Support {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
  const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  if (ios && !installed) return 'ios';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return Notification.permission === 'denied' ? 'denied' : 'ok';
}

/** El service worker (lo registra src/client.tsx); si tarda demasiado, error. */
export async function worker(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/sw.js');
  return Promise.race([navigator.serviceWorker.ready, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('service worker')), 8000))]);
}

export function sameKey(subscription: PushSubscription, publicKey: string): boolean {
  const current = subscription.options.applicationServerKey;
  if (!current) return false;
  const a = new Uint8Array(current);
  const b = b64urlDecode(publicKey);
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

/** true si la app ya está instalada (en la pantalla de inicio o como app de escritorio). */
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/**
 * Pide permiso y suscribe este dispositivo. Devuelve 'ok', 'denied' (el alumno ha dicho que no)
 * o 'dismissed' (ha cerrado la pregunta). Lanza un error si falla el navegador o el servidor.
 */
export async function subscribeDevice(publicKey: string): Promise<'ok' | 'denied' | 'dismissed'> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'dismissed';
  const registration = await worker();
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !sameKey(subscription, publicKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlDecode(publicKey) });
  await postJson('/api/workspace', { action: 'push_subscribe', subscription: subscription.toJSON() });
  return 'ok';
}
