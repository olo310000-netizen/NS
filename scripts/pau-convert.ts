/**
 * Convierte los datos antiguos de la Biblioteca PAU al modelo único (src/lib/pau-model.ts).
 * Funciones puras: las fuentes se leen en pau-sources.ts.
 */
import {
  PAU_DATA_VERSION,
  compareExams,
  pauSubjectFile,
  type PauAnswerKey,
  type PauCut,
  type PauExam,
  type PauExercise,
  type PauIndex,
  type PauSolution,
  type PauSubjectData,
} from '../src/lib/pau-model.ts';
import { pauFrequency } from '../src/lib/pau-frequency.ts';

export type LegacySolution = {
  source: string;
  result: string;
  steps: string[];
  review: string;
  referenceUrl?: string;
  figurePdf?: string;
};

export type LegacyExercise = {
  id: string;
  number: string;
  title?: string;
  topic?: string;
  topics?: string[];
  page?: number;
  url?: string;
  imageUrls?: string[];
  answerImageUrls?: string[];
  snippetType?: string;
  solution?: LegacySolution;
  prompt?: string;
  extractedText?: string;
  contextNote?: string;
  questionPdf?: string;
  classification?: string;
  [key: string]: unknown;
};

export type LegacyExam = LegacyExamInfo & { exercises: LegacyExercise[] };

/** Examen antiguo; los del índice enlazado (exam-index.json) no traen ejercicios. */
export type LegacyExamInfo = {
  id: string;
  subject: string;
  year: number;
  session: string;
  url: string;
  criteriaUrl?: string | null;
  sourcePage: string;
  sourceZip?: string;
  sourceMember?: string;
  sourceUrl?: string;
  archiveUrl?: string;
  archiveEntry?: string;
  verifiedAt?: string;
  topics?: string[];
  exercises?: LegacyExercise[];
  [key: string]: unknown;
};

/** Datos que la Biblioteca añadía por encima del catálogo. */
export type Extras = {
  /** Soluciones y temas revisados (src/app/pau-current-solutions.ts). */
  current: Record<string, { topics?: string[]; solution?: LegacySolution }>;
  /** Ejercicios cuyo enunciado en texto está copiado literalmente del examen. */
  literal: Set<string>;
  /** Claves oficiales de inglés por examen. */
  reading: Record<string, PauAnswerKey>;
  grammar: Record<string, PauAnswerKey>;
  /** Solucionarios externos por examen y por ejercicio. */
  examLinks: Record<string, string>;
  exerciseLinks: Record<string, string>;
  educaia: Record<string, string>;
  /** Textos sacados de los PDF locales: rutas de los .txt que hay al lado de cada PDF. */
  texts: Set<string>;
  /** Arreglos de temas (src/data/pau-topics.json). */
  topicFixes?: TopicFixes;
}

/** src/data/pau-topics.json: temas duplicados, temas de ejercicios concretos, tipos e instrucciones del examen. */
export type TopicFixes = {
  /** Por asignatura: tema antiguo → tema nuevo, o {topic, type} si el antiguo pasa a ser el tipo de ejercicio. */
  rename: Record<string, Record<string, string | { topic: string; type: string }>>;
  /** Temas de un ejercicio concreto (mandan sobre los de las fuentes). */
  exercises: Record<string, string[]>;
  /** Tipos de ejercicio de un ejercicio concreto (cada uno, dentro de uno de sus temas). */
  types: Record<string, ExerciseType[]>;
  /** Entradas que son instrucciones del examen: no salen en la Biblioteca. */
  instructions: string[];
};

/** Temas (y tipos) de un ejercicio tras aplicar los arreglos. */
type ExerciseType = { topic: string; type: string };

export function applyTopicFixes(subject: string, id: string, topics: string[], fixes?: TopicFixes): { topics: string[]; types?: ExerciseType[] } {
  if (!fixes) return { topics };
  const rename = fixes.rename[subject] ?? {};
  const types: ExerciseType[] = [...(fixes.types[id] ?? [])];
  const renamed = (fixes.exercises[id] ?? topics).map(topic => {
    const to = rename[topic];
    if (!to) return topic;
    if (typeof to === 'string') return to;
    types.push({ topic: to.topic, type: to.type });
    return to.topic;
  });
  const unique = <T>(list: T[]) => [...new Map(list.map(item => [JSON.stringify(item), item])).values()];
  return { topics: unique(renamed), ...(types.length ? { types: unique(types) } : {}) };
}

/** El .txt que hay al lado de un PDF local, si existe. */
function textOf(pdf: string | null | undefined, texts: Set<string>): string | undefined {
  if (!pdf?.startsWith('/') || !pdf.endsWith('.pdf')) return undefined;
  const txt = pdf.replace(/\.pdf$/, '.txt');
  return texts.has(txt) ? txt : undefined;
};

/** Figuras propias de algunas soluciones (antes estaban escritas en la Biblioteca). */
const SOLUTION_IMAGES: Record<string, { src: string; alt: string }[]> = {
  'dibujo-2026-ordinaria-1A · apartado 1': [
    { src: '/eje-radical.svg', alt: 'Resultado esquemático del eje radical girado, no a escala' },
  ],
};

