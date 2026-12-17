/**
 * Tipos de ejercicio dentro de cada tema (segundo nivel de «Qué cae más»): una lista cerrada por
 * asignatura y tema. La transcripción (src/lib/ai/transcribe-store.ts) clasifica cada ejercicio ya
 * transcrito con Gemma eligiendo de esta lista; nunca se inventa un tipo.
 *
 * Si cambia la lista de una asignatura, sus ejercicios se vuelven a clasificar solos (firma de la
 * lista en transcription_subjects.types_lists). Los temas tienen que llamarse igual que en
 * web/pau-data (un test lo comprueba). Puro y sin dependencias.
 */
import type { PauExercise } from './pau-model.ts';

/** Para Historia y Arte: los temas son épocas y el tipo es la clase de pregunta. */
const HISTORY_KINDS = ['Desarrollo de tema', 'Comentario de fuente', 'Preguntas breves'];
const ART_KINDS = ['Comentario de una obra', 'Desarrollo de tema', 'Preguntas breves'];
const PHILOSOPHY_KINDS = ['Tema e ideas del texto', 'Explicación de conceptos', 'Relación con otro autor o época', 'Valoración personal'];
const LITERATURE_KINDS = ['Poesía', 'Novela', 'Teatro'];

const each = (topics: string[], types: string[]) => Object.fromEntries(topics.map(topic => [topic, types]));

