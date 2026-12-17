/**
 * Estructura del examen de la PAU de Andalucía de cada asignatura, deducida de los exámenes de
 * 2025 y 2026 de la Biblioteca (web/pau-data). La usan los simulacros: los de «Exámenes
 * reales» eligen un ejercicio por parte y los «Generados por IA» siguen las mismas partes.
 * Lo dudoso está en `review` y en docs/SIMULACROS.md, marcado «A REVISAR».
 *
 * Dos formas de montar un simulacro con ejercicios reales:
 * - mix: cada parte sale de cualquier examen (los ejercicios no dependen unos de otros).
 * - exam: todas las partes del mismo examen, porque comparten un texto (Lengua, Inglés,
 *   Filosofía, Historia).
 * Se prueba con node:test.
 */
import { pauTopicName } from './pau-model.ts';

export type ExamPart = {
  /** Nombre de la parte, como se ve en el simulacro. */
  label: string;
  /** Puntos de esta parte (todas suman 10). */
  points: number;
  /** Temas de los ejercicios que valen para esta parte (alguno de ellos). */
  topics?: readonly string[];
  /** Número del ejercicio en el examen («Ejercicio 3.1», «Imagen B»…). */
  number?: RegExp;
  /** Solo ejercicios de este año en adelante (cuando el formato cambió). */
  from?: number;
};

export type ExamStructure = {
  /** Minutos del examen de verdad (el alumno puede elegir otros). */
  minutes: number;
  mode: 'mix' | 'exam';
  parts: readonly ExamPart[];
  /** Cómo se responde mejor: con texto (y fórmulas) o con una foto (dibujos, láminas). */
  answer: 'texto' | 'foto';
  /** Lo que no está claro (en docs/SIMULACROS.md, «A REVISAR»). */
  review: readonly string[];
};

const ANALISIS = ['Límites y continuidad', 'Derivadas y aplicaciones', 'Integrales y áreas'];

