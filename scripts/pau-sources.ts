/**
 * Lee las fuentes antiguas de la Biblioteca PAU y las fusiona igual que hacía la
 * Biblioteca en el navegador antes del modelo único:
 *   1. src/data/pau-catalog.json (exámenes de la Junta con sus ejercicios) y
 *      src/lib/exam-index.json (exámenes enlazados, sin ejercicios).
 *   2. A cada examen se le añaden los ejercicios de src/data/pau-exercises-extra.json
 *      (o, si no tiene, los de src/app/practice.ts), fusionando por número.
 *   3. Se pegan las soluciones de src/lib/history-short.json y worked-answers.json.
 * Las soluciones y temas revisados (src/app/pau-current-solutions.ts, que incluye
 * pau-*-solutions.ts y analysis-answers.ts), las claves de inglés y los enlaces
 * externos van aparte, en Extras, y se aplican en pau-convert.ts.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Extras, LegacyExam, LegacyExamInfo, LegacyExercise, TopicFixes } from './pau-convert.ts';
import type { PauAnswerKey } from '../src/lib/pau-model.ts';

/** Archivos de los que salen los datos (para el informe y para saber qué vigilar). */
export const PAU_SOURCES = [
  'src/data/pau-catalog.json',
  'src/data/pau-exercises-extra.json',
  'src/lib/exam-index.json',
  'src/app/practice.ts',
  'src/lib/history-short.json',
  'src/lib/worked-answers.json',
  'src/app/pau-current-solutions.ts',
  'src/app/pau-technical-solutions.ts',
  'src/app/pau-history-solutions.ts',
  'src/app/pau-maths-2026.ts',
  'src/app/pau-functions-2025.ts',
  'src/app/pau-functions-2024.ts',
  'src/app/analysis-answers.ts',
  'src/lib/reading-keys.json',
  'src/lib/grammar-keys.json',
  'src/lib/solved-links.json',
  'src/lib/educaia-links.json',
  'src/data/pau-topics.json',
] as const;

/** Fusiona por número: el ejercicio recortado completa al que ya había y conserva su id y su solución. */
export function mergeExamExercises(existing: LegacyExercise[], originals: LegacyExercise[]): LegacyExercise[] {
  const numbers = new Map(existing.filter(exercise => exercise.number).map(exercise => [exercise.number, exercise]));
  const merged = new Set<string>();
  const exercises = originals.map(original => {
    const previous = original.number && numbers.get(original.number);
    if (!previous) return original;
    merged.add(previous.id);
    return { ...previous, ...original, id: previous.id, solution: previous.solution ?? original.solution };
  });
  return [...existing.filter(exercise => !merged.has(exercise.id)), ...exercises];
}

/** Pega las soluciones sueltas por número; las que no encajan se añaden como ejercicios nuevos. */
export function attachAnswers(exam: LegacyExam, answers: LegacyExercise[]): LegacyExam {
  const pending = [...answers];
  const exercises = exam.exercises.map(exercise => {
    const index = pending.findIndex(answer => answer.number === exercise.number);
    if (index < 0) return exercise;
    const [answer] = pending.splice(index, 1);
    return { ...exercise, solution: answer.solution };
  });
  return { ...exam, exercises: [...exercises, ...pending] };
}

/** Rutas web de los .txt de una carpeta de web/ (texto sacado de los PDF). */
function textFiles(web: string, folder: string): Set<string> {
  const found = new Set<string>();
  const walk = (path: string) => {
    for (const name of readdirSync(join(web, path))) {
      const child = `${path}/${name}`;
      if (statSync(join(web, child)).isDirectory()) walk(child);
      else if (name.endsWith('.txt')) found.add(child);
    }
  };
  walk(folder);
  return found;
}

export async function loadLegacy(root: string): Promise<{ catalog: LegacyExam[]; extras: Extras }> {
  const json = <T>(path: string): T => JSON.parse(readFileSync(join(root, path), 'utf8')) as T;
  const module = (path: string) => import(pathToFileURL(join(root, path)).href);

  const base = json<LegacyExam[]>('src/data/pau-catalog.json');
  const linked = json<LegacyExamInfo[]>('src/lib/exam-index.json');
  const extra = json<Record<string, LegacyExercise[]>>('src/data/pau-exercises-extra.json');
  const history = json<Record<string, LegacyExercise[]>>('src/lib/history-short.json');
  const worked = json<Record<string, LegacyExercise[]>>('src/lib/worked-answers.json');
  const links = json<{ exam: Record<string, string>; exercise: Record<string, string> }>('src/lib/solved-links.json');
  const { practice } = (await module('src/app/practice.ts')) as { practice: Record<string, LegacyExercise[]> };
  const { currentSolutions } = (await module('src/app/pau-current-solutions.ts')) as { currentSolutions: Extras['current'] };

  // Los exámenes enlazados no traen ejercicios: usan los de practice.ts (si hay).
  const exams: LegacyExamInfo[] = [...base, ...linked];
  const catalog = exams.map(exam =>
    attachAnswers(
      { ...exam, exercises: mergeExamExercises(exam.exercises ?? practice[exam.id] ?? [], extra[exam.id] ?? []) },
      [...(history[exam.id] ?? []), ...(worked[exam.id] ?? [])],
    ),
  );

  const extras: Extras = {
    current: currentSolutions,
    literal: new Set(Object.values(history).flatMap(list => list.map(exercise => exercise.id))),
    reading: json<Record<string, PauAnswerKey>>('src/lib/reading-keys.json'),
    grammar: json<Record<string, PauAnswerKey>>('src/lib/grammar-keys.json'),
    examLinks: links.exam,
    exerciseLinks: links.exercise,
    educaia: json<Record<string, string>>('src/lib/educaia-links.json'),
    texts: textFiles(join(root, 'web'), '/pau'),
    topicFixes: json<TopicFixes>('src/data/pau-topics.json'),
  };
  return { catalog, extras };
}