export const EXERCISE_TYPES: Record<string, Record<string, string[]>> = {
  matematicas: {
    'Límites y continuidad': ['Cálculo de límites', 'Continuidad con parámetros', "Regla de L'Hôpital", 'Bolzano, Rolle y valor medio'],
    'Derivadas y aplicaciones': [
      'Optimización',
      'Monotonía y extremos',
      'Curvatura e inflexión',
      'Recta tangente',
      'Asíntotas y representación',
      'Parámetros con condiciones',
    ],
    'Integrales y áreas': ['Por partes', 'Cambio de variable', 'Racionales', 'Inmediatas', 'Área entre curvas', 'Integral definida y Barrow', 'Primitiva con condiciones'],
    'Matrices y sistemas': ['Ecuaciones matriciales', 'Matriz inversa', 'Rango y determinantes', 'Discutir sistemas con parámetro', 'Plantear un sistema (problema)'],
    'Geometría espacial': ['Ecuaciones de rectas y planos', 'Posición relativa', 'Distancias', 'Ángulos', 'Proyecciones y simétricos', 'Áreas y volúmenes'],
    'Probabilidad y estadística': ['Probabilidad total y Bayes', 'Tablas de contingencia', 'Distribución binomial', 'Distribución normal'],
  },
  'mates-sociales': {
    Probabilidad: ['Probabilidad total y Bayes', 'Tablas de contingencia', 'Sucesos e independencia'],
    Estadística: ['Intervalo de confianza', 'Tamaño de la muestra y error', 'Distribución de la media muestral', 'Tipos de muestreo'],
    'Funciones y derivadas': ['Optimización', 'Monotonía y extremos', 'Continuidad y derivabilidad', 'Representación de funciones', 'Integrales y áreas'],
    Optimización: ['Programación lineal', 'Optimización de funciones'],
    'Matrices y sistemas': ['Ecuaciones matriciales', 'Operaciones con matrices', 'Matriz inversa', 'Plantear un sistema (problema)'],
    'Programación lineal': ['Región factible y vértices', 'Problema de máximos y mínimos'],
  },
  fisica: {
    'Campo gravitatorio': ['Satélites y órbitas', 'Energía y velocidad de escape', 'Campo y potencial de masas', 'Leyes de Kepler'],
    'Campo eléctrico': ['Campo y potencial de cargas', 'Trabajo y energía potencial', 'Cargas en movimiento', 'Teorema de Gauss'],
    'Campo magnético e inducción': ['Fuerza de Lorentz y trayectorias', 'Campo creado por corrientes', 'Fuerzas entre corrientes', 'Inducción (Faraday-Lenz)'],
    'Ondas y vibraciones': ['Movimiento armónico simple', 'Ecuación de una onda', 'Sonido e intensidad', 'Ondas estacionarias', 'Fenómenos ondulatorios'],
    Óptica: ['Lentes', 'Espejos', 'Refracción y reflexión total', 'El ojo e instrumentos ópticos'],
    'Física cuántica': ['Efecto fotoeléctrico', 'De Broglie', 'Principio de incertidumbre', 'Fotones y espectros'],
    'Física nuclear y relatividad': ['Desintegración radiactiva', 'Energía de enlace', 'Fisión y fusión', 'Relatividad especial'],
  },
  quimica: {
    'Estructura atómica': ['Configuración electrónica y números cuánticos', 'Propiedades periódicas'],
    'Enlace químico': ['Geometría e hibridación', 'Polaridad y fuerzas intermoleculares', 'Propiedades según el enlace', 'Energía reticular'],
    'Termoquímica y cinética': ['Ley de Hess y entalpías', 'Espontaneidad (Gibbs)', 'Velocidad de reacción'],
    'Equilibrio químico': ['Cálculo de Kc y Kp', 'Le Chatelier', 'Solubilidad y precipitación'],
    'Ácidos y bases': ['pH de ácidos y bases', 'Hidrólisis de sales', 'Valoraciones', 'Disoluciones reguladoras'],
    Electroquímica: ['Ajuste redox', 'Pilas y potenciales', 'Electrólisis'],
    'Química orgánica': ['Reacciones orgánicas', 'Isomería', 'Formulación orgánica'],
    Formulación: ['Inorgánica', 'Orgánica'],
  },
  biologia: {
    Biomoléculas: ['Glúcidos', 'Lípidos', 'Proteínas', 'Enzimas', 'Ácidos nucleicos', 'Agua y sales minerales'],
    'Biología celular': ['Orgánulos y estructuras', 'Membrana y transporte', 'Mitosis y meiosis', 'Procariotas y eucariotas'],
    'Biología celular y molecular': ['Replicación, transcripción y traducción', 'Mitosis y meiosis', 'Orgánulos y estructuras'],
    Metabolismo: ['Respiración celular', 'Fotosíntesis', 'Fermentaciones', 'Enzimas y regulación'],
    Genética: ['Herencia mendeliana', 'Herencia ligada al sexo', 'Mutaciones', 'Ingeniería genética'],
    Inmunología: ['Respuesta inmunitaria', 'Antígenos y anticuerpos', 'Vacunas y sueros', 'Alteraciones del sistema inmunitario'],
  },
  empresa: {
    'Finanzas e inversión': ['VAN y TIR', 'Plazo de recuperación', 'Ratios financieros', 'Balance y fondo de maniobra', 'Fuentes de financiación'],
    'Producción y costes': ['Umbral de rentabilidad', 'Productividad', 'Costes y beneficio', 'Fabricar o comprar', 'Inventarios'],
    Marketing: ['Marketing mix', 'Segmentación y mercado', 'Ciclo de vida del producto'],
    'Organización empresarial': ['Estructura organizativa', 'Funciones de la dirección', 'Recursos humanos'],
  },
  geografia: {
    'Geografía física': ['Relieve', 'Clima', 'Aguas', 'Vegetación y suelos'],
    'Población y ciudades': ['Población', 'Ciudad y urbanismo'],
    'Geografía económica': ['Sector primario', 'Industria', 'Servicios y turismo'],
  },
  historia: each(
    [
      'Restauración',
      'Construcción del Estado liberal',
      'Segunda República y Guerra Civil',
      'Borbones y siglo XVIII',
      'Crisis del Antiguo Régimen',
      'Al-Ándalus',
      'Franquismo',
      'Monarquía Hispánica',
      'Transición y democracia',
      'Edad Media',
      'Reyes Católicos',
    ],
    HISTORY_KINDS,
  ),
  arte: each(['Arte clásico', 'Renacimiento', 'Barroco', 'Siglos XVIII y XIX', 'Arte medieval', 'Arte contemporáneo'], ART_KINDS),
  filosofia: each(['Descartes', 'Kant', 'Platón', 'Aristóteles', 'Hannah Arendt', 'Locke', 'Nietzsche', 'Ortega y Gasset', 'Tomás de Aquino'], PHILOSOPHY_KINDS),
  lengua: {
    Sintaxis: ['Análisis de oración compuesta', 'Clases de oraciones', 'Funciones sintácticas'],
    'Morfología y léxico': ['Análisis morfológico', 'Formación de palabras', 'Categorías gramaticales', 'Relaciones de significado'],
    Literatura: LITERATURE_KINDS,
    'Comentario de texto': ['Tema y resumen', 'Estructura', 'Cohesión', 'Adecuación y modalidad'],
  },
  ingles: {
    gramatica: ['Voz pasiva', 'Estilo indirecto', 'Condicionales', 'Oraciones de relativo', 'Tiempos verbales', 'Otras transformaciones'],
    writing: ['Opinión', 'Narración', 'Carta o correo', 'Descripción'],
  },
  dibujo: {
    'Láminas de examen': ['Geometría plana y tangencias', 'Sistema diédrico', 'Sistema axonométrico', 'Normalización y vistas', 'Perspectiva cónica'],
  },
  tecnologia: {
    'Lógica digital': ['Simplificación (Karnaugh)', 'Tabla de verdad y puertas', 'Circuitos combinacionales'],
    Materiales: ['Ensayos de materiales', 'Diagramas de equilibrio', 'Propiedades y tratamientos'],
    'Máquinas térmicas': ['Motores de combustión', 'Ciclos y rendimiento', 'Frigoríficas y bomba de calor'],
    'Neumática e hidráulica': ['Circuitos neumáticos', 'Cálculo de cilindros', 'Hidráulica'],
    'Control y automatización': ['Diagramas de bloques', 'Sensores y actuadores'],
    'Electricidad y electrónica': ['Circuitos y potencia', 'Motores eléctricos'],
  },
};

