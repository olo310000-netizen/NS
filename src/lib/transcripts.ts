/**
 * Enunciados transcritos (la transcripción de src/lib/ai/transcribe-store.ts) para la app: solo
 * los revisados y fiables (etapa 'fin' y estado 'hecho'); los dudosos siguen con la imagen. La
 * Biblioteca los pide por asignatura (GET /api/enunciados?asignatura=…, con sus tipos de
 * ejercicio) y la IA (Explícame, Profesor IA y corrección de simulacros) usa el de su ejercicio.
 */
import type { ExerciseType } from './pau-types.ts';
import { subjectIds } from './subjects.ts';

/** La transcripción que vale de una fila: la revisión final, si no la tercera, la segunda o la primera. */
export const BEST_TEXT = 'COALESCE(review, text3, text2, text)';
/** Revisado y fiable. */
export const RELIABLE = "stage = 'fin' AND status = 'hecho'";

export { needsImage } from './exam-text.ts';

/** El enunciado fiable de un ejercicio, o null (aún no está, es dudoso o la tabla no se puede leer). */
export async function readTranscript(db: D1Database, exerciseId: string): Promise<string | null> {
  try {
    const text = await db
      .prepare(`SELECT ${BEST_TEXT} AS text FROM exercise_transcriptions WHERE exercise_id = ? AND ${RELIABLE}`)
      .bind(exerciseId)
      .first<string>('text');
    return text?.trim() || null;
  } catch {
    return null;
  }
}

/** Los tipos clasificados de los ejercicios de una asignatura (para «Qué cae más» en el Profesor IA). */
export async function subjectTypes(db: D1Database, subject: string): Promise<Map<string, ExerciseType[]>> {
  try {
    const { results } = await db
      .prepare(`SELECT exercise_id AS id, types FROM exercise_transcriptions WHERE subject = ? AND ${RELIABLE} AND types IS NOT NULL AND types <> '[]'`)
      .bind(subject)
      .all<{ id: string; types: string }>();
    return new Map(results.map(row => [row.id, JSON.parse(row.types) as ExerciseType[]]));
  } catch {
    return new Map();
  }
}

/** Unos minutos por instancia del Worker: la Biblioteca lo pide cada vez que se entra en una asignatura. */
const TTL = 10 * 60_000;
const cache = new Map<string, { at: number; body: string }>();

/**
 * Los enunciados fiables de una asignatura en JSON: { "<id>": { "texto": "…", "tipos": [...] | null } }.
 * SQLite arma el JSON (un solo texto): el Worker apenas gasta CPU.
 */
export async function subjectTranscripts(db: D1Database, subject: string, now: number): Promise<string> {
  const hit = cache.get(subject);
  if (hit && now - hit.at < TTL) return hit.body;
  const body =
    (await db
      .prepare(
        `SELECT json_group_object(exercise_id, json_object('texto', ${BEST_TEXT}, 'tipos', json(types))) AS data
         FROM exercise_transcriptions WHERE subject = ? AND ${RELIABLE}`,
      )
      .bind(subject)
      .first<string>('data')) ?? '{}';
  cache.set(subject, { at: now, body });
  return body;
}

/** Para los tests: olvida lo guardado. */
export const clearTranscriptCache = () => cache.clear();

/** GET /api/enunciados?asignatura=lengua (con sesión). */
export async function handleTranscripts(req: Request, db: D1Database, now: Date): Promise<Response> {
  if (req.method !== 'GET') return new Response(null, { status: 405 });
  const subject = new URL(req.url).searchParams.get('asignatura') ?? '';
  if (subject === 'general' || !(subjectIds as readonly string[]).includes(subject)) {
    return Response.json({ error: 'Esa asignatura no existe.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const body = await subjectTranscripts(db, subject, now.getTime());
  return new Response(body, {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff' },
  });
}
