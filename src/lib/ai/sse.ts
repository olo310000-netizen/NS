/**
 * Lee el streaming de Workers AI (server-sent events) y lo pasa a AiEvent.
 * Admite los dos formatos que usa: el tipo OpenAI (choices[].delta.content) y el antiguo
 * ({"response": "..."}). El uso llega repartido; se da una vez al final, el de más tokens.
 * Las llamadas a herramientas llegan en trozos (delta.tool_calls, por index): se juntan y
 * se dan enteras al final.
 */
import type { AiEvent, AiUsage } from './provider.ts';

type RawCall = { index?: unknown; id?: unknown; function?: { name?: unknown; arguments?: unknown } };
type Raw = {
  response?: unknown;
  choices?: { delta?: { content?: unknown; tool_calls?: RawCall[] | null }; finish_reason?: unknown }[];
  usage?: { prompt_tokens?: unknown; completion_tokens?: unknown; neurons?: unknown };
};

const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

export async function* readSse(stream: ReadableStream<Uint8Array>): AsyncGenerator<AiEvent> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let usage: AiUsage | null = null;
  let cut = false;
  const calls = new Map<number, { id: string; name: string; arguments: string }>();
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
      for (const piece of choice?.delta?.tool_calls ?? []) {
        const index = typeof piece?.index === 'number' ? piece.index : calls.size;
        const call = calls.get(index) ?? { id: '', name: '', arguments: '' };
        if (typeof piece.id === 'string' && piece.id) call.id = piece.id;
        if (typeof piece.function?.name === 'string') call.name += piece.function.name;
        if (typeof piece.function?.arguments === 'string') call.arguments += piece.function.arguments;
        calls.set(index, call);
      }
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
  for (const [index, call] of [...calls].sort(([a], [b]) => a - b)) {
    if (call.name) yield { type: 'tool_call', call: { ...call, id: call.id || `call_${index}` } };
  }
  if (cut) yield { type: 'cut' };
  if (usage) yield { type: 'usage', usage };
}
