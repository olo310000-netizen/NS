/**
 * Proveedor falso: respuestas fijas, para los tests y para wrangler dev en local (la IA
 * real necesita una cuenta de Cloudflare). Las respuestas dependen de lo que recibe (modo,
 * solución oficial o no, imágenes), así sirve también para comprobar el contexto.
 * Si el mensaje del alumno contiene «#fallo», falla sin responder nada.
 */
import type { AiEvent, AiMessage, AiProvider, AiRequest } from './provider.ts';
import { MARKERS } from './prompts.ts';

const textOf = (message: AiMessage | undefined) =>
  !message ? '' : typeof message.content === 'string' ? message.content : message.content.map(part => (part.type === 'text' ? part.text : '')).join('\n');

const NOTE = '\n\n_Respuesta de prueba: en local la IA no está conectada._';

/** Lo que contesta cuando se le pide describir una foto. */
export const FAKE_DESCRIPTION = 'Ejercicio de derivadas de una función racional';

export function fakeAnswer(request: AiRequest): string {
  const all = request.messages.map(textOf).join('\n');
  const last = textOf([...request.messages].reverse().find(message => message.role === 'user'));
  const images = request.messages.reduce((n, m) => n + (typeof m.content === 'string' ? 0 : m.content.filter(part => part.type === 'image_url').length), 0);
  const seen = `\n\n_He recibido ${images} ${images === 1 ? 'imagen' : 'imágenes'}._`;
  if (last.includes(MARKERS.describe)) return FAKE_DESCRIPTION + '.';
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
      '$$f\'(x) = \\frac{-2\\,\\operatorname{sen} x}{(2 + \\cos x)^2}$$\n\n' +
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
    async *stream(request: AiRequest): AsyncGenerator<AiEvent> {
      const last = textOf([...request.messages].reverse().find(message => message.role === 'user'));
      if (last.includes('#fallo')) throw new Error('Fallo de prueba');
      const answer = fakeAnswer(request);
      const pieces = answer.match(/\S+\s*|\s+/g) ?? [];
      for (let i = 0; i < pieces.length; i += 3) {
        if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs));
        yield { type: 'text', text: pieces.slice(i, i + 3).join('') };
      }
      const prompt = request.messages.map(textOf).join('').length;
      yield { type: 'usage', usage: { promptTokens: Math.ceil(prompt / 4), completionTokens: Math.ceil(answer.length / 4) } };
    },
  };
}
