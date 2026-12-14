/** Conversaciones del apartado Pregunta en D1 (tablas ai_conversations y ai_messages). */
import { AI_LIMITS } from './config.ts';
import type { ChatTurn } from './shared.ts';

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

async function messages(db: D1Database, userId: string, id: string): Promise<(ChatTurn & { seq: number })[]> {
  const rows = await db
    .prepare('SELECT seq, role, content FROM ai_messages WHERE user_id = ? AND conversation_id = ? ORDER BY seq')
    .bind(userId, id)
    .all<ChatTurn & { seq: number }>();
  return rows.results;
}

export async function readConversation(db: D1Database, userId: string, id: string) {
  const conversation = await db.prepare('SELECT id, title FROM ai_conversations WHERE user_id = ? AND id = ?').bind(userId, id).first<{ id: string; title: string }>();
  if (!conversation) return null;
  return { ...conversation, messages: (await messages(db, userId, id)).map(({ role, content }) => ({ role, content })) };
}

export function titleOf(message: string): string {
  const line = message.replace(/\s+/g, ' ').trim();
  if (line.length <= 60) return line;
  return line.slice(0, 60).replace(/\s+\S*$/, '') + '…';
}

export type Turn = { conversationId: string; title: string; created: boolean; seq: number; history: ChatTurn[] };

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
  if (id) {
    const existing = await db.prepare('SELECT title FROM ai_conversations WHERE user_id = ? AND id = ?').bind(userId, id).first<string>('title');
    if (!existing) throw new ChatError('Esa conversación ya no existe.');
    title = existing;
    history = await messages(db, userId, id);
    if (history.length + 2 > limits.messagesPerConversation) throw new ChatError('Esta conversación ya es muy larga. Empieza otra.');
  } else {
    const count = (await db.prepare('SELECT COUNT(*) AS n FROM ai_conversations WHERE user_id = ?').bind(userId).first<number>('n')) ?? 0;
    if (count >= limits.conversationsPerStudent) {
      throw new ChatError(`Tienes ${count} conversaciones guardadas. Borra alguna para empezar otra.`);
    }
    id = crypto.randomUUID();
    title = newTitle;
    await db.prepare('INSERT INTO ai_conversations (user_id, id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').bind(userId, id, title, time, time).run();
  }
  const seq = (history.at(-1)?.seq ?? 0) + 1;
  await db.batch([
    db.prepare('INSERT INTO ai_messages (user_id, conversation_id, seq, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(userId, id, seq, 'user', message.trim(), time),
    db.prepare('UPDATE ai_conversations SET updated_at = ? WHERE user_id = ? AND id = ?').bind(time, userId, id),
  ]);
  return { conversationId: id, title, created: !conversationId, seq, history: history.map(({ role, content }) => ({ role, content })) };
}

/** Guarda la respuesta de la IA, si la conversación sigue existiendo (el alumno puede borrarla mientras llega). */
export async function saveAnswer(db: D1Database, userId: string, conversationId: string, content: string, now = new Date()): Promise<void> {
  const time = now.toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT INTO ai_messages (user_id, conversation_id, seq, role, content, created_at)
SELECT ?, ?, next, 'assistant', ?, ? FROM (SELECT COALESCE(MAX(seq), 0) + 1 AS next FROM ai_messages WHERE user_id = ? AND conversation_id = ?)
WHERE EXISTS (SELECT 1 FROM ai_conversations WHERE user_id = ? AND id = ?)`,
      )
      .bind(userId, conversationId, content, time, userId, conversationId, userId, conversationId),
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