const AUTO_TOPICS = 'Clasificación por términos del enunciado; revisar si un ejercicio combina temas.';

// Campos antiguos que se conocen. Los que no se pasan al modelo se descartan a propósito:
// notas internas, índices de orden o datos que se pueden calcular.
const EXAM_FIELDS = new Set([
  'id', 'subject', 'year', 'session', 'title', 'url', 'pdfUrl', 'criteriaUrl', 'criteriaMember', 'topics', 'sourcePage',
  'sourceZip', 'sourceMember', 'sourceUrl', 'archiveUrl', 'archiveEntry', 'verifiedAt', 'kind', 'exercises',
  'exerciseCount', 'pages', 'note',
]);
const EXERCISE_FIELDS = new Set([
  'id', 'number', 'title', 'topic', 'topics', 'page', 'url', 'pdfUrl', 'imageUrls', 'answerImageUrls', 'snippetType',
  'snippetSource', 'snippetUnavailable', 'solution', 'prompt', 'extractedText', 'transcriptionNote', 'contextNote',
  'questionPdf', 'classification', 'indexType', 'note', 'examId', 'exerciseIndex', 'originalId', 'subject', 'year',
  'session', 'sourcePage', 'archiveUrl', 'answerSource', 'answerNote',
]);
const SOLUTION_FIELDS = new Set(['source', 'result', 'steps', 'review', 'referenceUrl', 'figurePdf']);

function onlyKnown(what: string, value: object, known: Set<string>) {
  const unknown = Object.keys(value).filter(key => !known.has(key));
  if (unknown.length) throw new Error(`${what}: campos desconocidos ${unknown.map(key => `«${key}»`).join(', ')}`);
}

/** Quita los campos que no existen para no llenar los JSON de huecos. */
function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== null)) as T;
}

/**
 * Convocatoria, tipo y fase a partir del nombre publicado. Solo lo que el nombre dice:
 * «Titular A» no indica si es ordinaria o extraordinaria.
 */
export function parseSession(label: string): Pick<PauExam, 'call' | 'variant' | 'phase'> {
  const words = label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const has = (...forms: string[]) =>
    words.some(word => forms.some(form => (form.endsWith('*') ? word.startsWith(form.slice(0, -1)) : word === form)));
  const result: Pick<PauExam, 'call' | 'variant' | 'phase'> = {};
  if (has('extraordinaria', 'extra', 'septiembre', 'sept', 'sep', 'julio')) result.call = 'extraordinaria';
  else if (has('ordinaria', 'ord', 'junio', 'jun')) result.call = 'ordinaria';
  if (has('titular*')) result.variant = 'titular';
  else if (has('suplente*')) result.variant = 'suplente';
  else if (has('reserva*', 'reser')) result.variant = 'reserva';
  else if (has('incidencias')) result.variant = 'incidencias';
  else if (has('incompatibilidad')) result.variant = 'incompatibilidad';
  else if (has('modelo') && !has('oficial')) result.variant = 'modelo';
  if (has('acceso*')) result.phase = 'acceso';
  else if (has('admi*')) result.phase = 'admision';
  return result;
}

/** Bloque u opción que indica el número: «Bloque A», «Opción B · …», «A.1», «C2», «1B». */
export function parseBlock(number: string): string | undefined {
  const match =
    number.match(/^(?:Bloque|Opción)\s+([A-Z])\b/) ??
    number.match(/^([A-Z]|[IVX]+)\.\d/) ??
    number.match(/^([A-Z])\d+$/) ??
    number.match(/^\d+([A-Z])\b/);
  return match?.[1];
}

const CUTS: Record<string, PauCut> = { 'page-section': 'pagina', block: 'bloque', exercise: 'ejercicio' };

/** Tipo de recorte. Los ejercicios sin tipo son sueltos, salvo los «Bloque X». */
export function cutOf(exercise: Pick<LegacyExercise, 'id' | 'number' | 'snippetType'>): PauCut {
  if (exercise.snippetType === undefined) return /^Bloque\s+[A-Z]$/.test(exercise.number) ? 'bloque' : 'ejercicio';
  const cut = CUTS[exercise.snippetType];
  if (!cut) throw new Error(`${exercise.id}: tipo de recorte desconocido «${exercise.snippetType}»`);
  return cut;
}

function toSolution(id: string, solution: LegacySolution): PauSolution {
  onlyKnown(`Solución de ${id}`, solution, SOLUTION_FIELDS);
  return compact({
    text: solution.result,
    steps: solution.steps,
    images: SOLUTION_IMAGES[id],
    pdf: solution.figurePdf,
    source: solution.source,
    review: solution.review,
    link: solution.referenceUrl,
  }) as PauSolution;
}

