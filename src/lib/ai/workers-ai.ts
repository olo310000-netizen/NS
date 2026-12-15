/** Proveedor real: el binding AI de Workers AI (wrangler.json). */
import type { AiCompletion, AiEvent, AiProvider, AiRequest, AiUsage, SpeechRequest, SpeechResult } from './provider.ts';
import { readSse } from './sse.ts';

export type AiBinding = { run(model: string, input: Record<string, unknown>): Promise<unknown> };

export function workersAiProvider(ai: AiBinding): AiProvider {
  return {
    name: 'workers-ai',
    async *stream(request: AiRequest): AsyncGenerator<AiEvent> {
      const output = await ai.run(request.model, {
        ...request.options,
        messages: request.messages,
        max_tokens: request.maxTokens,
        temperature: request.temperature ?? 0.3,
        stream: true,
        stream_options: { include_usage: true },
        ...(request.tools?.length ? { tools: request.tools } : {}),
      });
      if (!(output instanceof ReadableStream)) throw new Error('Workers AI no ha devuelto un streaming.');
      yield* readSse(output as ReadableStream<Uint8Array>);
    },
    async complete(request: AiRequest): Promise<AiCompletion> {
      const output = await ai.run(request.model, {
        ...request.options,
        messages: request.messages,
        max_tokens: request.maxTokens,
        temperature: request.temperature ?? 0.3,
      });
      return readCompletion(output, request.maxTokens);
    },
    async transcribe(request: SpeechRequest): Promise<SpeechResult> {
      const output = (await ai.run(request.model, { ...request.options, audio: request.audio })) as {
        text?: unknown;
        transcription_info?: { duration?: unknown };
      } | null;
      const seconds = output?.transcription_info?.duration;
      return { text: typeof output?.text === 'string' ? output.text : '', seconds: typeof seconds === 'number' ? seconds : null };
    },
  };
}

const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

/**
 * Lee una respuesta sin streaming de Workers AI. Admite los dos formatos que usa: el de
 * OpenAI (choices[0].message.content y finish_reason) y el antiguo ({response, usage}).
 * Si no trae texto, falla (y el ejercicio se reintenta otra noche).
 */
export function readCompletion(output: unknown, maxTokens: number): AiCompletion {
  const raw = (output ?? {}) as {
    response?: unknown;
    choices?: { message?: { content?: unknown }; finish_reason?: unknown }[];
    usage?: { prompt_tokens?: unknown; completion_tokens?: unknown; neurons?: unknown };
  };
  const choice = Array.isArray(raw.choices) ? raw.choices[0] : undefined;
  const text = typeof choice?.message?.content === 'string' ? choice.message.content : typeof raw.response === 'string' ? raw.response : null;
  if (text === null) throw new Error('Workers AI no ha devuelto texto (' + Object.keys(raw).join(', ') + ')');
  let usage: AiUsage | null = null;
  if (raw.usage) {
    usage = { promptTokens: count(raw.usage.prompt_tokens), completionTokens: count(raw.usage.completion_tokens) };
    if (typeof raw.usage.neurons === 'number') usage.neurons = raw.usage.neurons;
  }
  const cut = choice?.finish_reason === 'length' || (!!usage && usage.completionTokens >= maxTokens);
  return { text, usage, cut };
}
