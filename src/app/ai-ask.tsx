/**
 * Apartado «Profesor IA»: chat para dudas de estudio. Lista de conversaciones a un lado
 * (paginada, sin scroll) y la conversación al otro. En móvil se ve una cosa u otra.
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, MessageCircle, Plus, Trash2 } from 'lucide-react';
import type { ConversationSummary } from '../lib/ai/chat-store';
import { LIMIT_MESSAGES, type ExerciseCard } from '../lib/ai/shared';
import { ExerciseStrip, type OpenExercise } from './ai-cards';
import { ChatFooter, Composer, Messages, useAiChat, type ChatMessage } from './ai-chat';
import { DictateButton, appendDictation } from './ai-dictate';
import { PhotoError, firstImage, preparePhoto } from './ai-photo';
import { apiJson, errorText } from './api-client';
import { ConfirmButton, Pager, fitCount, useElementSize, useFitScreen, usePages } from './grades-ui';

const ROW = 58;
const GAP = 6;

function dateText(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

async function post(body: unknown): Promise<string | null> {
  try {
    const response = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (response.ok) return null;
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    return data.error ?? 'No se ha podido borrar.';
  } catch {
    return 'No se ha podido conectar. Comprueba la conexión.';
  }
}

/**
 * onOpenExercise: abre en la Biblioteca un ejercicio de las tarjetas.
 * openId: conversación que hay que abrir al entrar (la de «Seguir en el chat»).
 */
