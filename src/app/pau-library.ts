import { useEffect, useMemo, useRef, useState } from 'react';
import { PAU_DATA_PATH, pauSubjectFile, type PauExam, type PauExercise, type PauIndex, type PauSubjectData } from '../lib/pau-model';

const LOAD_ERROR = 'No se pudo cargar la biblioteca.';

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw Error();
  return response.json() as Promise<T>;
}

/**
 * Datos de la Biblioteca PAU (web/pau-data): el índice al abrir la app y los
 * exámenes y ejercicios de cada asignatura la primera vez que se entra en ella.
 */
export function usePauLibrary(subject: string, onError: (message: string) => void) {
  const [index, setIndex] = useState<PauIndex | null>(null);
  const [loaded, setLoaded] = useState<Record<string, PauSubjectData>>({});
  const requested = useRef(new Set<string>());

  useEffect(() => {
    getJson<PauIndex>(`${PAU_DATA_PATH}/index.json`).then(setIndex).catch(() => onError(LOAD_ERROR));
    // Solo al abrir la app.
  }, []);

  const listed = !!subject && !!index?.subjects.some(summary => summary.subject === subject);
  useEffect(() => {
    if (!listed || requested.current.has(subject)) return;
    requested.current.add(subject);
    getJson<PauSubjectData>(pauSubjectFile(subject))
      .then(data => setLoaded(previous => ({ ...previous, [subject]: data })))
      .catch(() => {
        requested.current.delete(subject);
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
      /** Nº de exámenes de una asignatura, para las tarjetas de la portada. */
      examCount: (id: string) => index?.subjects.find(summary => summary.subject === id)?.exams ?? 0,
      loading: listed && !data,
      exams,
      exercises,
      examById: new Map(exams.map(exam => [exam.id, exam])),
      byExam,
      topics: Array.from(new Set(exercises.flatMap(exercise => exercise.topics))).sort(),
    };
  }, [index, data, listed]);
}
