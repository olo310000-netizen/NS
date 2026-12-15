/** Piezas comunes de los dos chats de IA (Explícame y Profesor IA). */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUp, Image as ImageIcon, ImagePlus, X } from 'lucide-react';
import { splitPhoto } from '../lib/ai/photo';
import { LIMIT_MESSAGES, MESSAGE_CHARS, TOOL_STATUS, type ChatTurn, type StreamEvent } from '../lib/ai/shared';
import { ExerciseCards, type OpenExercise } from './ai-cards';
import { Markdown } from './ai-markdown';
import { firstImage } from './ai-photo';

/**
 * image: la foto que acaba de mandar el alumno (solo en esta sesión: no se guarda).
 * status: lo que está consultando la IA mientras no llega el texto.
 */
export type ChatMessage = ChatTurn & { streaming?: boolean; image?: string; status?: string };
export type Notice = { text: string; limit?: boolean };

class AiError extends Error {
  limit: boolean;
  constructor(message: string, limit = false) {
    super(message);
    this.limit = limit;
  }
}

const OFFLINE = 'No se ha podido conectar. Comprueba la conexión y vuelve a intentarlo.';

/** Pide a /api/ai y va pasando cada evento del streaming (una línea JSON por evento). */
async function streamAi(body: unknown, onEvent: (event: StreamEvent) => void, signal: AbortSignal) {
  let response: Response;
  try {
    response = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  } catch (error) {
    if (signal.aborted) return;
    throw new AiError(OFFLINE);
  }
  if (!response.ok || !response.body) {
    const data = (await response.json().catch(() => ({}))) as { error?: string; limit?: boolean };
    throw new AiError(data.error ?? OFFLINE, !!data.limit);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      rest += decoder.decode(value, { stream: !done });
      const lines = rest.split('\n');
      rest = lines.pop() ?? '';
      for (const line of lines) if (line.trim()) onEvent(JSON.parse(line));
      if (done) break;
    }
  } catch (error) {
    if (signal.aborted) return;
    throw error instanceof AiError ? error : new AiError(OFFLINE);
  }
}

/** Historial para mandar con la pregunta: los últimos mensajes, sin pasar de unos 24 KB. */
export function historyOf(messages: ChatMessage[]): ChatTurn[] {
  let turns = messages.filter(m => m.content.trim()).map(({ role, content }) => ({ role, content: content.slice(0, 8000) }));
  turns = turns.slice(-12);
  while (turns.length && JSON.stringify(turns).length > 24_000) turns = turns.slice(2);
  return turns;
}

/** Estado de un chat: mensajes, si está respondiendo, avisos y preguntas (y fotos) que quedan hoy. */
export function useAiChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [photos, setPhotos] = useState<number | null>(null);
  const controller = useRef<AbortController | null>(null);

  // Al cerrar el panel se deja de escuchar (el servidor termina y guarda la respuesta igual).
  useEffect(() => () => controller.current?.abort(), []);

  /**
   * Manda una pregunta (con su foto, si la hay). onEvent recibe el inicio y el final.
   * Devuelve false si no ha llegado nada (para devolver el texto y la foto a la caja).
   */
  async function send(question: string, body: unknown, onEvent?: (event: StreamEvent) => void, image?: string): Promise<boolean> {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setNotice(null);
    setBusy(true);
    setMessages(list => [...list, { role: 'user', content: question, image }, { role: 'assistant', content: '', streaming: true }]);
    let answered = false;
    try {
      await streamAi(
        body,
        event => {
          const last = (change: (m: ChatMessage) => ChatMessage) => setMessages(list => list.map((m, i) => (i === list.length - 1 ? change(m) : m)));
          if (event.type === 'start') {
            setRemaining(event.remaining);
            if (event.photos !== undefined) setPhotos(event.photos);
            onEvent?.(event);
          } else if (event.type === 'done') onEvent?.(event);
          else if (event.type === 'text') {
            answered = true;
            last(m => ({ ...m, content: m.content + event.text }));
          } else if (event.type === 'tool') {
            if (event.remaining !== undefined) setRemaining(event.remaining);
            last(m => ({ ...m, status: TOOL_STATUS[event.name] }));
          } else if (event.type === 'cards') last(m => ({ ...m, cards: event.cards }));
          else if (event.type === 'error') throw new AiError(event.message);
        },
        current.signal,
      );
    } catch (error) {
      if (error instanceof AiError && error.limit) setRemaining(0);
      if (error instanceof AiError && error.message === LIMIT_MESSAGES.photo) setPhotos(0);
      setNotice({ text: error instanceof AiError ? error.message : OFFLINE, limit: error instanceof AiError && error.limit });
    } finally {
      if (controller.current === current) {
        setBusy(false);
        // Si no ha llegado nada, se quita la pregunta: el alumno la tiene otra vez en la caja.
        setMessages(list => (answered ? list.map(m => (m.streaming ? { ...m, streaming: false, status: undefined } : m)) : list.slice(0, -2)));
      }
    }
    return answered;
  }

  function reset(list: ChatMessage[] = []) {
    controller.current?.abort();
    controller.current = null;
    setBusy(false);
    setNotice(null);
    setMessages(list);
  }

  return { messages, busy, notice, setNotice, remaining, setRemaining, photos, setPhotos, send, reset };
}

