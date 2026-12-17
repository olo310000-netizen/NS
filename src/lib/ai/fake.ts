/**
 * Proveedor falso: respuestas fijas, para los tests y para wrangler dev en local (la IA
 * real necesita una cuenta de Cloudflare). Las respuestas dependen de lo que recibe (modo,
 * solución oficial o no, imágenes), así sirve también para comprobar el contexto.
 * Con herramientas, hace como el modelo: si la pregunta pide ejercicios, temas o progreso,
 * pide la herramienta; cuando le llegan los resultados, responde con esos datos.
 * Si el mensaje del alumno contiene «#fallo», falla sin responder nada.
 * Voz: el audio «dice» FAKE_TRANSCRIPT; si es muy corto, nada; y si lleva «#dicho:» dentro,
 * lo que va detrás (para los tests). La lista de la Agenda la saca con reglas sencillas.
 */
import type { AiCompletion, AiEvent, AiMessage, AiProvider, AiRequest, SpeechRequest, SpeechResult } from './provider.ts';
import { MARKERS } from './prompts.ts';
import { VOICE_MARKER } from './voice.ts';
import { STUDY_MARKERS } from './study.ts';

const textOf = (message: AiMessage | undefined) =>
  !message ? '' : typeof message.content === 'string' ? message.content : message.content.map(part => (part.type === 'text' ? part.text : '')).join('\n');

/** El último mensaje que escribió el alumno (no el de las imágenes de una herramienta). */
function lastQuestion(messages: AiMessage[]): AiMessage | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message.role === 'user' && !textOf(message).startsWith(MARKERS.toolImages)) return message;
  }
  return undefined;
}

const SUBJECTS: [RegExp, string][] = [
  [/matem[aá]ticas aplicadas|ccss|sociales/i, 'mates-sociales'],
  [/biolog/i, 'biologia'],
  [/qu[ií]mic/i, 'quimica'],
  [/f[ií]sic/i, 'fisica'],
  [/ingl[eé]s/i, 'ingles'],
  [/filosof/i, 'filosofia'],
  [/historia del arte|\barte\b/i, 'arte'],
  [/historia/i, 'historia'],
  [/lengua/i, 'lengua'],
  [/geograf/i, 'geografia'],
  [/dibujo/i, 'dibujo'],
  [/empresa/i, 'empresa'],
  [/tecnolog/i, 'tecnologia'],
  [/matem|integral|deriva|matri|l[ií]mite/i, 'matematicas'],
];
const subjectIn = (text: string) => SUBJECTS.find(([pattern]) => pattern.test(text))?.[1] ?? 'matematicas';

/** La herramienta que pediría el modelo para esta pregunta, o null. */
export function fakeToolCall(question: string): { name: string; arguments: string } | null {
  const id = /\b((?:[a-z]+-)+\d{4}-[\w-]+)/.exec(question)?.[1];
  if (id) return { name: 'abrir_ejercicio', arguments: JSON.stringify({ id }) };
  if (/\btemas?\b.*\b(caen|salen|m[aá]s|frecuentes)/i.test(question))
    return { name: 'temas_frecuentes', arguments: JSON.stringify({ asignatura: subjectIn(question) }) };
  if (/llevo mal|flojo|qu[eé] practico|mi progreso|c[oó]mo voy/i.test(question))
    return { name: 'mi_progreso', arguments: JSON.stringify({ asignatura: subjectIn(question) }) };
  if (/ejercicio|practicar/i.test(question)) {
    const topic = /\bde ([\p{L} ]+?)(?:[?.!,]|$)/iu.exec(question)?.[1]?.trim();
    return { name: 'buscar_ejercicios', arguments: JSON.stringify({ asignatura: subjectIn(question), ...(topic ? { tema: topic } : {}) }) };
  }
  return null;
}

type Item = { numero: string; anio: number; convocatoria: string };
const list = (items: Item[]) => items.map(item => `- **${item.numero}** · ${item.anio}, ${item.convocatoria}`).join('\n');