export type ExerciseType = { topic: string; type: string };

/** Temas del ejercicio que tienen lista de tipos y aún no tienen tipo puesto a mano. */
export function typeTopics(subject: string, exercise: Pick<PauExercise, 'topics' | 'types'>): string[] {
  const lists = EXERCISE_TYPES[subject] ?? {};
  const typed = new Set((exercise.types ?? []).map(entry => entry.topic));
  return exercise.topics.filter(topic => lists[topic]?.length && !typed.has(topic));
}

/** Los tipos posibles de unos temas, en orden (se numeran desde 1 en las instrucciones). */
export function typeOptions(subject: string, topics: string[]): ExerciseType[] {
  const lists = EXERCISE_TYPES[subject] ?? {};
  return topics.flatMap(topic => (lists[topic] ?? []).map(type => ({ topic, type })));
}

/** Firma de las listas de una asignatura: si cambia, sus ejercicios se vuelven a clasificar. */
export function typeListSignature(subject: string): string | null {
  const lists = EXERCISE_TYPES[subject];
  if (!lists) return null;
  const text = JSON.stringify(lists);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Un ejercicio con los tipos de la clasificación: los puestos a mano mandan y los clasificados
 * completan los demás temas (solo de temas que tiene). El mismo objeto si no cambia nada.
 */
export function withTypes<T extends Pick<PauExercise, 'topics' | 'types'>>(exercise: T, types: readonly ExerciseType[] | null | undefined): T {
  if (!types?.length) return exercise;
  const own = exercise.types ?? [];
  const extra = types.filter(entry => exercise.topics.includes(entry.topic) && !own.some(mine => mine.topic === entry.topic));
  return extra.length ? { ...exercise, types: [...own, ...extra] } : exercise;
}

/** Sin tildes ni mayúsculas, para buscar un tipo en lo que escribe el alumno. */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * Los tipos que nombra el alumno en el texto libre de un simulacro o un plan («solo por partes y
 * cambio de variable»), de los temas elegidos (o de todos los de la asignatura si no ha elegido).
 */
export function typesFromNotes(subject: string, topics: readonly string[], notes: string): ExerciseType[] {
  const text = plain(notes);
  if (!text.trim()) return [];
  const lists = EXERCISE_TYPES[subject] ?? {};
  return typeOptions(subject, topics.length ? [...topics] : Object.keys(lists)).filter(option => text.includes(plain(option.type)));
}

/** Como mucho estos tipos por ejercicio (un ejercicio con apartados puede tener varios). */
export const MAX_TYPES = 3;

/**
 * La respuesta del modelo a un ejercicio («2, 5», «Tipos: 3», «0») a tipos de la lista. null si no
 * trae ningún número que valga (se vuelve a intentar); [] si dice 0 (no encaja ninguno).
 */
export function parseTypeAnswer(answer: string, options: ExerciseType[]): ExerciseType[] | null {
  const numbers = [...answer.matchAll(/\d+/g)].map(match => Number(match[0]));
  if (!numbers.length) return null;
  if (numbers.every(n => n === 0)) return [];
  const picked: ExerciseType[] = [];
  for (const n of numbers) {
    const option = options[n - 1];
    if (option && !picked.includes(option)) picked.push(option);
  }
  return picked.length ? picked.slice(0, MAX_TYPES) : null;
}
