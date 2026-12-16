/** Lo que necesita la app de un proveedor de IA. Hay dos: Workers AI (real) y uno falso. */

export type AiPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };

/** Llamada a una herramienta, en el formato de OpenAI que usa Workers AI. arguments es un JSON en texto. */
export type AiToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };

export type AiMessage =
  | { role: 'system' | 'user'; content: string | AiPart[] }
  | { role: 'assistant'; content: string | AiPart[]; tool_calls?: AiToolCall[] }
  /** Resultado de una herramienta (JSON en texto). */
  | { role: 'tool'; tool_call_id: string; content: string };

/** Herramienta que puede pedir la IA (function calling). parameters es un JSON Schema. */
export type AiTool = { type: 'function'; function: { name: string; description: string; parameters: Record<string, unknown> } };

export type AiRequest = {
  model: string;
  /** Opciones propias del modelo (ver config.ts). */
  options?: Record<string, unknown>;
  messages: AiMessage[];
  maxTokens: number;
  temperature?: number;
  /** Herramientas que puede pedir en esta vuelta. */
  tools?: AiTool[];
};

export type AiUsage = { promptTokens: number; completionTokens: number; neurons?: number };

/**
 * Lo que va llegando: trozos de texto, llamadas a herramientas (ya enteras), el uso al
 * final y si se cortó por el límite de tokens.
 */
export type AiEvent =
  | { type: 'text'; text: string }
  | { type: 'tool_call'; call: { id: string; name: string; arguments: string } }
  | { type: 'usage'; usage: AiUsage }
  | { type: 'cut' };

/** Audio a texto (Añadir por voz). audio: el archivo en base64 (webm, mp4, ogg…). */
export type SpeechRequest = { model: string; options?: Record<string, unknown>; audio: string };
/** seconds: lo que dura el audio según el modelo (null si no lo dice). */
export type SpeechResult = { text: string; seconds: number | null };

/** Respuesta entera, sin streaming (gasta menos CPU que ir leyendo trozos). cut: se cortó por el límite de tokens. */
export type AiCompletion = { text: string; usage: AiUsage | null; cut: boolean };

export interface AiProvider {
  readonly name: string;
  stream(request: AiRequest): AsyncIterable<AiEvent>;
  /** La respuesta de una vez (Plan de estudio: plan, simulacros y correcciones). */
  complete?(request: AiRequest): Promise<AiCompletion>;
  transcribe?(request: SpeechRequest): Promise<SpeechResult>;
}
