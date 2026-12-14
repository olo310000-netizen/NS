import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSse } from './sse.ts';
import type { AiEvent } from './provider.ts';

function streamOf(...pieces: (string | Uint8Array)[]) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const piece of pieces) controller.enqueue(typeof piece === 'string' ? encoder.encode(piece) : piece);
      controller.close();
    },
  });
}

async function collect(stream: ReadableStream<Uint8Array>) {
  const events: AiEvent[] = [];
  for await (const event of readSse(stream)) events.push(event);
  const text = events.flatMap(event => (event.type === 'text' ? [event.text] : [])).join('');
  return { events, text };
}

const chunk = (content: string, extra = '') =>
  `data: {"object":"chat.completion.chunk","choices":[{"index":0,"delta":{"reasoning_content":null,"content":${JSON.stringify(content)}},"finish_reason":null}]${extra}}\n\n`;

test('junta el texto de los trozos tipo OpenAI y lee las neuronas del final', async () => {
  const { events, text } = await collect(
    streamOf(
      `data: {"choices":[{"delta":{"role":"assistant","content":""}}],"usage":{"prompt_tokens":90,"completion_tokens":0,"neurons":0.8}}\n\n`,
      chunk('¡Claro! '),
      chunk('Aquí tienes'),
      `data: {"choices":[],"usage":{"prompt_tokens":0,"completion_tokens":0,"neurons":0}}\n\n`,
      `data: {"response":"","usage":{"prompt_tokens":90,"completion_tokens":450,"total_tokens":540,"neurons":13.09}}\n\n`,
      'data: [DONE]\n\n',
    ),
  );
  assert.equal(text, '¡Claro! Aquí tienes');
  assert.deepEqual(events.at(-1), { type: 'usage', usage: { promptTokens: 90, completionTokens: 450, neurons: 13.09 } });
});

test('entiende el formato antiguo con "response"', async () => {
  const { text } = await collect(streamOf('data: {"response":"Hola"}\n\ndata: {"response":", ¿qué tal?"}\n\ndata: [DONE]\n\n'));
  assert.equal(text, 'Hola, ¿qué tal?');
});

test('aguanta líneas y letras partidas entre trozos', async () => {
  const bytes = new TextEncoder().encode(chunk('Fracción: ½ y π'));
  const cut = bytes.indexOf(0xc2) + 1; // en medio de «½»
  const { text } = await collect(streamOf(bytes.slice(0, 20), bytes.slice(20, cut), bytes.slice(cut), 'data: [DONE]\n\n'));
  assert.equal(text, 'Fracción: ½ y π');
});

test('avisa si la respuesta se cortó por el límite de tokens', async () => {
  const { events } = await collect(
    streamOf(chunk('Paso 1'), `data: {"choices":[{"delta":{"content":""},"finish_reason":"length"}]}\n\n`, 'data: [DONE]\n\n'),
  );
  assert.ok(events.some(event => event.type === 'cut'));
});

test('no repite el uso si llega en varios trozos: se queda con el total', async () => {
  const { events } = await collect(
    streamOf(
      chunk('a', ',"usage":{"prompt_tokens":10,"completion_tokens":1,"neurons":0.2}'),
      chunk('b', ',"usage":{"prompt_tokens":10,"completion_tokens":2,"neurons":0.3}'),
      'data: [DONE]\n\n',
    ),
  );
  const usage = events.filter(event => event.type === 'usage');
  assert.deepEqual(usage, [{ type: 'usage', usage: { promptTokens: 10, completionTokens: 2, neurons: 0.3 } }]);
});

test('ignora líneas que no son datos o que no son JSON', async () => {
  const { text } = await collect(streamOf(': ping\n\nevent: x\ndata: no-json\n\n', chunk('ok'), 'data: [DONE]\n\n'));
  assert.equal(text, 'ok');
});

test('sin evento [DONE] también termina y da el texto', async () => {
  const { text } = await collect(streamOf(chunk('fin')));
  assert.equal(text, 'fin');
});
