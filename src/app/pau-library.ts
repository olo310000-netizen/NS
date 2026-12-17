import { useEffect, useMemo, useState } from 'react';
import { pauFrequency } from '../lib/pau-frequency';
import { withTypes } from '../lib/pau-types';
import { PAU_DATA_PATH, pauSubjectFile, type PauExam, type PauExercise, type PauIndex, type PauSubjectData } from '../lib/pau-model';

/** Un ejercicio con su enunciado en texto fiable, si lo hay (para «Explícame»). */
export type LibraryExercise = PauExercise & { transcript?: string };

/** Enunciados transcritos y fiables de una asignatura, con sus tipos (GET /api/enunciados, src/lib/transcripts.ts). */
type Transcripts = Record<string, { texto: string; tipos: { topic: string; type: string }[] | null }>;

const LOAD_ERROR = 'No se pudo cargar la biblioteca.';

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw Error();
  return response.json() as Promise<T>;
}

// Lo ya descargado se guarda mientras la app está abierta: al volver a la Biblioteca no se pide otra vez.
let indexCache: PauIndex | null = null;
let indexRequest: Promise<PauIndex> | null = null;
const subjectCache = new Map<string, PauSubjectData>();
const requested = new Set<string>();
const transcriptCache = new Map<string, Transcripts>();
const transcriptRequested = new Set<string>();

/**
 * Datos de la Biblioteca PAU (web/pau-data): el índice al entrar y los exámenes y
 * ejercicios de cada asignatura la primera vez que se entra en ella.
 */
export function usePauLibrary(subject: string, onError: (message: string) => void) {
  const [index, setIndex] = useState<PauIndex | null>(indexCache);
  const [loaded, setLoaded] = useState<Record<string, PauSubjectData>>(() => Object.fromEntries(subjectCache));
  const [texts, setTexts] = useState<Record<string, Transcripts>>(() => Object.fromEntries(transcriptCache));

  useEffect(() => {
    if (indexCache) return;
    indexRequest ??= getJson<PauIndex>(`${PAU_DATA_PATH}/index.json`);
    indexRequest
      .then(data => {
        indexCache = data;
        setIndex(data);
      })
      .catch(() => {
        indexRequest = null;
        onError(LOAD_ERROR);
      });
  }, []);

  const listed = !!subject && !!index?.subjects.some(summary => summary.subject === subject);

  // Los enunciados en texto llegan aparte (de D1): si fallan, la Biblioteca sigue con las imágenes.
  useEffect(() => {
    if (!listed) return;
    const cached = transcriptCache.get(subject);
    if (cached) {
      setTexts(previous => (previous[subject] ? previous : { ...previous, [subject]: cached }));
      return;
    }
    if (transcriptRequested.has(subject)) return;
    transcriptRequested.add(subject);
    getJson<Transcripts>(`/api/enunciados?asignatura=${encodeURIComponent(subject)}`)
      .then(data => {
        transcriptCache.set(subject, data);
        setTexts(previous => ({ ...previous, [subject]: data }));
      })
      .catch(() => transcriptRequested.delete(subject));
  }, [subject, listed]);
  useEffect(() => {
    if (!listed) return;
    const cached = subjectCache.get(subject);
    if (cached) {
      setLoaded(previous => (previous[subject] ? previous : { ...previous, [subject]: cached }));
      return;
    }
    if (requested.has(subject)) return;
    requested.add(subject);
    getJson<PauSubjectData>(pauSubjectFile(subject))
      .then(data => {
        subjectCache.set(subject, data);
        setLoaded(previous => ({ ...previous, [subject]: data }));
      })
      .catch(() => {
        requested.delete(subject);
        onError(LOAD_ERROR);
      });
  }, [subject, listed]);

  const data = loaded[subject];
  const transcripts = texts[subject];
  return useMemo(() => {
    const exams: PauExam[] = data?.exams ?? [];
    const exercises: PauExercise[] = (data?.exercises ?? []).map(exercise => withTypes(exercise, transcripts?.[exercise.id]?.tipos));
    const typed = !!data && exercises.some((exercise, i) => exercise !== data.exercises[i]);
    const byExam = new Map<string, PauExercise[]>();
    for (const exercise of exercises) {
      const list = byExam.get(exercise.examId);
      if (list) list.push(exercise);
      else byExam.set(exercise.examId, [exercise]);
    }
    return {
      /** Resumen de una asignatura (nº de exámenes y años), para las tarjetas de la portada. */
      summary: (id: string) => index?.subjects.find(summary => summary.subject === id),
      indexLoaded: !!index,
      loading: listed && !data,
      exams,
      exercises,
      examById: new Map(exams.map(exam => [exam.id, exam])),
      byExam,
      topics: Array.from(new Set(exercises.flatMap(exercise => exercise.topics))).sort(),
      // Con los tipos de la clasificación, «Qué cae más» se vuelve a contar aquí (lo mismo que build:pau).
      frequency: typed ? pauFrequency(subject, exams, exercises) : data?.frequency,
      /** Enunciado en texto fiable de cada ejercicio (los dudosos no están). */
      transcript: (id: string): string | undefined => transcripts?.[id]?.texto || undefined,
    };
  }, [index, data, listed, transcripts, subject]);
}