/** Respuesta con los resultados de las herramientas (lo que haría el modelo con esos datos). */
function toolAnswer(results: string[]): string {
  const parts = results.map(result => {
    let data: Record<string, any>;
    try {
      data = JSON.parse(result);
    } catch {
      return 'No he podido leer el resultado.';
    }
    if (data.error) return `No he podido consultarlo: ${data.error}`;
    if (Array.isArray(data.temas)) {
      const top = data.temas.slice(0, 3).map((t: { tema: string; examenes: number }, i: number) => `${i + 1}. **${t.tema}**: en ${t.examenes} exámenes.`);
      return `Lo que más cae en **${data.asignatura}** (${data.examenes} exámenes, ${data.anios}):\n\n${top.join('\n')}`;
    }
    if (Array.isArray(data.para_practicar)) {
      const weak = data.temas_flojos?.[0];
      return (
        `En **${data.asignatura}** has hecho ${data.hechos} ejercicios y tienes ${data.a_repetir} para repetir.` +
        (weak ? ` Tu punto flojo: **${weak.tema}** (${weak.motivo}).` : '') +
        `\n\nTe propongo estos:\n\n${list(data.para_practicar)}`
      );
    }
    if (Array.isArray(data.ejercicios)) {
      if (!data.ejercicios.length) return `No he encontrado ejercicios así. ${data.aviso ?? ''}`.trim();
      const topics = data.temas_encontrados?.length ? ` (${data.temas_encontrados.join(', ')})` : '';
      return `He encontrado **${data.total}** ejercicios en ${data.asignatura}${topics}. Te dejo estos para practicar:\n\n${list(data.ejercicios)}`;
    }
    if (data.numero) return `Es el **${data.numero}** de ${data.asignatura} (${data.anio}, ${data.convocatoria}). Enunciado: ${data.enunciado}`;
    return 'Ya tengo los datos.';
  });
  return parts.join('\n\n');
}

const NOTE = '\n\n_Respuesta de prueba: en local la IA no está conectada._';

/** Lo que «se oye» en cualquier audio de prueba. */
export const FAKE_TRANSCRIPT = 'Mañana tengo examen de Química a las nueve y el jueves tengo que entregar el trabajo de Biología.';
/** Un audio más corto que esto es silencio: no se entiende nada. */
export const FAKE_SILENCE_BYTES = 3000;

