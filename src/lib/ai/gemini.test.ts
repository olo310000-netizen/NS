import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  GeminiError,
  geminiBody,
  geminiGenerate,
  listGeminiModels,
  nextPacificMidnight,
  pacificDay,
  readGeminiError,
  readGeminiResponse,
  resolveModel,
  type GeminiFetch,
} from './gemini.ts';

test('cuerpo de la petición: partes en orden, temperatura 0 y razonamiento solo si se pide', () => {
  const parts = [{ text: 'Transcribe.' }, { inlineData: { mimeType: 'image/png', data: 'AAAA' } }];
  const gemma = geminiBody({ model: 'gemma-4-31b-it', parts, maxOutput: 2000 }) as Record<string, any>;
  assert.deepEqual(gemma.contents, [{ role: 'user', parts }]);
  assert.deepEqual(gemma.generationConfig, { temperature: 0, maxOutputTokens: 2000 });
  const flash = geminiBody({ model: 'gemini-3.8-flash', parts, maxOutput: 8000, thinking: 'low' }) as Record<string, any>;
  assert.deepEqual(flash.generationConfig.thinkingConfig, { thinkingLevel: 'low' });
});

test('respuesta: junta el texto (sin el razonamiento), tokens y si se cortó', () => {
  const ok = readGeminiResponse({
    candidates: [{ content: { parts: [{ text: 'Pienso…', thought: true }, { text: 'Ejercicio 1. ' }, { text: 'Calcula.' }] }, finishReason: 'STOP' }],
    usageMetadata: { promptTokenCount: 700, candidatesTokenCount: 120, thoughtsTokenCount: 30, totalTokenCount: 850 },
  });
  assert.deepEqual(ok, { text: 'Ejercicio 1. Calcula.', cut: false, tokens: 850 });
  const cut = readGeminiResponse({
    candidates: [{ content: { parts: [{ text: 'a medias' }] }, finishReason: 'MAX_TOKENS' }],
    usageMetadata: { totalTokenCount: 10 },
  });
  assert.equal(cut.cut, true);
  // Sin totalTokenCount: se suman las partes.
  assert.equal(
    readGeminiResponse({
      candidates: [{ content: { parts: [{ text: 'x' }] }, finishReason: 'STOP' }],
      usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 },
    }).tokens,
    7,
  );
});

test('respuesta bloqueada o vacía: error que cuenta como intento', () => {
  for (const json of [
    { promptFeedback: { blockReason: 'SAFETY' }, usageMetadata: { totalTokenCount: 300 } },
    { candidates: [{ finishReason: 'RECITATION' }], usageMetadata: { totalTokenCount: 300 } },
    { candidates: [] },
  ]) {
    assert.throws(
      () => readGeminiResponse(json),
      (error: unknown) => error instanceof GeminiError && error.kind === 'respuesta' && error.tokens === (json.usageMetadata?.totalTokenCount ?? 0),
    );
  }
  assert.throws(() => readGeminiResponse({ candidates: [{ finishReason: 'RECITATION' }] }), /recitación/);
});

test('429 por minuto: espera lo que dice RetryInfo; por día: hasta mañana; sin datos, el valor por defecto', () => {
  const minute = readGeminiError(429, {
    error: {
      code: 429,
      status: 'RESOURCE_EXHAUSTED',
      message: 'Quota exceeded',
      details: [
        { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateContentInputTokensPerModelPerMinute-FreeTier' }] },
        { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '37s' },
      ],
    },
  });
  assert.equal(minute.kind, 'minuto');
  assert.equal(minute.retryMs, 37_000);
  const day = readGeminiError(429, {
    error: {
      code: 429,
      details: [
        { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] },
        { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '1.5s' },
      ],
    },
  });
  assert.equal(day.kind, 'dia');
  assert.equal(readGeminiError(429, null).kind, 'minuto');
  assert.equal(readGeminiError(429, null).retryMs, null);
  assert.equal(readGeminiError(503, { error: { message: 'overloaded' } }).kind, 'servicio');
  assert.equal(readGeminiError(500, null).kind, 'servicio');
  const bad = readGeminiError(400, { error: { message: 'Image is invalid.' } });
  assert.equal(bad.kind, 'peticion');
  assert.match(bad.message, /400.*Image is invalid/);
  assert.equal(readGeminiError(403, { error: { message: 'API key not valid' } }).kind, 'clave');
  assert.equal(readGeminiError(400, { error: { message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } }).kind, 'clave');
});

test('día de Google: el de California; se acaba a su medianoche (también con cambio de hora)', () => {
  // 07:59 UTC del 16 de diciembre: aún 15 en California (UTC-8).
  assert.equal(pacificDay(Date.parse('2026-12-16T07:59:00Z')), '2026-12-15');
  assert.equal(pacificDay(Date.parse('2026-12-16T08:00:00Z')), '2026-12-16');
  assert.equal(nextPacificMidnight(Date.parse('2026-12-16T10:00:00Z')), Date.parse('2026-12-17T08:00:00Z'));
  // Verano (UTC-7).
  assert.equal(nextPacificMidnight(Date.parse('2027-07-01T06:30:00Z')), Date.parse('2027-07-01T07:00:00Z'));
  // Fin de mes.
  assert.equal(nextPacificMidnight(Date.parse('2027-01-31T20:00:00Z')), Date.parse('2027-02-01T08:00:00Z'));
});

