/** Lo que necesita la app de un proveedor de IA. Hay dos: Workers AI (real) y uno falso. */

export type AiPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };

export type AiMessage = { role: 'system' | 'user' | 'assistant'; content: string | AiPart[] };

export type AiRequest = {
  model: string;
  /** Opciones propias del modelo (ver config.ts). */
  options?: Record<string, unknown>;
  messages: AiMessage[];
  maxTokens: number;
  temperature?: number;
};

export type AiUsage = { promptTokens: number; completionTokens: number; neurons?: number };

/** Lo que va llegando: trozos de texto, el uso al final y si se cortó por el límite de tokens. */
export type AiEvent = { type: 'text'; text: string } | { type: 'usage'; usage: AiUsage } | { type: 'cut' };

export interface AiProvider {
  readonly name: string;
  stream(request: AiRequest): AsyncIterable<AiEvent>;
}
