/** Piezas comunes de los dos chats de IA (Explícame y Pregunta). */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { MESSAGE_CHARS, type ChatTurn, type StreamEvent } from '../lib/ai/shared';
import { Markdown } from './ai-markdown';

export type ChatMessage = ChatTurn & { streaming?: boolean };
export type Notice = { text: string; limit?: boolean };
type Start = Extract<StreamEvent, { type: 'start' }>;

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

/** Estado de un chat: mensajes, si está respondiendo, avisos y preguntas que quedan hoy. */
export function useAiChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const controller = useRef<AbortController | null>(null);

  // Al cerrar el panel se deja de escuchar (el servidor termina y guarda la respuesta igual).
  useEffect(() => () => controller.current?.abort(), []);

  /** Manda una pregunta. Devuelve false si no ha llegado nada (para devolver el texto a la caja). */
  async function send(question: string, body: unknown, onStart?: (event: Start) => void): Promise<boolean> {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setNotice(null);
    setBusy(true);
    setMessages(list => [...list, { role: 'user', content: question }, { role: 'assistant', content: '', streaming: true }]);
    let answered = false;
    try {
      await streamAi(
        body,
        event => {
          if (event.type === 'start') {
            setRemaining(event.remaining);
            onStart?.(event);
          } else if (event.type === 'text') {
            answered = true;
            setMessages(list => list.map((m, i) => (i === list.length - 1 ? { ...m, content: m.content + event.text } : m)));
          } else if (event.type === 'error') throw new AiError(event.message);
        },
        current.signal,
      );
    } catch (error) {
      if (error instanceof AiError && error.limit) setRemaining(0);
      setNotice({ text: error instanceof AiError ? error.message : OFFLINE, limit: error instanceof AiError && error.limit });
    } finally {
      if (controller.current === current) {
        setBusy(false);
        // Si no ha llegado nada, se quita la pregunta: el alumno la tiene otra vez en la caja.
        setMessages(list => (answered ? list.map(m => (m.streaming ? { ...m, streaming: false } : m)) : list.slice(0, -2)));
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

  return { messages, busy, notice, setNotice, remaining, setRemaining, send, reset };
}

export function Messages({ messages, label }: { messages: ChatMessage[]; label: string }) {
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
          {message.role === 'assistant' ? <Markdown text={message.content} /> : <p>{message.content}</p>}
          {message.streaming && !message.content && (
            <span className="ai-typing" aria-label="Escribiendo">
              <i />
              <i />
              <i />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

export function Composer({
  value,
  onChange,
  onSend,
  disabled,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled?: boolean;
  placeholder: string;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const node = input.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = Math.min(node.scrollHeight, 140) + 'px';
  }, [value]);
  const ready = !disabled && !!value.trim();
  return (
    <form
      className="ai-composer"
      onSubmit={event => {
        event.preventDefault();
        if (ready) onSend();
      }}
    >
      <textarea
        ref={input}
        rows={1}
        value={value}
        maxLength={MESSAGE_CHARS}
        placeholder={placeholder}
        aria-label={placeholder}
        disabled={disabled}
        onChange={event => onChange(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (ready) onSend();
          }
        }}
      />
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
