/** Conversaciones del apartado Profesor IA en D1 (tablas ai_conversations y ai_messages). */
import { AI_LIMITS } from './config.ts';
import { subjects } from '../subjects.ts';
import type { ChatTurn, ExerciseCard } from './shared.ts';

/** Error con un mensaje para el alumno. */
export class ChatError extends Error {}

type Limits = Pick<typeof AI_LIMITS, 'conversationsPerStudent' | 'messagesPerConversation'>;

export type ConversationSummary = { id: string; title: string; updatedAt: string };

export async function listConversations(db: D1Database, userId: string): Promise<ConversationSummary[]> {
  const rows = await db
    .prepare('SELECT id, title, updated_at AS updatedAt FROM ai_conversations WHERE user_id = ? ORDER BY updated_at DESC, created_at DESC')
    .bind(userId)
    .all<ConversationSummary>();
  return rows.results;
}

/** JSON guardado por el servidor (tarjetas, ejercicio). Si está vacío o mal, nada. */
function parseJson<T>(text: string | null | undefined): T | undefined {
  if (!text) return undefined;
  try {
    return JSON.parse(text) as T;
  } catch {
    return undefined;
  }
}

const turnOf = ({ role, content, cards }: { role: ChatTurn['role']; content: string; cards?: string }): ChatTurn => {
  const list = parseJson<ExerciseCard[]>(cards);
  return list?.length ? { role, content, cards: list } : { role, content };
};

async function messages(db: D1Database, userId: string, id: string): Promise<(ChatTurn & { seq: number })[]> {
  const rows = await db
    .prepare('SELECT seq, role, content, cards FROM ai_messages WHERE user_id = ? AND conversation_id = ? ORDER BY seq')
    .bind(userId, id)
    .all<{ seq: number; role: ChatTurn['role']; content: string; cards: string }>();
  return rows.results.map(row => ({ seq: row.seq, ...turnOf(row) }));
}

const withoutSeq = ({ seq: _, ...turn }: ChatTurn & { seq: number }): ChatTurn => turn;

export async function readConversation(db: D1Database, userId: string, id: string) {
  const conversation = await db
    .prepare('SELECT id, title, exercise FROM ai_conversations WHERE user_id = ? AND id = ?')
    .bind(userId, id)
    .first<{ id: string; title: string; exercise: string }>();
  if (!conversation) return null;
  const exercise = parseJson<ExerciseCard>(conversation.exercise);
  return { id: conversation.id, title: conversation.title, ...(exercise ? { exercise } : {}), messages: (await messages(db, userId, id)).map(withoutSeq) };
}

export function titleOf(message: string): string {
  const line = message.replace(/\s+/g, ' ').trim();
  if (line.length <= 60) return line;
  return line.slice(0, 60).replace(/\s+\S*$/, '') + '…';
}

export type Turn = {
  conversationId: string;
  title: string;
  created: boolean;
  seq: number;
  history: ChatTurn[];
  /** El ejercicio de la conversación, si se abrió desde la Biblioteca («Seguir en el chat»). */
  exercise?: ExerciseCard;
};

async function checkRoom(db: D1Database, userId: string, limits: Limits) {
  const count = (await db.prepare('SELECT COUNT(*) AS n FROM ai_conversations WHERE user_id = ?').bind(userId).first<number>('n')) ?? 0;
  if (count >= limits.conversationsPerStudent) {
    throw new ChatError(`Tienes ${count} conversaciones guardadas. Borra alguna para empezar otra.`);
  }
}

