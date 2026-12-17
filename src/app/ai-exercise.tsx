/**
 * «Explícame este ejercicio»: el ejercicio a un lado y el chat con la IA al otro, a
 * pantalla completa y sin scroll de página. El historial vive solo mientras está abierto.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Lightbulb, MessageCircle, Sparkles, X } from 'lucide-react';
import type { LibraryExercise } from './pau-library';
import { ExamStatement } from './exam-statement';
import { subjects } from '../lib/subjects';
import { LIMIT_MESSAGES, MODE_LABEL, MODE_TEXT, type ExerciseMode } from '../lib/ai/shared';
import { ChatFooter, Composer, Messages, historyOf, useAiChat } from './ai-chat';
import { errorText, postJson } from './api-client';

function Statement({ exercise, subject }: { exercise: LibraryExercise; subject: string }) {
  const { statement } = exercise;
  if (exercise.transcript) return <ExamStatement text={exercise.transcript} subject={subject} images={exercise.images} alt={'Original · ' + exercise.number} />;
  if (exercise.pdf) return <iframe title={exercise.number} className="sheet-view" src={exercise.pdf} />;
  return (
    <>
      {exercise.context && <p>{exercise.context}</p>}
      {statement && statement.origin !== 'automatica' && <p className="ai-statement-text">{statement.text}</p>}
      {exercise.images.map(src => (
        <img key={src} src={src} alt={'Enunciado original · ' + exercise.number} />
      ))}
      {!exercise.images.length && statement?.origin === 'automatica' && <pre>{statement.text}</pre>}
    </>
  );
}

/** onContinue: «Seguir en el chat» ha creado esta conversación del Profesor IA. */
export function ExerciseHelp({
  subject,
  exercise,
  onClose,
  onContinue,
}: {
  subject: string;
  exercise: LibraryExercise;
  onClose: () => void;
  onContinue: (conversationId: string) => void;
}) {
  const chat = useAiChat();
  const [draft, setDraft] = useState('');
  const [moving, setMoving] = useState(false);

  /** Pasa el ejercicio (y lo hablado aquí) a una conversación del Profesor IA, que sí se guarda. */
  async function continueInChat() {
    setMoving(true);
    try {
      const data = await postJson<{ conversationId?: string }>('/api/ai', { action: 'exercise_chat', subject, exerciseId: exercise.id, history: historyOf(chat.messages) });
      if (!data.conversationId) throw new Error();
      onContinue(data.conversationId);
    } catch (error) {
      chat.setNotice({ text: errorText(error, 'No se ha podido abrir el chat. Inténtalo otra vez.') });
      setMoving(false);
    }
  }

  // Para avisar antes de preguntar si ya no quedan preguntas hoy.
  useEffect(() => {
    fetch('/api/ai')
      .then(response => (response.ok ? (response.json() as Promise<{ remaining?: number }>) : null))
      .then(data => {
        if (typeof data?.remaining !== 'number') return;
        chat.setRemaining(data.remaining);
        if (data.remaining === 0) chat.setNotice({ text: LIMIT_MESSAGES.student, limit: true });
      })
      .catch(() => {});
  }, []);

  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
    };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  async function ask(mode: ExerciseMode, question = '') {
    const text = mode === 'ask' ? question.trim() : MODE_TEXT[mode];
    const body = { action: 'exercise', subject, exerciseId: exercise.id, mode, question: mode === 'ask' ? text : undefined, history: historyOf(chat.messages) };
    if (mode === 'ask') setDraft('');
    const answered = await chat.send(text, body);
    if (!answered && mode === 'ask') setDraft(text);
  }

  const used = chat.messages.length > 0;
  const blocked = chat.remaining === 0;
  return createPortal(
    <div className="ai-study" role="dialog" aria-modal="true" aria-label={'Explícame · ' + exercise.number}>
      <header className="ai-study-top">
        <div>
          <span className="pill">{subjects[subject]?.toUpperCase()}</span>
          <h2>{exercise.number}</h2>
          <p>
            {exercise.year} · {exercise.session}
          </p>
        </div>
        <div className="ai-study-actions">
          <button type="button" className="ai-secondary" disabled={chat.busy || moving} onClick={continueInChat}>
            <MessageCircle size={15} />
            Seguir en el chat
          </button>
          <button type="button" className="icon-button ai-close" aria-label="Cerrar" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
      </header>
      <div className="ai-study-body">
        <section className="panel ai-study-exercise" aria-label="Enunciado">
          <Statement exercise={exercise} subject={subject} />
          <a className="text-button" href={exercise.original} target="_blank" rel="noreferrer">
            Original {exercise.page ? '· pág. ' + exercise.page : 'del examen'} ↗
          </a>
        </section>
        <section className="panel ai-chat" aria-label="Chat con la IA">
          {used ? (
            <Messages messages={chat.messages} label="Conversación sobre el ejercicio" />
          ) : (
            <div className="ai-start">
              <Sparkles size={26} />
              <div className="ai-modes">
                <button type="button" className="primary" disabled={chat.busy || blocked} onClick={() => ask('explain')}>
                  {MODE_LABEL.explain}
                </button>
                <button type="button" className="ai-secondary" disabled={chat.busy || blocked} onClick={() => ask('hint')}>
                  <Lightbulb size={15} />
                  {MODE_LABEL.hint}
                </button>
              </div>
            </div>
          )}
          <ChatFooter notice={chat.notice} remaining={chat.remaining} />
          <Composer
            value={draft}
            onChange={setDraft}
            onSend={() => ask('ask', draft)}
            disabled={chat.busy || blocked}
            placeholder={used ? 'Pregunta lo que no entiendas' : 'O escribe tu duda'}
          />
        </section>
      </div>
    </div>,
    document.body,
  );
}
