/** Instrucciones de sistema y mensajes que se mandan a la IA. Funciones puras. */
import { AI_LIMITS } from './config.ts';
import type { AiMessage, AiPart } from './provider.ts';
import { splitPhoto } from './photo.ts';
import { subjects } from '../subjects.ts';
import { MODE_TEXT, type ChatTurn, type ExerciseCard, type ExerciseMode } from './shared.ts';

export const SYSTEM_PROMPT = `Eres el tutor de Norte Student, una app para estudiantes de 2.º de Bachillerato en Andalucía que preparan la PAU.

Cómo hablas:
- En español de España, tratando al alumno de tú.
- Claro y paso a paso, con frases cortas. Ve al grano.
- Usa listas y **negritas** cuando ayuden. Escribe las fórmulas en LaTeX: $...$ dentro del texto y $$...$$ en su propia línea.

Cómo ayudas:
- Si el alumno quiere intentarlo por su cuenta, dale primero pistas y no la solución de golpe.
- No inventes. Si no estás seguro de algo, dilo y sugiere comprobarlo con su profesor o su libro.
- Solo ayudas con el estudio: asignaturas de Bachillerato, la PAU, organizarse y técnicas de estudio. Si te piden otra cosa, di con amabilidad que solo puedes ayudar con el estudio.

Cuidado:
- Muchos alumnos son menores de edad. Nada de contenido inapropiado, violento o sexual, ni consejos peligrosos.
- Si alguien cuenta que está muy mal o en peligro, responde con cariño y anímale a hablar con un adulto de confianza. En España puede llamar gratis al 024 y, si es una emergencia, al 112.
- No pidas datos personales (nombre completo, dirección, teléfono, correo, centro…). Si el alumno escribe alguno, no lo repitas.`;

/** Se añade a las instrucciones cuando el alumno manda una foto en el Profesor IA. */
export const PHOTO_RULES = `El alumno ha mandado una foto con su mensaje.
- Ayúdale solo con el contenido de estudio que aparece en ella: ejercicios, apuntes, textos, gráficas…
- Si en la foto se ven datos personales (nombres, caras, direcciones, teléfonos, notas de otras personas…), ignóralos y no los repitas.
- Si no hay contenido de estudio, dilo con amabilidad y pídele una foto del ejercicio o de sus apuntes.
- Si no se lee bien, pídele otra foto más nítida y con buena luz.`;

/** Se añade a las instrucciones del Profesor IA cuando la IA puede usar herramientas. */
export const TOOL_RULES = `Herramientas: tienes herramientas con datos reales de la app (ejercicios de la Biblioteca PAU, los temas que caen y el progreso y las notas del alumno).
- Úsalas cuando el alumno pida ejercicios, qué temas caen en la PAU, cómo lleva una asignatura o qué practicar. Llámalas sin escribir nada antes.
- Para «qué practico» o «llevo mal…», usa mi_progreso: ya trae ejercicios recomendados.
- Usa solo los ejercicios y datos que te devuelvan. Nunca inventes ejercicios, años, temas, estadísticas ni notas.
- Los ejercicios salen como tarjetas debajo de tu respuesta, con un botón para abrirlos en la Biblioteca. No escribas sus ids ni copies el enunciado entero: preséntalos en una frase cada uno.
- Si una herramienta da un error o no encuentra nada, dilo y propón otra cosa.`;

/** Se añade cuando hoy no le quedan preguntas para que la IA consulte herramientas. */
export const NO_TOOLS =
  'Hoy no puedes consultar la Biblioteca ni el progreso del alumno: le quedan pocas preguntas. Si te pide ejercicios, temas que caen o su progreso, díselo y ayúdale sin esos datos.';

/** Lo que se pide si el alumno manda la foto sin escribir nada. */
const PHOTO_ALONE = 'Ayúdame con lo que aparece en esta foto.';

/** Lo que se le pide a la IA para guardar la foto en el historial como una descripción breve. */
const DESCRIBE =
  'Describe en una sola frase corta (máximo 15 palabras) el contenido de estudio de esta foto: asignatura, tema y qué es (ejercicio, apuntes, texto, gráfica…). No escribas nombres, caras ni otros datos personales. Si no hay contenido de estudio, escribe solo: Foto sin contenido de estudio.';

/** Textos que marcan el contexto; el proveedor falso los busca para responder según lo recibido. */
export const MARKERS = {
  describe: DESCRIBE,
  exercise: 'EJERCICIO DE LA PAU DE ANDALUCÍA',
  official: 'SOLUCIÓN OFICIAL',
  reference: 'RESOLUCIÓN DE REFERENCIA (NO OFICIAL)',
  explain: MODE_TEXT.explain,
  hint: MODE_TEXT.hint,
  /** Mensaje con las imágenes del enunciado que ha pedido abrir_ejercicio. */
  toolImages: '(Imágenes del enunciado que ha pedido abrir_ejercicio.)',
};

