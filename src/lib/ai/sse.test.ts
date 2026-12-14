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

test('junta las llamadas a herramientas que llegan en trozos (como las manda Workers AI)', async () => {
  const call = (delta: object, finish: string | null = null) =>
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: { role: null, content: null, reasoning_content: null, tool_calls: [delta] }, finish_reason: finish }] })}\n\n`;
  const { events, text } = await collect(
    streamOf(
      `data: {"choices":[{"index":0,"delta":{"role":"assistant","content":""},"finish_reason":null}]}\n\n`,
      call({ id: 'call_a', index: 2, type: 'function', function: { name: 'mi_progreso', arguments: '' } }),
      call({ id: null, index: 2, type: 'function', function: { name: null, arguments: '{"asignatura": ' } }),
      call({ id: null, index: 2, type: 'function', function: { name: null, arguments: '"quimica"}' } }),
      call({ id: 'call_b', index: 3, type: 'function', function: { name: 'temas_frecuentes', arguments: '{"asignatura":"biologia"}' } }),
      `data: {"choices":[{"index":0,"delta":{},"finish_reason":"tool_calls"}]}\n\n`,
      `data: {"response":"","usage":{"prompt_tokens":488,"completion_tokens":19,"neurons":4.95}}\n\n`,
      'data: [DONE]\n\n',
    ),
  );
  assert.equal(text, '');
  assert.deepEqual(
    events.filter(event => event.type === 'tool_call'),
    [
      { type: 'tool_call', call: { id: 'call_a', name: 'mi_progreso', arguments: '{"asignatura": "quimica"}' } },
      { type: 'tool_call', call: { id: 'call_b', name: 'temas_frecuentes', arguments: '{"asignatura":"biologia"}' } },
    ],
  );
  assert.equal(events.at(-1)?.type, 'usage');
});

test('da un id a la llamada si no lo trae', async () => {
  const { events } = await collect(
    streamOf(`data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, function: { name: 'abrir_ejercicio', arguments: '{}' } }] } }] })}\n\n`, 'data: [DONE]\n\n'),
  );
  const calls = events.filter(event => event.type === 'tool_call');
  assert.equal(calls.length, 1);
  assert.ok(calls[0].type === 'tool_call' && calls[0].call.id.length > 0);
});
