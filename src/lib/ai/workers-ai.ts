/** Proveedor real: el binding AI de Workers AI (wrangler.json). */
import type { AiEvent, AiProvider, AiRequest } from './provider.ts';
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
  };
}
