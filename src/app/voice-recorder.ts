'use client';
// Grabar con el micrófono (hasta AI_LIMITS.voice.maxSeconds): lo usan «Añadir por voz» de la
// Agenda y el micrófono de los chats. El audio sale en base64 hacia /api/ai y no se guarda.
import { useEffect, useRef, useState } from 'react';
import { AI_LIMITS } from '../lib/ai/config';

/** Formatos que se piden al grabar, por orden. Safari graba mp4 y Chrome webm: el modelo entiende los dos. */
const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];

export const canRecord = () => typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

function pickType(): string | undefined {
  return TYPES.find(type => {
    try {
      return MediaRecorder.isTypeSupported(type);
    } catch {
      return false;
    }
  });
}

function micError(error: unknown): string {
  const name = (error as { name?: string } | null)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Para usar la voz, permite el micrófono en tu navegador.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No encuentro ningún micrófono en este dispositivo.';
  return 'No se ha podido usar el micrófono. Vuelve a intentarlo.';
}

/** El audio en base64, sin «data:…;base64,». */
function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export type RecorderState = 'idle' | 'recording' | 'sending';

/**
 * Grabación: start pide el micrófono y graba; stop (o el tope de tiempo) para y pasa el audio
 * a onAudio. Mientras onAudio trabaja, el estado es 'sending'. Si se sale de la pantalla
 * grabando, se suelta el micrófono.
 */
export function useRecorder({ onAudio, onError }: { onAudio: (audio: string) => Promise<void>; onError: (text: string) => void }) {
  const [state, setState] = useState<RecorderState>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [supported, setSupported] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const timers = useRef<number[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const handler = useRef(onAudio);
  handler.current = onAudio;

  useEffect(() => setSupported(canRecord()), []);
  useEffect(
    () => () => {
      clearTimers();
      if (recorder.current) recorder.current.onstop = null;
      stream.current?.getTracks().forEach(track => track.stop());
    },
    [],
  );

  function clearTimers() {
    timers.current.forEach(timer => {
      window.clearTimeout(timer);
      window.clearInterval(timer);
    });
    timers.current = [];
  }

  async function start() {
    onError('');
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (error) {
      onError(micError(error));
      return;
    }
    stream.current = media;
    const type = pickType();
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(media, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32_000 });
    } catch {
      rec = new MediaRecorder(media);
    }
    const chunks: Blob[] = [];
    rec.ondataavailable = event => {
      if (event.data.size) chunks.push(event.data);
    };
    rec.onstop = () => {
      media.getTracks().forEach(track => track.stop());
      stream.current = null;
      void send(new Blob(chunks, { type: rec.mimeType || type || 'audio/mp4' }));
    };
    recorder.current = rec;
    // Sin trozos (start sin tiempo): un solo archivo entero al parar, también en Safari.
    rec.start();
    const began = Date.now();
    setElapsed(0);
    setState('recording');
    timers.current = [
      window.setInterval(() => setElapsed(Math.floor((Date.now() - began) / 1000)), 250),
      window.setTimeout(stop, AI_LIMITS.voice.maxSeconds * 1000),
    ];
  }

  function stop() {
    clearTimers();
    if (recorder.current?.state === 'recording') recorder.current.stop();
    recorder.current = null;
  }

  async function send(blob: Blob) {
    setState('sending');
    try {
      const audio = await toBase64(blob);
      if (audio.length > AI_LIMITS.voice.maxChars) {
        onError('La grabación es demasiado larga (máximo 1 minuto).');
        return;
      }
      await handler.current(audio);
    } finally {
      setState('idle');
    }
  }

  return { state, elapsed, supported, start, stop };
}