/** onOpen: abrir en la Biblioteca un ejercicio de las tarjetas (Profesor IA). */
export function Messages({ messages, label, onOpen }: { messages: ChatMessage[]; label: string; onOpen?: OpenExercise }) {
  const box = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const count = messages.length;
  // Al mandar una pregunta se baja al final; mientras llega la respuesta, solo si el alumno no ha subido.
  useLayoutEffect(() => {
    follow.current = true;
  }, [count]);
  useLayoutEffect(() => {
    const node = box.current;
    if (node && follow.current) node.scrollTop = node.scrollHeight;
  }, [messages]);
  return (
    <div
      className="ai-messages"
      ref={box}
      role="log"
      aria-label={label}
      onScroll={event => {
        const node = event.currentTarget;
        follow.current = node.scrollHeight - node.scrollTop - node.clientHeight < 48;
      }}
    >
      {messages.map((message, i) => (
        <div key={i} className={'ai-message ' + message.role}>
          {message.role === 'assistant' ? <Markdown text={message.content} /> : <Question message={message} />}
          {message.streaming && !message.content && (
            <span className="ai-typing" aria-label={message.status ?? 'Escribiendo'}>
              <i />
              <i />
              <i />
              {message.status && <em>{message.status}</em>}
            </span>
          )}
          {!!message.cards?.length && onOpen && <ExerciseCards cards={message.cards} onOpen={onOpen} />}
        </div>
      ))}
    </div>
  );
}

/** Mensaje del alumno: su foto (la de ahora o, si es del historial, la descripción que quedó) y su texto. */
function Question({ message }: { message: ChatMessage }) {
  const { photo, text } = splitPhoto(message.content);
  return (
    <>
      {message.image ? (
        <img className="ai-photo" src={message.image} alt="Tu foto" />
      ) : (
        photo !== null && (
          <span className="ai-photo-note">
            <ImageIcon size={14} aria-hidden="true" />
            {photo || 'Foto'}
          </span>
        )
      )}
      {text && <p>{text}</p>}
    </>
  );
}

/** Foto que se va a mandar con el mensaje (Profesor IA). */
export type PhotoSlot = {
  photo: string | null;
  /** Se ha elegido, pegado o arrastrado una imagen. */
  onPick: (file: File) => void;
  onRemove: () => void;
  /** Se está preparando (reduciendo). */
  loading?: boolean;
  /** Fotos que le quedan hoy (cupo aparte: no gastan preguntas). */
  left?: number | null;
};

const photoLabel = (left?: number | null) =>
  left === null || left === undefined ? 'Añadir foto' : left === 1 ? 'Añadir foto (te queda 1 hoy)' : `Añadir foto (te quedan ${left} hoy)`;

export function Composer({
  value,
  onChange,
  onSend,
  disabled,
  placeholder,
  photo,
  mic,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled?: boolean;
  placeholder: string;
  /** Si se da, se pueden mandar fotos: botón, pegar en la caja (y arrastrar, en el panel). */
  photo?: PhotoSlot;
  /** Botón del micrófono (dictar), al lado de enviar. */
  mic?: ReactNode;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const node = input.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = Math.min(node.scrollHeight, 140) + 'px';
  }, [value]);
  const ready = !disabled && !photo?.loading && (!!value.trim() || !!photo?.photo);
  return (
    <form
      className={'ai-composer' + (photo ? ' photos' : '') + (photo?.photo || photo?.loading ? ' with-photo' : '')}
      onSubmit={event => {
        event.preventDefault();
        if (ready) onSend();
      }}
    >
      {photo && (photo.photo || photo.loading) && (
        <div className="ai-attached">
          {photo.photo ? <img src={photo.photo} alt="Foto que vas a mandar" /> : <span className="ai-attached-loading" aria-label="Preparando la foto" />}
          <button type="button" aria-label="Quitar la foto" disabled={disabled} onClick={photo.onRemove}>
            <X size={13} />
          </button>
        </div>
      )}
      {photo && (
        <>
          <button
            type="button"
            className="ai-attach"
            aria-label={photoLabel(photo.left)}
            title={photoLabel(photo.left)}
            disabled={disabled || photo.left === 0}
            onClick={() => picker.current?.click()}
          >
            <ImagePlus size={18} />
          </button>
          {/* accept="image/*": en iPad y móvil deja elegir entre la cámara y la galería. */}
          <input
            ref={picker}
            type="file"
            accept="image/*"
            hidden
            onChange={event => {
              const file = firstImage(event.target.files);
              event.target.value = '';
              if (file) photo.onPick(file);
            }}
          />
        </>
      )}
      <textarea
        ref={input}
        rows={1}
        value={value}
        maxLength={MESSAGE_CHARS}
        placeholder={placeholder}
        aria-label={placeholder}
        disabled={disabled}
        onChange={event => onChange(event.target.value)}
        onPaste={event => {
          const file = photo && firstImage(event.clipboardData.files);
          if (!file || !photo) return;
          event.preventDefault();
          photo.onPick(file);
        }}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (ready) onSend();
          }
        }}
      />
      {mic}
      <button type="submit" className="ai-send" aria-label="Enviar" disabled={!ready}>
        <ArrowUp size={17} />
      </button>
    </form>
  );
}

/** Aviso (error o límite) y, cuando quedan pocas, las preguntas que quedan hoy. */
export function ChatFooter({ notice, remaining }: { notice: Notice | null; remaining: number | null }) {
  return (
    <>
      {notice && (
        <p className={'ai-notice' + (notice.limit ? ' limit' : '')} role="status">
          {notice.text}
        </p>
      )}
      {!notice && remaining !== null && remaining <= 5 && (
        <p className="ai-remaining">{remaining === 0 ? 'No te quedan preguntas hoy.' : remaining === 1 ? 'Te queda 1 pregunta hoy.' : `Te quedan ${remaining} preguntas hoy.`}</p>
      )}
    </>
  );
}