test('ids: el primero de la lista que tiene la clave; si no, una versión del primero que genere texto', () => {
  const available = [
    { name: 'gemma-4-31b-it', methods: ['generateContent'] },
    { name: 'gemini-3.8-flash-preview-09-2026', methods: ['generateContent'] },
    { name: 'gemini-3.8-flash-image', methods: ['generateContent'] },
    { name: 'gemini-3.5-flash-lite', methods: ['generateContent', 'countTokens'] },
    { name: 'gemini-3.1-flash-lite-tts', methods: ['generateContent'] },
    { name: 'text-embedding-005', methods: ['embedContent'] },
  ];
  assert.equal(resolveModel(['gemma-4-31b-it'], available), 'gemma-4-31b-it');
  assert.equal(resolveModel(['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite-preview'], available), 'gemini-3.5-flash-lite');
  assert.equal(resolveModel(['gemini-3.8-flash', 'gemini-3.8-flash-preview'], available), 'gemini-3.8-flash-preview-09-2026');
  assert.equal(resolveModel(['gemini-3.1-flash-lite'], available), null);
  assert.equal(resolveModel(['gemma-4-26b-a4b-it'], available), null);
});

function fakeFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher: GeminiFetch = async (url, init) => {
    calls.push({ url, init });
    return handler(url, init);
  };
  return { fetcher, calls };
}

test('generar: llama al modelo con la clave en la cabecera (nunca en la dirección)', async () => {
  const { fetcher, calls } = fakeFetch(
    () =>
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Hola' }] }, finishReason: 'STOP' }], usageMetadata: { totalTokenCount: 42 } })),
  );
  const result = await geminiGenerate(fetcher, 'clave-secreta', { model: 'gemma-4-26b-a4b-it', parts: [{ text: 'x' }], maxOutput: 100 });
  assert.deepEqual(result, { text: 'Hola', cut: false, tokens: 42 });
  assert.equal(calls[0].url, 'https://generativelanguage.googleapis.com/v1beta/models/gemma-4-26b-a4b-it:generateContent');
  assert.equal(new Headers(calls[0].init.headers).get('x-goog-api-key'), 'clave-secreta');
  assert.doesNotMatch(calls[0].url, /clave-secreta/);
  // Otro origen para probar en local.
  const local = fakeFetch(() => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'a' }] }, finishReason: 'STOP' }] })));
  await geminiGenerate(local.fetcher, 'k', { model: 'm', parts: [{ text: 'x' }], maxOutput: 1 }, { origin: 'http://127.0.0.1:8799' });
  assert.equal(local.calls[0].url, 'http://127.0.0.1:8799/v1beta/models/m:generateContent');
});

test('generar: los errores de la API y de la red salen como GeminiError (sin la clave en el mensaje)', async () => {
  const limited = fakeFetch(() => new Response(JSON.stringify({ error: { code: 429, details: [] } }), { status: 429 }));
  await assert.rejects(
    geminiGenerate(limited.fetcher, 'k', { model: 'm', parts: [{ text: 'x' }], maxOutput: 1 }),
    (error: unknown) => error instanceof GeminiError && error.kind === 'minuto',
  );
  const down = fakeFetch(() => {
    throw new TypeError('network down');
  });
  await assert.rejects(
    geminiGenerate(down.fetcher, 'clave-secreta', { model: 'm', parts: [{ text: 'x' }], maxOutput: 1 }),
    (error: unknown) => error instanceof GeminiError && error.kind === 'servicio' && !String(error.message).includes('clave-secreta'),
  );
  const notJson = fakeFetch(() => new Response('<html>', { status: 502 }));
  await assert.rejects(
    geminiGenerate(notJson.fetcher, 'k', { model: 'm', parts: [{ text: 'x' }], maxOutput: 1 }),
    (error: unknown) => error instanceof GeminiError && error.kind === 'servicio',
  );
});

test('lista de modelos: todas las páginas, sin el prefijo models/', async () => {
  const { fetcher, calls } = fakeFetch(url => {
    const page = new URL(url).searchParams.get('pageToken');
    return new Response(
      JSON.stringify(
        page
          ? { models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] }
          : { models: [{ name: 'models/gemma-4-31b-it', supportedGenerationMethods: ['generateContent'] }], nextPageToken: 'p2' },
      ),
    );
  });
  const models = await listGeminiModels(fetcher, 'k');
  assert.deepEqual(models, [
    { name: 'gemma-4-31b-it', methods: ['generateContent'] },
    { name: 'gemini-3.8-flash', methods: ['generateContent'] },
  ]);
  assert.equal(calls.length, 2);
  assert.equal(new Headers(calls[0].init.headers).get('x-goog-api-key'), 'k');
  const bad = fakeFetch(() => new Response(JSON.stringify({ error: { message: 'API key not valid' } }), { status: 400 }));
  await assert.rejects(listGeminiModels(bad.fetcher, 'k'), (error: unknown) => error instanceof GeminiError && error.kind === 'clave');
});
