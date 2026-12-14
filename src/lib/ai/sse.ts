/**
 * Lee el streaming de Workers AI (server-sent events) y lo pasa a AiEvent.
 * Admite los dos formatos que usa: el tipo OpenAI (choices[].delta.content) y el antiguo
 * ({"response": "..."}). El uso llega repartido; se da una vez al final, el de más tokens.
 */
import type { AiEvent, AiUsage } from './provider.ts';

type Raw = {
  response?: unknown;
  choices?: { delta?: { content?: unknown }; finish_reason?: unknown }[];
  usage?: { prompt_tokens?: unknown; completion_tokens?: unknown; neurons?: unknown };
};

const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

export async function* readSse(stream: ReadableStream<Uint8Array>): AsyncGenerator<AiEvent> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let usage: AiUsage | null = null;
  let cut = false;
  const handle = function* (line: string): Generator<AiEvent> {
    if (!line.startsWith('data:')) return;
    const data = line.slice(5).trim();
    if (!data || data === '[DONE]') return;
    let raw: Raw;
    try {
      raw = JSON.parse(data);
    } catch {
      return;
    }
    if (typeof raw.response === 'string' && raw.response) yield { type: 'text', text: raw.response };
    for (const choice of raw.choices ?? []) {
      const content = choice?.delta?.content;
      if (typeof content === 'string' && content) yield { type: 'text', text: content };
      if (choice?.finish_reason === 'length') cut = true;
    }
    if (raw.usage) {
      const next: AiUsage = { promptTokens: number(raw.usage.prompt_tokens), completionTokens: number(raw.usage.completion_tokens) };
      if (typeof raw.usage.neurons === 'number') next.neurons = raw.usage.neurons;
      const total = (u: AiUsage) => u.promptTokens + u.completionTokens;
      if (!usage || total(next) >= total(usage)) usage = next;
    }
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split('\n');
      buffer = done ? '' : lines.pop()!;
      for (const line of lines) yield* handle(line.replace(/\r$/, ''));
      if (done) break;
    }
  } finally {
    reader.releaseLock();
  }
  if (cut) yield { type: 'cut' };
  if (usage) yield { type: 'usage', usage };
}