export default function AskScreen({ signedIn, onOpenExercise, openId }: { signedIn: boolean; onOpenExercise: OpenExercise; openId?: string | null }) {
  const fit = useFitScreen();
  const chat = useAiChat();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [active, setActive] = useState<string | null>(null);
  // El ejercicio de la conversación abierta, si se empezó con «Seguir en el chat».
  const [exercise, setExercise] = useState<ExerciseCard | null>(null);
  const [draft, setDraft] = useState('');
  // Foto para el próximo mensaje (ya reducida) y si se está preparando.
  const [photo, setPhoto] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirm, setConfirm] = useState<string | null>(null);
  // En móvil: lista o chat.
  const [showChat, setShowChat] = useState(false);
  const opening = useRef<string | null>(null);
  const [listRef, listSize] = useElementSize<HTMLUListElement>();
  const perPage = fit ? fitCount(listSize.height, ROW, GAP) : 8;
  const pages = usePages(conversations.length, perPage);

  useEffect(() => {
    if (!signedIn) return;
    fetch('/api/ai')
      .then(response =>
        response.ok
          ? (response.json() as Promise<{ conversations: ConversationSummary[]; remaining: number; photos?: { remaining: number } }>)
          : Promise.reject(response),
      )
      .then(data => {
        setConversations(data.conversations);
        chat.setRemaining(data.remaining);
        chat.setPhotos(data.photos?.remaining ?? null);
        if (data.remaining === 0) chat.setNotice({ text: LIMIT_MESSAGES.student, limit: true });
      })
      .catch(() => chat.setNotice({ text: 'No se han podido cargar tus conversaciones.' }))
      .finally(() => setLoading(false));
  }, [signedIn, openId]);

  useEffect(() => {
    if (signedIn && openId) open(openId);
  }, [signedIn, openId]);

  async function pickPhoto(file: File) {
    setPreparing(true);
    chat.setNotice(null);
    try {
      setPhoto(await preparePhoto(file));
    } catch (error) {
      chat.setNotice({ text: error instanceof PhotoError ? error.message : 'No se ha podido abrir la foto. Prueba con otra.' });
    } finally {
      setPreparing(false);
    }
  }

  function clearDraft() {
    setDraft('');
    setPhoto(null);
  }

  async function open(id: string) {
    opening.current = id;
    setActive(id);
    setShowChat(true);
    setExercise(null);
    clearDraft();
    chat.reset();
    try {
      const data = await apiJson<{ conversation: { messages: ChatMessage[]; exercise?: ExerciseCard } }>('/api/ai?conversation=' + encodeURIComponent(id));
      // Si mientras tanto ha abierto otra, no se pisa.
      if (opening.current === id) {
        chat.reset(data.conversation.messages as ChatMessage[]);
        setExercise(data.conversation.exercise ?? null);
      }
    } catch (error) {
      if (opening.current === id) chat.setNotice({ text: errorText(error, 'No se ha podido abrir la conversación.') });
    }
  }

  function startNew() {
    opening.current = null;
    setActive(null);
    setExercise(null);
    setShowChat(true);
    clearDraft();
    chat.reset();
  }

  async function send() {
    const message = draft.trim();
    const image = photo ?? undefined;
    clearDraft();
    let id = active;
    const body = { action: 'chat', conversationId: active ?? undefined, message, photo: image };
    const answered = await chat.send(
      message,
      body,
      event => {
        if (event.type === 'start' && event.conversationId) {
          const started = event.conversationId;
          id = started;
          setActive(started);
          const now = new Date().toISOString();
          setConversations(list => [{ id: started, title: event.title ?? message, updatedAt: now }, ...list.filter(c => c.id !== started)]);
          pages.setPage(0);
        }
        // Una foto sin texto: la conversación pasa a llamarse como su descripción.
        if (event.type === 'done' && event.title) {
          const title = event.title;
          setConversations(list => list.map(c => (c.id === id ? { ...c, title } : c)));
        }
      },
      image,
    );
    if (!answered) {
      setDraft(message);
      setPhoto(image ?? null);
    }
  }

  async function remove(id: string) {
    const error = await post({ action: 'delete', id });
    if (error) return chat.setNotice({ text: error });
    setConversations(list => list.filter(c => c.id !== id));
    setConfirm(null);
    if (active === id) startNew();
  }

  async function removeAll() {
    const error = await post({ action: 'delete_all' });
    if (error) return chat.setNotice({ text: error });
    setConversations([]);
    startNew();
    setShowChat(false);
  }

  // Sin preguntas, todavía puede mandar las fotos que le queden (cupo aparte).
  const noQuestions = chat.remaining === 0;
  const blocked = noQuestions && !chat.photos;
  const title = conversations.find(c => c.id === active)?.title;
  return (
    <div className={'ask-screen' + (showChat ? ' show-chat' : '')}>
      <aside className="panel ask-list" aria-label="Conversaciones">
        <button type="button" className="primary ask-new" onClick={startNew}>
          <Plus size={16} /> Nueva conversación
        </button>
        <ul ref={listRef} aria-busy={loading}>
          {conversations.slice(pages.start, pages.end).map(conversation => (
            <li key={conversation.id} className={conversation.id === active ? 'active' : ''}>
              {confirm === conversation.id ? (
                <span className="inline-confirm" role="group" aria-label="¿Borrar esta conversación?">
                  <span>¿Borrar?</span>
                  <button type="button" className="danger-button" onClick={() => remove(conversation.id)}>
                    Sí, borrar
                  </button>
                  <button type="button" className="small" autoFocus onClick={() => setConfirm(null)}>
                    Cancelar
                  </button>
                </span>
              ) : (
                <>
                  <button type="button" className="ask-open" aria-current={conversation.id === active} onClick={() => open(conversation.id)}>
                    <strong>{conversation.title}</strong>
                    <small>{dateText(conversation.updatedAt)}</small>
                  </button>
                  <button type="button" className="icon-button ask-delete" aria-label={'Borrar «' + conversation.title + '»'} onClick={() => setConfirm(conversation.id)}>
                    <Trash2 size={15} />
                  </button>
                </>
              )}
            </li>
          ))}
          {!loading && !conversations.length && <li className="ask-empty">Aquí verás tus conversaciones.</li>}
        </ul>
        <Pager page={pages.page} pages={pages.pages} onChange={pages.setPage} label="Páginas de conversaciones" />
        {conversations.length > 1 && (
          <div className="ask-clear">
            <ConfirmButton label="Borrar todas" question="¿Borrar todas las conversaciones?" onConfirm={removeAll} />
          </div>
        )}
      </aside>
      <section
        className={'panel ai-chat ask-chat' + (dragging ? ' dragging' : '')}
        aria-label={title ?? 'Nueva conversación'}
        onDragOver={event => {
          if (!event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={event => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={event => {
          event.preventDefault();
          setDragging(false);
          const file = firstImage(event.dataTransfer.files);
          if (file && signedIn && !chat.busy && !blocked && chat.photos !== 0) pickPhoto(file);
        }}
      >
        <button type="button" className="text-button ask-back" onClick={() => setShowChat(false)}>
          <ArrowLeft size={15} /> Conversaciones
        </button>
        {exercise && <ExerciseStrip card={exercise} onOpen={onOpenExercise} />}
        {chat.messages.length ? (
          <Messages messages={chat.messages} label={title ?? 'Conversación'} onOpen={onOpenExercise} />
        ) : (
          <div className="ai-start">
            <MessageCircle size={26} />
            <h2>{exercise ? '¿Qué quieres saber de este ejercicio?' : '¿Qué quieres repasar?'}</h2>
          </div>
        )}
        <ChatFooter notice={chat.notice} remaining={chat.remaining} />
        <Composer
          value={draft}
          onChange={setDraft}
          onSend={send}
          disabled={!signedIn || chat.busy || blocked}
          placeholder="Escribe tu duda"
          photo={{ photo, loading: preparing, onPick: pickPhoto, onRemove: () => setPhoto(null), left: chat.photos }}
          mic={
            <DictateButton
              disabled={!signedIn || chat.busy || noQuestions}
              onText={text => setDraft(current => appendDictation(current, text))}
              onError={text => chat.setNotice(text ? { text } : null)}
              onRemaining={chat.setRemaining}
            />
          }
        />
      </section>
    </div>
  );
}