export function toExam(exam: LegacyExam, extras: Extras): PauExam {
  onlyKnown(`Examen ${exam.id}`, exam, EXAM_FIELDS);
  const keys = compact({ reading: extras.reading[exam.id], grammar: extras.grammar[exam.id] });
  return compact({
    id: exam.id,
    subject: exam.subject,
    year: exam.year,
    session: exam.session,
    ...parseSession(exam.session),
    pdf: exam.url,
    criteria: exam.criteriaUrl ?? undefined,
    text: textOf(exam.url, extras.texts),
    criteriaText: textOf(exam.criteriaUrl, extras.texts),
    source: compact({
      page: exam.sourcePage,
      file: exam.archiveUrl || exam.sourceUrl || exam.sourceZip,
      member: exam.archiveEntry || exam.sourceMember,
      verifiedAt: exam.verifiedAt,
    }),
    topics: exam.topics?.length ? exam.topics : undefined,
    keys: Object.keys(keys).length ? keys : undefined,
    solvedLink: extras.examLinks[exam.id],
    educaiaLink: extras.educaia[exam.id],
  }) as PauExam;
}

export function toExercise(exam: LegacyExam, exercise: LegacyExercise, extras: Extras): PauExercise {
  const { id } = exercise;
  onlyKnown(`Ejercicio ${id}`, exercise, EXERCISE_FIELDS);
  if (exercise.prompt && exercise.extractedText) throw new Error(`Ejercicio ${id}: tiene dos enunciados en texto`);
  // Igual que hacía la Biblioteca: lo revisado (pau-current-solutions) manda.
  const current = extras.current[id];
  const fixed = applyTopicFixes(exam.subject, id, current?.topics ?? (exercise.topic ? [exercise.topic] : exercise.topics ?? []), extras.topicFixes);
  const topics = fixed.topics;
  const solution = current?.solution ?? exercise.solution;
  const number = exercise.number || exercise.title || '';
  const statement = exercise.prompt
    ? { text: exercise.prompt, origin: extras.literal.has(id) ? ('literal' as const) : ('resumen' as const) }
    : exercise.extractedText
      ? { text: exercise.extractedText, origin: 'automatica' as const }
      : undefined;
  const officialKey =
    id.endsWith('-comprension-lectora') && extras.reading[exam.id]
      ? ('reading' as const)
      : id.endsWith('-gramatica') && extras.grammar[exam.id]
        ? ('grammar' as const)
        : undefined;
  return compact({
    id,
    examId: exam.id,
    subject: exam.subject,
    year: exam.year,
    session: exam.session,
    number,
    block: parseBlock(number),
    topics,
    types: fixed.types,
    topicsAuto: exercise.classification === AUTO_TOPICS && !current?.topics && !extras.topicFixes?.exercises[id] ? (true as const) : undefined,
    cut: cutOf({ id, number, snippetType: exercise.snippetType }),
    page: exercise.page,
    original: exercise.url || exam.url,
    images: exercise.imageUrls ?? [],
    pdf: exercise.questionPdf,
    context: exercise.contextNote,
    statement,
    solution: solution ? toSolution(id, solution) : undefined,
    criteriaImages: exercise.answerImageUrls?.length ? exercise.answerImageUrls : undefined,
    officialKey,
    solvedLink: extras.exerciseLinks[id],
    featured: current ? (true as const) : undefined,
  }) as PauExercise;
}

export type PauData = { index: PauIndex; subjects: PauSubjectData[] };

/** Todos los datos: un archivo por asignatura (en el orden de `order`) y el índice. */
export function buildPauData(catalog: LegacyExam[], extras: Extras, order: readonly string[]): PauData {
  const bySubject = new Map<string, LegacyExam[]>();
  for (const exam of catalog) {
    if (!order.includes(exam.subject)) throw new Error(`Examen ${exam.id}: asignatura desconocida «${exam.subject}»`);
    bySubject.set(exam.subject, [...(bySubject.get(exam.subject) ?? []), exam]);
  }
  const subjects = order
    .filter(subject => bySubject.has(subject))
    .map(subject => {
      const legacy = bySubject.get(subject)!;
      // Del más nuevo al más viejo; los ejercicios, en el orden de su examen. Las instrucciones del examen no entran.
      const exams = legacy.map(exam => toExam(exam, extras)).sort(compareExams);
      const order = new Map(exams.map((exam, i) => [exam.id, i]));
      const skip = new Set(extras.topicFixes?.instructions ?? []);
      const exercises = [...legacy]
        .sort((a, b) => order.get(a.id)! - order.get(b.id)!)
        .flatMap(exam => exam.exercises.filter(exercise => !skip.has(exercise.id)).map(exercise => toExercise(exam, exercise, extras)));
      return { version: PAU_DATA_VERSION, subject, exams, exercises, frequency: pauFrequency(subject, exams, exercises) } satisfies PauSubjectData;
    });
  const index: PauIndex = {
    version: PAU_DATA_VERSION,
    subjects: subjects.map(data => {
      const years = data.exams.map(exam => exam.year);
      return {
        subject: data.subject,
        file: pauSubjectFile(data.subject),
        exams: data.exams.length,
        exercises: data.exercises.length,
        years: [Math.min(...years), Math.max(...years)],
        topics: [...new Set(data.exercises.flatMap(exercise => exercise.topics))].sort(),
      };
    }),
  };
  return { index, subjects };
}
