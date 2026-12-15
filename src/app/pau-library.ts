import { useEffect, useMemo, useState } from 'react';
import { PAU_DATA_PATH, pauSubjectFile, type PauExam, type PauExercise, type PauIndex, type PauSubjectData } from '../lib/pau-model';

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

/**
 * Datos de la Biblioteca PAU (web/pau-data): el índice al entrar y los exámenes y
 * ejercicios de cada asignatura la primera vez que se entra en ella.
 */
export function usePauLibrary(subject: string, onError: (message: string) => void) {
  const [index, setIndex] = useState<PauIndex | null>(indexCache);
  const [loaded, setLoaded] = useState<Record<string, PauSubjectData>>(() => Object.fromEntries(subjectCache));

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
  return useMemo(() => {
    const exams: PauExam[] = data?.exams ?? [];
    const exercises: PauExercise[] = data?.exercises ?? [];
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
      frequency: data?.frequency,
    };
  }, [index, data, listed]);
}