export const EXAM_STRUCTURES: Record<string, ExamStructure> = {
  matematicas: {
    minutes: 90,
    mode: 'mix',
    answer: 'texto',
    parts: [
      { label: 'Ejercicio 1 · Análisis', points: 2.5, topics: ANALISIS },
      { label: 'Ejercicio 2 · Análisis', points: 2.5, topics: ANALISIS },
      { label: 'Ejercicio 3 · Álgebra o geometría', points: 2.5, topics: ['Matrices y sistemas', 'Geometría espacial'] },
      { label: 'Ejercicio 4 · Geometría o probabilidad', points: 2.5, topics: ['Geometría espacial', 'Probabilidad y estadística'] },
    ],
    review: [
      'En 2026 los ejercicios 3 y 4 tienen dos opciones (3.1 o 3.2, 4.1 o 4.2); en 2025 había 7 ejercicios. El simulacro pone una de las dos.',
      'Reparto de puntos (2,5 cada uno) sin confirmar con los criterios oficiales.',
    ],
  },
  'mates-sociales': {
    minutes: 90,
    mode: 'mix',
    answer: 'texto',
    parts: [
      { label: 'Ejercicio 1 · Álgebra', points: 2.5, topics: ['Matrices y sistemas', 'Sistemas de ecuaciones', 'Programación lineal'] },
      { label: 'Ejercicio 2 · Análisis', points: 2.5, topics: ['Funciones y derivadas', 'Optimización'] },
      { label: 'Ejercicio 3 · Probabilidad', points: 2.5, topics: ['Probabilidad'] },
      { label: 'Ejercicio 4 · Estadística', points: 2.5, topics: ['Estadística', 'Probabilidad'] },
    ],
    review: ['En 2025 había 7 ejercicios y en 2026, 4: falta confirmar si se elige entre opciones.', 'Reparto de puntos sin confirmar.'],
  },
  fisica: {
    minutes: 90,
    mode: 'mix',
    answer: 'texto',
    parts: [
      { label: 'Bloque A · Gravitación', points: 2.5, topics: ['Campo gravitatorio'] },
      { label: 'Bloque B · Electromagnetismo', points: 2.5, topics: ['Campo eléctrico', 'Campo magnético e inducción'] },
      { label: 'Bloque C · Ondas y óptica', points: 2.5, topics: ['Ondas y vibraciones', 'Óptica'] },
      { label: 'Bloque D · Física moderna', points: 2.5, topics: ['Física cuántica', 'Física nuclear y relatividad'] },
    ],
    review: ['Cada bloque trae dos opciones en el mismo recorte: el alumno elige una.'],
  },
  quimica: {
    minutes: 90,
    mode: 'mix',
    answer: 'texto',
    parts: [
      { label: 'Pregunta 1 · Átomo y enlace', points: 2, topics: ['Estructura atómica', 'Enlace químico'] },
      { label: 'Pregunta 2 · Energía y electroquímica', points: 2, topics: ['Termoquímica y cinética', 'Electroquímica'] },
      { label: 'Pregunta 3 · Equilibrios', points: 2, topics: ['Equilibrio químico', 'Ácidos y bases'] },
      { label: 'Pregunta 4 · Química orgánica', points: 2, topics: ['Formulación', 'Química orgánica'] },
      { label: 'Pregunta 5 · Problema', points: 2, topics: ['Equilibrio químico', 'Ácidos y bases', 'Electroquímica'] },
    ],
    review: [
      'Las preguntas 1 a 4 tienen opción A y B; la 5 es única. El tema de cada pregunta varía entre convocatorias.',
      'Reparto de puntos (2 cada una) sin confirmar.',
    ],
  },
  biologia: {
    minutes: 90,
    mode: 'mix',
    answer: 'texto',
    parts: [
      { label: 'Ejercicio 1 · Biomoléculas', points: 2, topics: ['Biomoléculas'] },
      { label: 'Ejercicio 2 · Célula', points: 2, topics: ['Biología celular', 'Biología celular y molecular', 'Organización celular', 'Teoría celular'] },
      { label: 'Ejercicio 3 · Metabolismo', points: 2, topics: ['Metabolismo'] },
      { label: 'Ejercicio 4 · Genética', points: 2, topics: ['Genética'] },
      { label: 'Ejercicio 5 · Inmunología', points: 2, topics: ['Inmunología'] },
    ],
    review: ['Los temas de cada ejercicio cambian entre convocatorias (hay ejercicios con apartados 2.1, 2.2…).', 'Reparto de puntos sin confirmar.'],
  },
  tecnologia: {
    minutes: 90,
    mode: 'mix',
    answer: 'texto',
    parts: [
      { label: 'Ejercicio 1 · Materiales', points: 2.5, topics: ['Materiales'] },
      { label: 'Ejercicio 2 · Máquinas y sistemas', points: 2.5, topics: ['Máquinas térmicas', 'Máquinas y energía', 'Neumática e hidráulica', 'Estructuras y mecanismos'] },
      { label: 'Ejercicio 3 · Control y lógica', points: 2.5, topics: ['Control y automatización', 'Lógica digital'] },
      { label: 'Ejercicio 4 · Electricidad e informática', points: 2.5, topics: ['Electricidad y electrónica', 'Sistemas informáticos e inteligencia artificial'] },
    ],
    review: ['Falta confirmar si se elige entre opciones dentro de cada ejercicio.'],
  },
  empresa: {
    minutes: 90,
    mode: 'mix',
    answer: 'texto',
    parts: [
      { label: 'Problema 1', points: 2.5, number: /^Problema 1$/ },
      { label: 'Problema 2', points: 2.5, number: /^Problema 2$/ },
      { label: 'Cuestión del bloque A', points: 1, number: /^A\.\d$/ },
      { label: 'Cuestión del bloque B', points: 1, number: /^B\.\d$/ },
      { label: 'Cuestión del bloque C', points: 1, number: /^C\.\d$/ },
      { label: 'Cuestión del bloque D', points: 1, number: /^D\.\d$/ },
      { label: 'Cuestión del bloque E', points: 1, number: /^E\.\d$/ },
    ],
    review: ['Puntos de problemas y cuestiones y cuántas cuestiones se eligen en cada bloque, sin confirmar.'],
  },
  geografia: {
    minutes: 90,
    mode: 'mix',
    answer: 'texto',
    parts: [
      { label: 'Ejercicio 1', points: 2.5, number: /^Ejercicio 1$/, from: 2025 },
      { label: 'Ejercicio 2', points: 2.5, number: /^Ejercicio 2$/, from: 2025 },
      { label: 'Ejercicio 3', points: 2.5, number: /^Ejercicio 3(\.\d)?$/, from: 2025 },
      { label: 'Ejercicio 4 · Vocabulario', points: 2.5, number: /^(Ejercicio )?4(\.\d)?$|^Bloque [AB]$/, from: 2025 },
    ],
    review: ['Los ejercicios 3 y 4 tienen dos opciones (3.1 o 3.2, 4.1 o 4.2).', 'Reparto de puntos sin confirmar.'],
  },
  arte: {
    minutes: 90,
    mode: 'mix',
    answer: 'texto',
    parts: [
      { label: 'Comentario de una imagen', points: 2.5, number: /^Imagen [A-D]$/, from: 2025 },
      { label: 'Comentario de otra imagen', points: 2.5, number: /^Imagen [A-D]$/, from: 2025 },
      { label: 'Desarrollo de un tema', points: 2.5, number: /^Enunciado \d$/, from: 2025 },
      { label: 'Desarrollo de otro tema', points: 2.5, number: /^Enunciado \d$/, from: 2025 },
    ],
    review: ['El examen trae 4 imágenes y 3 enunciados: falta confirmar cuántos se eligen de cada y cuánto vale cada uno.'],
  },
  dibujo: {
    minutes: 90,
    mode: 'mix',
    answer: 'foto',
    parts: [
      { label: 'Lámina', points: 2.5, number: /^Lámina \d$/, from: 2025 },
      { label: 'Lámina', points: 2.5, number: /^Lámina \d$/, from: 2025 },
      { label: 'Lámina', points: 2.5, number: /^Lámina \d$/, from: 2025 },
      { label: 'Lámina', points: 2.5, number: /^Lámina \d$/, from: 2025 },
    ],
    review: ['El examen trae 4 o 6 láminas: falta confirmar cuántas se resuelven y cuánto vale cada una. La respuesta va en foto.'],
  },
  lengua: {
    minutes: 90,
    mode: 'exam',
    answer: 'texto',
    parts: [
      { label: 'Pregunta 1 · Comentario', points: 1.5, number: /^1$/ },
      { label: 'Pregunta 2 · Comentario', points: 1.5, number: /^2$/ },
      { label: 'Pregunta 3 · Argumentación', points: 2, number: /^3$/ },
      { label: 'Pregunta 4a · Sintaxis', points: 1, number: /^4a$/ },
      { label: 'Pregunta 4b · Léxico', points: 1, number: /^4b$/ },
      { label: 'Pregunta 5 · Literatura', points: 3, number: /^5a · opción 1 · 1$/ },
    ],
    review: [
      'Las preguntas 1 a 4 son sobre el mismo texto: van todas del mismo examen.',
      'La 4c no sale en todos los exámenes y la 5 tiene opciones (5a, 5b, opción 1 y 2): el simulacro pone solo la primera.',
      'Reparto de puntos sin confirmar con los criterios oficiales.',
    ],
  },
  ingles: {
    minutes: 90,
    mode: 'exam',
    answer: 'texto',
    parts: [
      { label: 'Comprensión lectora', points: 4, number: /^Comprensión lectora$/ },
      { label: 'Uso del inglés', points: 3, number: /^Uso del inglés y gramática$/ },
      { label: 'Expresión escrita', points: 3, number: /^Expresión escrita$/ },
    ],
    review: ['Reparto de puntos entre las tres partes sin confirmar.'],
  },
  filosofia: {
    minutes: 90,
    mode: 'exam',
    answer: 'texto',
    parts: [
      { label: 'Parte 1 · Comentario y disertación', points: 5, number: /^Página 1$/ },
      { label: 'Parte 2 · Comentario y disertación', points: 5, number: /^Página 2$/ },
    ],
    review: [
      'Los recortes son páginas enteras del examen: el alumno elige dentro de cada página.',
      'Tomás de Aquino está fuera del temario actual: sus exámenes no salen en simulacros.',
      'Reparto de puntos sin confirmar.',
    ],
  },
  historia: {
    minutes: 90,
    mode: 'exam',
    answer: 'texto',
    parts: [
      { label: 'Parte 1', points: 5, number: /^Página 1$/ },
      { label: 'Parte 2', points: 5, number: /^Página 2$/ },
    ],
    review: ['Los recortes son páginas enteras: el alumno elige las preguntas dentro de cada página.', 'Reparto de puntos sin confirmar.'],
  },
};

/** La estructura de una asignatura de la PAU, o null si no tiene (asignaturas de 1.º). */
export const examStructure = (subject: string): ExamStructure | null => EXAM_STRUCTURES[subject] ?? null;

/**
 * La estructura ajustada a los temas que ha elegido el alumno (los temas mandan): solo las partes
 * que tienen alguno de esos temas, y cada una con solo esos temas (si se queda con menos, su nombre
 * lo dice). Si ninguna parte los tiene, una parte con todos ellos. Sin temas, la de siempre.
 */
export function adaptStructure(structure: ExamStructure, topics: readonly string[]): ExamStructure {
  if (!topics.length) return structure;
  const parts: ExamPart[] = [];
  for (const part of structure.parts) {
    const own = part.topics ? part.topics.filter(topic => topics.includes(topic)) : [...topics];
    if (!own.length) continue;
    const narrowed = !!part.topics && own.length < part.topics.length;
    parts.push({ ...part, topics: own, label: narrowed ? `${part.label.split(' · ')[0]} · ${own.map(pauTopicName).join(' o ')}` : part.label });
  }
  if (!parts.length) parts.push({ label: 'Ejercicio', points: structure.parts[0]?.points ?? 10, topics: [...topics] });
  return { ...structure, parts };
}
