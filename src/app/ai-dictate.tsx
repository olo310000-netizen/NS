'use client';
// Micrófono de los chats (Profesor IA): el alumno habla (hasta 1 minuto), el servidor lo pasa a
// texto (/api/ai, action dictate) y el texto se queda en la caja para revisarlo antes de enviar.
// Nunca se envía solo. El audio no se guarda. Cuenta como una pregunta.
import { Loader2, Mic, Square } from 'lucide-react';
import { ApiError, errorText, postJson } from './api-client';
import { clock, useRecorder } from './voice-recorder';

const LABEL = 'Dictar (cuenta como 1 pregunta)';

export function DictateButton({
  disabled,
  onText,
  onError,
  onRemaining,
}: {
  disabled?: boolean;
  /** El texto entendido, para añadirlo a la caja. */
  onText: (text: string) => void;
  onError: (text: string) => void;
  onRemaining?: (remaining: number) => void;
}) {
  const { state, elapsed, supported, start, stop } = useRecorder({
    onError,
    onAudio: async audio => {
      try {
        const result = await postJson<{ text: string; remaining: number }>('/api/ai', { action: 'dictate', audio });
        onRemaining?.(result.remaining);
        onText(result.text);
      } catch (error) {
        onError(error instanceof ApiError ? error.message : errorText(error, 'No se ha podido enviar la grabación. Vuelve a intentarlo.'));
      }
    },
  });
  if (!supported) return null;
  if (state === 'recording')
    return (
      <button type="button" className="ai-mic recording" onClick={stop} aria-label="Parar y pasar a texto">
        <span className="voice-dot" aria-hidden="true" />
        <span aria-live="polite">{clock(elapsed)}</span>
        <Square size={12} aria-hidden="true" />
      </button>
    );
  return (
    <button
      type="button"
      className="ai-mic"
      disabled={disabled || state === 'sending'}
      onClick={() => void start()}
      aria-label={state === 'sending' ? 'Pasando a texto lo que has dicho' : LABEL}
      title={LABEL}
    >
      {state === 'sending' ? <Loader2 size={17} className="spin" /> : <Mic size={18} />}
    </button>
  );
}

/** Añade lo dictado a lo que ya hay en la caja. */
export const appendDictation = (current: string, text: string) => (current.trim() ? current.trimEnd() + ' ' + text : text);
