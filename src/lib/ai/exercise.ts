/**
 * Carga todo lo que se sabe de un ejercicio de la Biblioteca para «Explícame este ejercicio»:
 * imágenes (en base64), enunciado, solución, clave oficial y criterios.
 *
 * Lee los mismos archivos que la Biblioteca (web/pau-data/ y las imágenes) a través de
 * `assets`, que en el Worker es el binding ASSETS y en los tests lee del disco.
 */
import type { PauExam, PauExercise, PauSubjectData } from '../pau-model.ts';
import { pauSubjectFile } from '../pau-model.ts';
import { subjectIds, subjects } from '../subjects.ts';
import { needsImage } from '../exam-text.ts';
import { readTranscript } from '../transcripts.ts';
import { AI_LIMITS } from './config.ts';
import type { ContextImage, ExerciseContext } from './prompts.ts';

/** Pide un archivo de web/ por su ruta (empieza por /). */
export type AssetFetcher = (path: string) => Promise<Response>;

/** Formatos de imagen que leen los modelos. Los SVG no se mandan. */
const IMAGE_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
/** Imágenes más grandes no se mandan (la mayor de la Biblioteca pesa unos 460 KB). */
const MAX_IMAGE_BYTES = 1_500_000;
/** Solo «Comisión de Biología de Andalucía» y «Clave oficial de Andalucía» son oficiales; «IA» o una academia, no. */
const OFFICIAL_SOURCE = /oficial|comisi[oó]n/i;
export const isOfficialSource = (source: string) => OFFICIAL_SOURCE.test(source);

// Datos de cada asignatura, una vez por instancia del Worker.
const cache = new Map<string, Promise<PauSubjectData | null>>();

/** Datos de la Biblioteca de una asignatura (web/pau-data/<asignatura>.json). */
export function subjectData(assets: AssetFetcher, subject: string): Promise<PauSubjectData | null> {
  let data = cache.get(subject);
  if (!data) {
    data = assets(pauSubjectFile(subject)).then(async response => {
      if (!response.ok) throw new Error(`No se pudo leer ${pauSubjectFile(subject)} (${response.status})`);
      return (await response.json()) as PauSubjectData;
    });
    data.catch(() => cache.delete(subject));
    cache.set(subject, data);
  }
  return data;
}

const BASE64 = new TextEncoder().encode('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/');
const LATIN1 = new TextDecoder('latin1');

/**
 * Bytes a base64. Con una tabla en vez de String.fromCharCode + btoa: unas 15 veces menos CPU
 * (cuenta: el plan gratuito da 10 ms por petición y por pasada del cron).
 */
export function base64(bytes: Uint8Array): string {
  const out = new Uint8Array(Math.ceil(bytes.length / 3) * 4);
  let i = 0;
  let j = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const v = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out[j++] = BASE64[v >> 18];
    out[j++] = BASE64[(v >> 12) & 63];
    out[j++] = BASE64[(v >> 6) & 63];
    out[j++] = BASE64[v & 63];
  }
  if (i < bytes.length) {
    const two = i + 1 < bytes.length;
    const v = (bytes[i] << 16) | (two ? bytes[i + 1] << 8 : 0);
    out[j++] = BASE64[v >> 18];
    out[j++] = BASE64[(v >> 12) & 63];
    out[j++] = two ? BASE64[(v >> 6) & 63] : 61;
    out[j++] = 61;
  }
  return LATIN1.decode(out);
}

async function image(assets: AssetFetcher, path: string, kind: ContextImage['kind']): Promise<ContextImage | null> {
  try {
    const response = await assets(path);
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return null;
    return { kind, url: `data:${IMAGE_TYPES[extension(path)]};base64,${base64(bytes)}` };
  } catch {
    return null;
  }
}

async function text(assets: AssetFetcher, path: string | undefined): Promise<string | undefined> {
  if (!path) return undefined;
  try {
    const response = await assets(path);
    const body = response.ok ? (await response.text()).trim() : '';
    return body || undefined;
  } catch {
    return undefined;
  }
}

const extension = (path: string) => path.split('.').pop()!.toLowerCase();

/** Una imagen de web/ como data URL (para mandarla a la IA), o null si no se puede. */
export async function imageDataUrl(assets: AssetFetcher, path: string): Promise<string | null> {
  if (!(extension(path) in IMAGE_TYPES)) return null;
  return (await image(assets, path, 'enunciado'))?.url ?? null;
}

/**
 * Imágenes en orden: enunciado, solución y criterios. Solo formatos que lee el modelo. Sin las del
 * enunciado si ya está en texto fiable y no tiene figuras (gasta menos y se entiende igual).
 */
function imagePaths(exercise: PauExercise, statementImages = true): { path: string; kind: ContextImage['kind'] }[] {
  return [
    ...(statementImages ? exercise.images : []).map(path => ({ path, kind: 'enunciado' as const })),
    ...(exercise.solution?.images ?? []).map(image => ({ path: image.src, kind: 'solucion' as const })),
    ...(exercise.criteriaImages ?? []).map(path => ({ path, kind: 'criterios' as const })),
  ]
    .filter(({ path }) => extension(path) in IMAGE_TYPES)
    .slice(0, AI_LIMITS.exerciseImages);
}

function officialKey(exercise: PauExercise, exam: PauExam): string | undefined {
  const key = exercise.officialKey && exam.keys?.[exercise.officialKey];
  if (!key) return undefined;
  return Object.entries(key.answers)
    .map(([question, answer]) => `${question}: ${answer}`)
    .join('\n');
}

const isSubject = (subject: string) => subject !== 'general' && (subjectIds as readonly string[]).includes(subject);

/**
 * El contexto del ejercicio, o null si la asignatura o el ejercicio no existen. Con `db`, si el
 * ejercicio no tiene enunciado en texto (o solo uno automático), usa su transcripción fiable.
 */
export async function loadExerciseContext(
  assets: AssetFetcher,
  subject: string,
  exerciseId: string,
  db?: D1Database,
): Promise<ExerciseContext | null> {
  if (!isSubject(subject)) return null;
  const data = await subjectData(assets, subject);
  const exercise = data?.exercises.find(e => e.id === exerciseId);
  const exam = exercise && data!.exams.find(e => e.id === exercise.examId);
  if (!exercise || !exam) return null;

  const own = exercise.statement && exercise.statement.origin !== 'automatica' ? exercise.statement : undefined;
  const transcript = !own && db ? await readTranscript(db, exercise.id) : null;
  const statement: ExerciseContext['statement'] = own ?? (transcript ? { text: transcript, origin: 'transcripcion' } : exercise.statement);
  const statementImages = !transcript || exercise.cut !== 'ejercicio' || needsImage(subject, transcript);
  const [images, examText, criteriaText] = await Promise.all([
    Promise.all(imagePaths(exercise, statementImages).map(({ path, kind }) => image(assets, path, kind))),
    text(assets, exam.text),
    text(assets, exam.criteriaText),
  ]);
  const solution = exercise.solution;
  return {
    subjectName: subjects[subject],
    year: exercise.year,
    session: exercise.session,
    number: exercise.number,
    wholePage: exercise.cut !== 'ejercicio',
    statement,
    examText,
    solution: solution && {
      text: solution.text,
      steps: solution.steps,
      source: solution.source,
      official: isOfficialSource(solution.source),
    },
    officialKey: officialKey(exercise, exam),
    criteriaText,
    images: images.filter(image => image !== null),
  };
}
