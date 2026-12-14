/**
 * Comprobaciones de web/pau-data (las usa `npm run check:pau`).
 * Función pura: recibe los JSON ya leídos y una función que dice si existe un archivo de web/.
 */
import {
  pauIndexSchema,
  pauSubjectDataSchema,
  type PauExam,
  type PauExercise,
  type PauIndex,
  type PauSubjectData,
} from '../src/lib/pau-model.ts';

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function schemaIssues(name: string, result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return result.success ? [] : result.error!.issues.map(issue => `${name}: ${issue.path.map(String).join('.') || '(raíz)'}: ${issue.message}`);
}

/** Ruta de web/ sin #page ni parámetros. */
export function localPath(ref: string): string | null {
  if (!ref.startsWith('/')) return null;
  const path = ref.split('#')[0].split('?')[0];
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

function examFiles(exam: PauExam): string[] {
  return [exam.pdf, exam.criteria, exam.text, exam.criteriaText, exam.keys?.reading?.url, exam.keys?.grammar?.url].filter((ref): ref is string => !!ref);
}

function exerciseFiles(exercise: PauExercise): string[] {
  const solution = exercise.solution;
  return [
    exercise.original,
    ...exercise.images,
    exercise.pdf,
    ...(exercise.criteriaImages ?? []),
    ...(solution?.images ?? []).map(image => image.src),
    solution?.pdf,
    solution?.link,
  ].filter((ref): ref is string => !!ref);
}

/**
 * Problemas de los datos (lista vacía si todo está bien):
 * esquema, ids únicos, rutas que existen, duplicados, ejercicios sin examen e índice al día.
 */
export function findProblems(index: unknown, files: Map<string, unknown>, exists: (path: string) => boolean): string[] {
  const problems: string[] = [];
  const parsedIndex = pauIndexSchema.safeParse(index);
  problems.push(...schemaIssues('index.json', parsedIndex));

  const examIds = new Map<string, string>();
  const exerciseIds = new Map<string, string>();
  const subjects = new Map<string, PauSubjectData>();

  for (const [name, raw] of files) {
    const parsed = pauSubjectDataSchema.safeParse(raw);
    if (!parsed.success) {
      problems.push(...schemaIssues(name, parsed));
      continue;
    }
    const data = parsed.data;
    subjects.set(name, data);
    if (name !== `${data.subject}.json`) problems.push(`${name}: el archivo es de ${data.subject}`);

    const exams = new Map<string, PauExam>();
    for (const exam of data.exams) {
      if (examIds.has(exam.id)) problems.push(`${name}: examen repetido: ${exam.id} (ya está en ${examIds.get(exam.id)})`);
      examIds.set(exam.id, name);
      exams.set(exam.id, exam);
      if (exam.subject !== data.subject) problems.push(`${name}: ${exam.id}: es de ${exam.subject}`);
      for (const ref of examFiles(exam)) {
        const path = localPath(ref);
        if (path && !exists(path)) problems.push(`${name}: ${exam.id}: no existe ${path}`);
      }
    }

    const signatures = new Map<string, string>();
    for (const exercise of data.exercises) {
      if (exerciseIds.has(exercise.id)) problems.push(`${name}: ejercicio repetido: ${exercise.id} (ya está en ${exerciseIds.get(exercise.id)})`);
      exerciseIds.set(exercise.id, name);

      const exam = exams.get(exercise.examId);
      if (!exam) problems.push(`${name}: ${exercise.id}: su examen ${exercise.examId} no existe en ${name}`);
      else
        for (const field of ['subject', 'year', 'session'] as const)
          if (exercise[field] !== exam[field]) problems.push(`${name}: ${exercise.id}: no coincide con su examen en ${field}`);

      for (const ref of exerciseFiles(exercise)) {
        const path = localPath(ref);
        if (path && !exists(path)) problems.push(`${name}: ${exercise.id}: no existe ${path}`);
      }

      const { id, ...content } = exercise;
      const signature = JSON.stringify(content);
      const twin = signatures.get(signature);
      if (twin) problems.push(`${name}: ${id}: duplica a ${twin}`);
      else signatures.set(signature, id);
    }
  }

  if (parsedIndex.success) problems.push(...indexProblems(parsedIndex.data, files, subjects));
  return problems;
}

function indexProblems(index: PauIndex, files: Map<string, unknown>, subjects: Map<string, PauSubjectData>): string[] {
  const problems: string[] = [];
  const listed = new Set<string>();
  for (const summary of index.subjects) {
    const name = `${summary.subject}.json`;
    listed.add(name);
    if (summary.file !== `/pau-data/${name}`) problems.push(`index.json: ${summary.subject}: el archivo debería ser /pau-data/${name}`);
    if (!files.has(name)) {
      problems.push(`index.json: ${summary.subject}: falta el archivo ${name}`);
      continue;
    }
    const data = subjects.get(name);
    if (!data) continue; // ya se ha avisado de su esquema
    const years = data.exams.map(exam => exam.year);
    const expected = {
      exams: data.exams.length,
      exercises: data.exercises.length,
      years: [Math.min(...years), Math.max(...years)],
      topics: [...new Set(data.exercises.flatMap(exercise => exercise.topics))].sort(),
    };
    for (const [field, value] of Object.entries(expected)) {
      const indexed = summary[field as keyof typeof expected];
      if (!sameValue(indexed, value))
        problems.push(`index.json: ${summary.subject}: ${field} dice ${JSON.stringify(indexed)} y el archivo tiene ${JSON.stringify(value)}`);
    }
  }
  for (const name of files.keys()) if (!listed.has(name)) problems.push(`${name} no está en el índice`);
  return problems;
}