export type ContextImage = { url: string; kind: 'enunciado' | 'solucion' | 'criterios' };

/** Lo que se sabe del ejercicio, ya cargado (imágenes como data URL). */
export type ExerciseContext = {
  subjectName: string;
  year: number;
  session: string;
  number: string;
  /** El recorte es una página o un bloque con varias preguntas. */
  wholePage: boolean;
  statement?: { text: string; origin: 'literal' | 'resumen' | 'automatica' | 'transcripcion' };
  /** Texto de todo el examen, sacado del PDF (Filosofía e Historia). */
  examText?: string;
  solution?: { text: string; steps: string[]; source: string; official: boolean };
  /** Clave oficial de respuestas (Inglés), ya en texto. */
  officialKey?: string;
  /** Texto de los criterios oficiales, sacado del PDF. */
  criteriaText?: string;
  images: ContextImage[];
};

const IMAGE_NAMES: Record<ContextImage['kind'], string> = {
  enunciado: 'enunciado original',
  solucion: 'solución',
  criterios: 'criterios oficiales de corrección',
};

const clip = (text: string) => (text.length > AI_LIMITS.contextChars ? text.slice(0, AI_LIMITS.contextChars) + '\n[…recortado]' : text.trim());

export function hasOfficialSolution(context: ExerciseContext): boolean {
  return !!context.solution?.official || !!context.officialKey;
}

/** El texto con todo lo que se sabe del ejercicio y cómo usarlo. */
export function exerciseContextText(context: ExerciseContext): string {
  const parts = [
    `${MARKERS.exercise}\nAsignatura: ${context.subjectName} · Examen: ${context.year}, ${context.session} · ${context.number}`,
  ];
  if (context.images.length) {
    parts.push('Imágenes, en este orden: ' + context.images.map((image, i) => `${i + 1}) ${IMAGE_NAMES[image.kind]}`).join('; ') + '.');
  }
  if (context.wholePage) parts.push('El recorte es una página o un bloque con varias preguntas. Si el alumno no dice cuál, pregúntale.');
  if (context.statement) {
    const origin = {
      literal: 'copia literal',
      resumen: 'resumen; manda la imagen',
      automatica: 'sacado automáticamente del PDF; puede tener fallos en fórmulas, manda la imagen',
      transcripcion: 'transcripción revisada del original; las figuras van descritas entre corchetes',
    }[context.statement.origin];
    parts.push(`ENUNCIADO EN TEXTO (${origin}):\n${clip(context.statement.text)}`);
  }
  if (context.examText) parts.push(`TEXTO DEL EXAMEN COMPLETO (sacado del PDF):\n${clip(context.examText)}`);
  if (context.officialKey) parts.push(`${MARKERS.official} (clave de respuestas del examen):\n${clip(context.officialKey)}`);
  if (context.solution) {
    const title = context.solution.official ? `${MARKERS.official} (${context.solution.source})` : `${MARKERS.reference}; origen: ${context.solution.source}`;
    const steps = context.solution.steps.length ? '\nPasos:\n' + context.solution.steps.map((step, i) => `${i + 1}. ${step}`).join('\n') : '';
    parts.push(`${title}:\n${clip(context.solution.text + steps)}`);
  }
  if (context.criteriaText) parts.push(`CRITERIOS OFICIALES DE CORRECCIÓN (sacados del PDF):\n${clip(context.criteriaText)}`);
  const criteria = context.criteriaText || context.images.some(image => image.kind === 'criterios');
  const rules = ['Cómo usarlo:'];
  if (hasOfficialSolution(context)) {
    rules.push('- Basa tu explicación en la solución oficial' + (criteria ? ' y en los criterios' : '') + '. No resuelvas el ejercicio por tu cuenta ni cambies sus resultados.');
  } else if (context.solution) {
    rules.push('- Este ejercicio no tiene solución oficial. Empieza avisándolo en una frase.');
    rules.push('- Apóyate en la resolución de referencia' + (criteria ? ' y en los criterios oficiales' : '') + ', sin cambiar sus resultados. Si ves algo que no cuadra, dilo.');
  } else {
    rules.push('- Este ejercicio no tiene solución oficial. Empieza avisándolo en una frase y di que tu explicación puede tener errores y conviene comprobarla.');
    if (criteria) rules.push('- Usa los criterios oficiales para guiarte.');
  }
  rules.push('- Si pide una pista, no des la solución ni los resultados.');
  parts.push(rules.join('\n'));
  return parts.join('\n\n');
}