export function fakeTranscribe(request: SpeechRequest): SpeechResult {
  let binary: string;
  try {
    binary = atob(request.audio);
  } catch {
    return { text: '', seconds: 0 };
  }
  const seconds = Math.max(1, Math.round(binary.length / 4000));
  const marker = binary.indexOf('#dicho:');
  if (marker >= 0) {
    const bytes = Uint8Array.from(binary.slice(marker + 7), char => char.charCodeAt(0));
    return { text: new TextDecoder().decode(bytes).trim(), seconds };
  }
  return { text: binary.length < FAKE_SILENCE_BYTES ? '' : FAKE_TRANSCRIPT, seconds };
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/** La lista de la Agenda a partir de lo dicho, con reglas sencillas (lo que haría el modelo). */
function fakeVoiceAnswer(request: AiRequest): string {
  const system = textOf(request.messages[0]);
  const said = /«([\s\S]*)»/.exec(textOf(request.messages.at(-1)))?.[1] ?? '';
  const subjects = [...system.matchAll(/^- ([\w-]+): (.+)$/gm)].map(([, id, name]) => ({ id, name }));
  const pieces = said.split(/(?<=[.;])\s+|,?\s+y\s+(?=(?:el|la|mañana|pasado|hoy|tengo|hay|para)\b)/i).filter(piece => piece.trim());
  const elementos = pieces.flatMap(piece => {
    const text = plain(piece);
    const exam = /examen|control|prueba|parcial|recuperacion/.test(text);
    if (!exam && !/entregar|hacer|estudiar|repasar|trabajo|deberes|tarea|ejercicios|leer/.test(text)) return [];
    const subject = subjects.find(s => text.includes(plain(s.name).split(/[ ,]/)[0]) || text.includes(s.id));
    const what = piece
      .replace(/\b(pasado mañana|mañana|hoy)\b/gi, '')
      .replace(/\b(el|este|el próximo) (lunes|martes|miércoles|jueves|viernes|sábado|domingo)\b/gi, '')
      .replace(/\bel (día )?\d{1,2}( de \w+)?\b/gi, '')
      .replace(/\ba las? [^,.]*$/i, '')
      .replace(/\b(tengo que|tengo|hay que|hay)\b/gi, '')
      .replace(/[.,;]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return [{ tipo: exam ? 'examen' : 'tarea', titulo: what, asignatura: subject?.id ?? null, cuando: piece, fecha: null, hora: null }];
  });
  return JSON.stringify({ elementos });
}

/** Lo que contesta cuando se le pide describir una foto. */
export const FAKE_DESCRIPTION = 'Ejercicio de derivadas de una función racional';

/** Cuántas imágenes llevan los mensajes. */
const imageCount = (messages: AiMessage[]) =>
  messages.reduce((n, m) => n + (typeof m.content === 'string' ? 0 : m.content.filter(part => part.type === 'image_url').length), 0);

/** Plan de estudio: una sesión por día disponible, con los temas por turnos. */
function fakePlan(request: AiRequest): string {
  const system = textOf(request.messages[0]);
  const days = [...(/Días disponibles \(AAAA-MM-DD\): ([^\n]+)/.exec(system)?.[1] ?? '').matchAll(/\d{4}-\d{2}-\d{2}/g)].map(m => m[0]);
  const minutes = Number(/Como mucho (\d+) minutos/.exec(system)?.[1] ?? 60);
  const topics = [...(/Temas:\n((?:- .+\n?)+)/.exec(system)?.[1] ?? '').matchAll(/^- (.+)$/gm)].map(m => m[1]);
  const asked = textOf(request.messages.at(-1));
  const changed = asked.includes('Cambios que pide');
  // «#temas:A|B», «#minutos:N» y «#descanso:0,6» en los cambios: los ajustes que devuelve.
  const ajustes: Record<string, unknown> = {};
  const temas = /#temas:([^#»]+)/.exec(asked)?.[1];
  if (temas) ajustes.temas = temas.split('|').map(t => t.trim());
  const minutos = /#minutos:(\d+)/.exec(asked)?.[1];
  if (minutos) ajustes.minutos = Number(minutos);
  const descanso = /#descanso:([\d,]+)/.exec(asked)?.[1];
  if (descanso) ajustes.descanso = descanso.split(',').map(Number);
  // «#eco» en el texto libre del alumno: lo pone en los títulos (para ver que le llega).
  const notes = /Lo que pide el alumno[^«]*«([^»]*#eco[^»]*)»/.exec(system)?.[1];
  const sesiones = days.map((fecha, i) => {
    const last = i === days.length - 1;
    const tema = last ? '' : (topics[Math.floor(i / 2) % Math.max(1, topics.length)] ?? '');
    const tipo = last ? 'repaso' : i % 2 ? 'ejercicios' : 'teoria';
    const titulo = last
      ? 'Repaso general'
      : `${tipo === 'teoria' ? 'Teoría' : 'Ejercicios'}${tema ? ': ' + tema : ''}${changed ? ' (cambiado)' : ''}${notes ? ' · ' + notes : ''}`;
    return { fecha, tipo, tema, titulo, minutos: Number(minutos ?? minutes) };
  });
  return JSON.stringify(changed ? { sesiones, ajustes } : { sesiones });
}

/** Simulacro generado: tantos ejercicios como pide, con fórmulas. */
function fakeGenerated(request: AiRequest): string {
  const count = Number(/Escribe exactamente (\d+) ejercicios/.exec(textOf(request.messages[0]))?.[1] ?? 1);
  const ejercicios = Array.from({ length: count }, (_, i) => ({
    tema: 'Derivadas y aplicaciones',
    enunciado: `Ejercicio ${i + 1}. Sea $f(x) = x^3 - 3x + ${i + 1}$.\n\na) Calcula sus extremos relativos. (1 punto)\n\nb) Halla la recta tangente en $x = 0$. (1,5 puntos)`,
    solucion: "a) $f'(x) = 3x^2 - 3 = 0 \\Rightarrow x = \\pm 1$. Mínimo en $x = 1$ y máximo en $x = -1$.\n\nb) $y = -3x + " + (i + 1) + '$.',
    criterios: 'a) 1 punto: derivada (0,5) y clasificación (0,5). b) 1,5 puntos.',
  }));
  return JSON.stringify({ ejercicios });
}

/** Corrección: la mitad de los puntos; con «#perfecto» en la respuesta, todos. */
function fakeCorrection(request: AiRequest): string {
  const points = Number(/vale ([\d,]+) puntos/.exec(textOf(request.messages[0]))?.[1]?.replace(',', '.') ?? 2.5);
  const answer = request.messages.map(textOf).join('\n');
  const perfect = answer.includes('#perfecto');
  const photo = imageCount(request.messages);
  return JSON.stringify({
    nota: perfect ? points : Math.round((points / 2) * 10) / 10,
    bien: perfect ? 'Todo el planteamiento y los cálculos.' : 'El planteamiento del apartado a) es correcto.',
    falla: perfect ? '' : 'En el apartado b) falta justificar el resultado' + (photo ? ' (he leído tu foto)' : '') + '.',
    consejo: 'Repasa la regla de la cadena.',
  });
}

/**
 * Hoja entera: corrige todos los ejercicios de la lista con la mitad de los puntos. «SIN<n>» en
 * una de las fotos del alumno quiere decir que el ejercicio n no está en la hoja.
 */
function fakeSheet(request: AiRequest): string {
  const list = /Ejercicios que tienes que corregir: ([^\n]+?)\. Para/.exec(textOf(request.messages[0]))?.[1] ?? '';
  const items = [...list.matchAll(/(\d+) \(([\d,]+) puntos\)/g)].map(m => ({ number: Number(m[1]), points: Number(m[2].replace(',', '.')) }));
  const parts = request.messages.flatMap(m => (typeof m.content === 'string' ? [] : m.content));
  const from = parts.findIndex(part => part.type === 'text' && part.text.startsWith('FOTOS DE LA HOJA'));
  const photos = parts.slice(from + 1).flatMap(part => (part.type === 'image_url' ? [part.image_url.url] : []));
  const absent = new Set(photos.flatMap(url => [...url.matchAll(/SIN(\d)/g)].map(m => Number(m[1]))));
  const ejercicios = items.map(({ number, points }) =>
    absent.has(number)
      ? { numero: number, encontrada: false, leido: '', nota: 0, bien: '', falla: '', consejo: '' }
      : {
          numero: number,
          encontrada: true,
          leido: `Planteamiento del ejercicio ${number} y un resultado.`,
          nota: Math.round((points / 2) * 10) / 10,
          bien: 'El planteamiento es correcto.',
          falla: 'Falta justificar el último paso (lo he leído en tu hoja).',
          consejo: 'Repasa cómo justificar cada paso.',
        },
  );
  return JSON.stringify({ ejercicios });
}

export function fakeAnswer(request: AiRequest): string {
  const first = textOf(request.messages[0]);
  if (first.startsWith(STUDY_MARKERS.sheet)) return fakeSheet(request);
  if (first.startsWith(STUDY_MARKERS.plan)) return fakePlan(request);
  if (first.startsWith(STUDY_MARKERS.generate)) return fakeGenerated(request);
  if (first.startsWith(STUDY_MARKERS.correct)) return fakeCorrection(request);
  if (textOf(request.messages[0]).startsWith(VOICE_MARKER)) return fakeVoiceAnswer(request);
  const all = request.messages.map(textOf).join('\n');
  const last = textOf(lastQuestion(request.messages));
  const images = imageCount(request.messages);
  const seen = `\n\n_He recibido ${images} ${images === 1 ? 'imagen' : 'imágenes'}._`;
  if (last.includes(MARKERS.describe)) return FAKE_DESCRIPTION + '.';
  // Resultados de herramientas después de la última pregunta: se responde con ellos.
  const asked = request.messages.lastIndexOf(lastQuestion(request.messages)!);
  const results = request.messages.slice(asked + 1).flatMap(m => (m.role === 'tool' ? [m.content] : []));
  if (results.length) return toolAnswer(results) + (images ? seen : '') + NOTE;
  if (!all.includes(MARKERS.exercise)) {
    const profile = /Asignaturas del alumno: ([^\n.]+)/.exec(all)?.[1];
    return (
      `Sobre tu pregunta, «${last.trim().slice(0, 80)}»:\n\n` +
      '1. **Primero**, separa lo que sabes de lo que te piden.\n' +
      '2. **Después**, aplica la idea clave. Por ejemplo, el teorema de Pitágoras: $a^2 + b^2 = c^2$.\n' +
      '3. **Por último**, repasa el resultado:\n\n$$c = \\sqrt{a^2 + b^2}$$' +
      (profile ? `\n\nTengo en cuenta tus asignaturas: ${profile}.` : '') +
      (images ? seen : '') +
      NOTE
    );
  }
  const official = all.includes(MARKERS.official);
  const reference = all.includes(MARKERS.reference);
  const opening = official
    ? 'Me baso en la **solución oficial**.'
    : reference
      ? 'Este ejercicio **no tiene solución oficial**: me apoyo en una resolución de referencia.'
      : 'Este ejercicio **no tiene solución oficial** ni de referencia: comprueba lo que te diga.';
  if (last.includes(MARKERS.hint)) {
    return `${opening}\n\n**Pista:** fíjate en qué te piden exactamente y en qué datos te dan. ¿Qué fórmula los relaciona? Inténtalo y cuéntame qué te sale.${seen}${NOTE}`;
  }
  if (last.includes(MARKERS.explain)) {
    return (
      `${opening}\n\n` +
      '1. **Lee el enunciado** y apunta los datos.\n' +
      '2. **Plantea** el cálculo. Por ejemplo, si $f(x) = \\dfrac{\\cos x}{2 + \\cos x}$:\n\n' +
      "$$f'(x) = \\frac{-2\\,\\operatorname{sen} x}{(2 + \\cos x)^2}$$\n\n" +
      '3. **Comprueba** el resultado con los criterios de corrección.' +
      seen +
      NOTE
    );
  }
  return `Sobre tu duda, «${last.trim().slice(0, 80)}»: vuelve al paso 2 y revisa el signo de cada término.${NOTE}`;
}

export function fakeProvider({ delayMs = 0 }: { delayMs?: number } = {}): AiProvider {
  return {
    name: 'fake',
    async transcribe(request: SpeechRequest): Promise<SpeechResult> {
      if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs * 20));
      return fakeTranscribe(request);
    },
    async complete(request: AiRequest): Promise<AiCompletion> {
      if (textOf(lastQuestion(request.messages)).includes('#fallo')) throw new Error('Fallo de prueba');
      if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs * 4));
      const answer = fakeAnswer(request);
      // Como Gemma: cada imagen cuenta unos 280 tokens de entrada.
      const prompt = Math.ceil(request.messages.map(textOf).join('').length / 4) + 280 * imageCount(request.messages);
      return { text: answer, usage: { promptTokens: prompt, completionTokens: Math.ceil(answer.length / 4) }, cut: false };
    },
    async *stream(request: AiRequest): AsyncGenerator<AiEvent> {
      const question = lastQuestion(request.messages);
      const last = textOf(question);
      if (last.includes('#fallo')) throw new Error('Fallo de prueba');
      const prompt = request.messages.map(textOf).join('').length;
      const pending = question === request.messages.at(-1);
      const call = request.tools?.length && pending ? fakeToolCall(last) : null;
      if (call) {
        if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs * 8));
        yield { type: 'tool_call', call: { id: 'call_' + crypto.randomUUID().slice(0, 8), ...call } };
        yield { type: 'usage', usage: { promptTokens: Math.ceil(prompt / 4), completionTokens: 20 } };
        return;
      }
      const answer = fakeAnswer(request);
      const pieces = answer.match(/\S+\s*|\s+/g) ?? [];
      for (let i = 0; i < pieces.length; i += 3) {
        if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs));
        yield { type: 'text', text: pieces.slice(i, i + 3).join('') };
      }
      yield { type: 'usage', usage: { promptTokens: Math.ceil(prompt / 4), completionTokens: Math.ceil(answer.length / 4) } };
    },
  };
}