/** Guarda la pregunta del alumno (y crea la conversación si hace falta, con ese título). Devuelve el historial anterior. */
export async function startTurn(
  db: D1Database,
  userId: string,
  conversationId: string | undefined,
  message: string,
  now = new Date(),
  limits: Limits = AI_LIMITS,
  newTitle = titleOf(message),
): Promise<Turn> {
  const time = now.toISOString();
  let id = conversationId;
  let title: string;
  let history: (ChatTurn & { seq: number })[] = [];
  let exercise: ExerciseCard | undefined;
  if (id) {
    const existing = await db
      .prepare('SELECT title, exercise FROM ai_conversations WHERE user_id = ? AND id = ?')
      .bind(userId, id)
      .first<{ title: string; exercise: string }>();
    if (!existing) throw new ChatError('Esa conversación ya no existe.');
    title = existing.title;
    exercise = parseJson<ExerciseCard>(existing.exercise);
    history = await messages(db, userId, id);
    if (history.length + 2 > limits.messagesPerConversation) throw new ChatError('Esta conversación ya es muy larga. Empieza otra.');
  } else {
    await checkRoom(db, userId, limits);
    id = crypto.randomUUID();
    title = newTitle;
    await db.prepare('INSERT INTO ai_conversations (user_id, id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').bind(userId, id, title, time, time).run();
  }
  const seq = (history.at(-1)?.seq ?? 0) + 1;
  await db.batch([
    db.prepare('INSERT INTO ai_messages (user_id, conversation_id, seq, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(userId, id, seq, 'user', message.trim(), time),
    db.prepare('UPDATE ai_conversations SET updated_at = ? WHERE user_id = ? AND id = ?').bind(time, userId, id),
  ]);
  return { conversationId: id, title, created: !conversationId, seq, history: history.map(withoutSeq), ...(exercise ? { exercise } : {}) };
}

/**
 * «Seguir en el chat»: crea una conversación del Profesor IA para un ejercicio de la Biblioteca,
 * con lo que se habló en «Explícame» (si se habló algo). No gasta preguntas.
 */
export async function createExerciseConversation(
  db: D1Database,
  userId: string,
  card: ExerciseCard,
  turns: ChatTurn[],
  now = new Date(),
  limits: Limits = AI_LIMITS,
): Promise<{ conversationId: string; title: string }> {
  await checkRoom(db, userId, limits);
  const id = crypto.randomUUID();
  const time = now.toISOString();
  const title = titleOf(`${card.number} · ${subjects[card.subject] ?? card.subject} ${card.year}`);
  const kept = turns.slice(-(limits.messagesPerConversation - 2));
  await db.batch([
    db
      .prepare('INSERT INTO ai_conversations (user_id, id, title, created_at, updated_at, exercise) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(userId, id, title, time, time, JSON.stringify(card)),
    ...kept.map((turn, i) =>
      db.prepare('INSERT INTO ai_messages (user_id, conversation_id, seq, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(userId, id, i + 1, turn.role, turn.content, time),
    ),
  ]);
  return { conversationId: id, title };
}

/**
 * Guarda la respuesta de la IA (y sus tarjetas), si la conversación sigue existiendo (el
 * alumno puede borrarla mientras llega).
 */
export async function saveAnswer(db: D1Database, userId: string, conversationId: string, content: string, now = new Date(), cards: ExerciseCard[] = []): Promise<void> {
  const time = now.toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT INTO ai_messages (user_id, conversation_id, seq, role, content, created_at, cards)
SELECT ?, ?, next, 'assistant', ?, ?, ? FROM (SELECT COALESCE(MAX(seq), 0) + 1 AS next FROM ai_messages WHERE user_id = ? AND conversation_id = ?)
WHERE EXISTS (SELECT 1 FROM ai_conversations WHERE user_id = ? AND id = ?)`,
      )
      .bind(userId, conversationId, content, time, cards.length ? JSON.stringify(cards) : '', userId, conversationId, userId, conversationId),
    db.prepare('UPDATE ai_conversations SET updated_at = ? WHERE user_id = ? AND id = ?').bind(time, userId, conversationId),
  ]);
}

/** Cambia la pregunta ya guardada (la nota de la foto con su descripción) y, si se da, el título de la conversación. */
export async function updateQuestion(db: D1Database, userId: string, turn: Turn, content: string, title?: string): Promise<void> {
  const statements = [
    db.prepare('UPDATE ai_messages SET content = ? WHERE user_id = ? AND conversation_id = ? AND seq = ?').bind(content, userId, turn.conversationId, turn.seq),
  ];
  if (title) statements.push(db.prepare('UPDATE ai_conversations SET title = ? WHERE user_id = ? AND id = ?').bind(title, userId, turn.conversationId));
  await db.batch(statements);
}

/** La IA falló sin responder: se quita la pregunta, y la conversación si se acababa de crear. */
export async function undoTurn(db: D1Database, userId: string, turn: Turn): Promise<void> {
  if (turn.created) return deleteConversation(db, userId, turn.conversationId);
  await db.prepare('DELETE FROM ai_messages WHERE user_id = ? AND conversation_id = ? AND seq = ?').bind(userId, turn.conversationId, turn.seq).run();
}

export async function deleteConversation(db: D1Database, userId: string, id: string): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM ai_messages WHERE user_id = ? AND conversation_id = ?').bind(userId, id),
    db.prepare('DELETE FROM ai_conversations WHERE user_id = ? AND id = ?').bind(userId, id),
  ]);
}

export async function deleteAllConversations(db: D1Database, userId: string): Promise<void> {
  await db.batch([db.prepare('DELETE FROM ai_messages WHERE user_id = ?').bind(userId), db.prepare('DELETE FROM ai_conversations WHERE user_id = ?').bind(userId)]);
}