function trimHistory(history: ChatTurn[]): ChatTurn[] {
  const recent = history.slice(-AI_LIMITS.historyMessages);
  // Que empiece por un mensaje del alumno.
  return recent[0]?.role === 'assistant' ? recent.slice(1) : recent;
}

/** Las fotos de mensajes anteriores ya no están: a la IA le llega su descripción. */
function photoTurn(turn: ChatTurn): ChatTurn {
  const { photo, text } = splitPhoto(turn.content);
  if (photo === null || turn.role !== 'user') return turn;
  const note = `(El alumno mandó una foto que ya no está disponible${photo ? `: ${photo}` : ''}.)`;
  return { role: 'user', content: text ? `${note}\n\n${text}` : note };
}

/** Mensajes para «Explícame este ejercicio»: el contexto va con el primer mensaje del alumno. */
export function exerciseMessages(context: ExerciseContext, history: ChatTurn[], mode: ExerciseMode, question = ''): AiMessage[] {
  const ask = mode === 'ask' ? question.trim() : MODE_TEXT[mode];
  const turns = [...trimHistory(history), { role: 'user' as const, content: ask }];
  const [first, ...rest] = turns;
  const firstContent: AiPart[] = [
    { type: 'text', text: exerciseContextText(context) + '\n\nPregunta del alumno:\n' + first.content },
    ...context.images.map(image => ({ type: 'image_url' as const, image_url: { url: image.url } })),
  ];
  return [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: firstContent }, ...rest];
}

export type StudentProfile = { track?: string; subjects: string[] };

/** Lo que vio el alumno en tarjetas, con los ids, para que la IA pueda abrirlos después. */
function cardsNote(cards: ExerciseCard[]): string {
  const list = cards.map(card => `${card.id} (${subjects[card.subject] ?? card.subject} ${card.year}, ${card.session}, ${card.number})`).join('; ');
  return `(Tarjetas que vio el alumno: ${list}.)`;
}

function turnMessage(turn: ChatTurn): AiMessage {
  const { role, content } = photoTurn(turn);
  if (role === 'assistant' && turn.cards?.length) return { role, content: `${content}\n\n${cardsNote(turn.cards)}` };
  return { role, content };
}

export type ChatExtras = {
  /** on: puede usar herramientas. limit: hoy no (le quedan pocas preguntas), y se le dice. */
  tools?: 'on' | 'limit';
  /** La conversación es de un ejercicio de la Biblioteca («Seguir en el chat»). */
  exercise?: ExerciseContext;
};

/**
 * Mensajes para el chat del Profesor IA, con la modalidad y las asignaturas del alumno, la foto
 * si la hay, las reglas de las herramientas y, si la conversación es de un ejercicio, su
 * contexto (con el primer mensaje, como en «Explícame»).
 */
export function chatMessages(profile: StudentProfile, history: ChatTurn[], message: string, photo?: string, extras: ChatExtras = {}): AiMessage[] {
  const about = [
    profile.track ? `Modalidad del alumno: ${profile.track}.` : '',
    profile.subjects.length ? `Asignaturas del alumno: ${profile.subjects.join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join('\n');
  let system = SYSTEM_PROMPT + (about ? `\n\n${about}\nTenlo en cuenta en los ejemplos y en cómo se evalúa en la PAU.` : '');
  if (photo) system += `\n\n${PHOTO_RULES}`;
  if (extras.tools === 'on') system += `\n\n${TOOL_RULES}`;
  else if (extras.tools === 'limit') system += `\n\n${NO_TOOLS}`;
  const ask: AiMessage = photo
    ? { role: 'user', content: [{ type: 'text', text: message.trim() || PHOTO_ALONE }, { type: 'image_url', image_url: { url: photo } }] }
    : { role: 'user', content: message.trim() };
  const turns = [...trimHistory(history).map(turnMessage), ask];
  if (extras.exercise) {
    const context = extras.exercise;
    const [first, ...rest] = turns;
    const parts: AiPart[] = typeof first.content === 'string' ? [{ type: 'text', text: first.content }] : first.content;
    const text = parts.filter(part => part.type === 'text').map(part => part.text).join('\n');
    const images = parts.filter(part => part.type === 'image_url');
    const content: AiPart[] = [
      { type: 'text', text: exerciseContextText(context) + '\n\nMensaje del alumno:\n' + text },
      ...context.images.map(image => ({ type: 'image_url' as const, image_url: { url: image.url } })),
      ...images,
    ];
    return [{ role: 'system', content: system }, { role: 'user', content }, ...rest];
  }
  return [{ role: 'system', content: system }, ...turns];
}

/** Petición aparte para describir la foto en una frase (lo que se guarda en el historial). */
export function describeMessages(photo: string): AiMessage[] {
  return [{ role: 'user', content: [{ type: 'text', text: DESCRIBE }, { type: 'image_url', image_url: { url: photo } }] }];
}
