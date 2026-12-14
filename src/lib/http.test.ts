import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readBody } from './http.ts';

/** Una petición sin Content-Length: el cuerpo llega a trozos. */
function chunked(parts: string[]) {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts) controller.enqueue(new TextEncoder().encode(part));
      controller.close();
    },
  });
  return new Request('https://norte.test/api/workspace', { method: 'POST', body: stream, duplex: 'half' } as RequestInit);
}

test('lee el cuerpo entero si cabe', async () => {
  const request = chunked(['{"a":', '1}']);
  assert.equal(request.headers.get('content-length'), null);
  assert.equal(await readBody(request, 100), '{"a":1}');
});

test('sin Content-Length, corta al pasar del tope', async () => {
  assert.equal(await readBody(chunked(['x'.repeat(20000), 'x'.repeat(20000)]), 30000), null);
});

test('con un Content-Length grande, ni lo lee', async () => {
  const request = new Request('https://norte.test/', { method: 'POST', body: 'x', headers: { 'content-length': '40000' } });
  assert.equal(await readBody(request, 30000), null);
});

test('respeta los caracteres de varios bytes', async () => {
  assert.equal(await readBody(chunked(['ñ', 'á']), 100), 'ñá');
});
