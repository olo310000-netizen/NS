/**
 * API de Gemini (Google AI Studio) para la transcripción de ejercicios: generar, leer la
 * respuesta y los errores (sobre todo los 429 por minuto o por día), lista de modelos de la
 * clave y día de Google (acaba a medianoche de California). La clave va en la cabecera
 * x-goog-api-key, nunca en la dirección ni en los mensajes de error.
 * Sin dependencias: lo usan el Worker y los tests (con un fetch falso; nunca la API real).
 */
import { zonedParts, zonedToUtc } from '../tz.ts';

export const GEMINI_ORIGIN = 'https://generativelanguage.googleapis.com';
const PACIFIC = 'America/Los_Angeles';

export type GeminiFetch = (url: string, init: RequestInit) => Promise<Response>;
export type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } };
export type GeminiCall = { model: string; parts: GeminiPart[]; maxOutput: number; thinking?: 'low' };
export type GeminiResult = { text: string; cut: boolean; tokens: number };

/**
 * minuto: 429 por minuto (esperar retryMs); dia: se acabó el cupo del día; servicio: la API o
 * la red han fallado (el modelo espera un poco y cuenta como intento); clave: la clave no vale; peticion: la
 * API no acepta la petición; respuesta: ha respondido sin transcripción (bloqueada, vacía…).
 */
export type GeminiErrorKind = 'minuto' | 'dia' | 'servicio' | 'clave' | 'peticion' | 'respuesta';

export class GeminiError extends Error {
  readonly kind: GeminiErrorKind;
  readonly retryMs: number | null;
  /** Tokens gastados aunque haya fallado (una respuesta bloqueada también cuenta). */
  readonly tokens: number;
  constructor(kind: GeminiErrorKind, message: string, retryMs: number | null = null, tokens = 0) {
    super(message);
    this.kind = kind;
    this.retryMs = retryMs;
    this.tokens = tokens;
  }
}

export function geminiBody(call: GeminiCall): object {
  return {
    contents: [{ role: 'user', parts: call.parts }],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: call.maxOutput,
      ...(call.thinking ? { thinkingConfig: { thinkingLevel: call.thinking } } : {}),
    },
  };
}

type Json = Record<string, any> | null | undefined;

const BLOCKED: Record<string, string> = {
  SAFETY: 'bloqueada por seguridad',
  RECITATION: 'bloqueada por recitación (texto con derechos de autor)',
  PROHIBITED_CONTENT: 'bloqueada por contenido prohibido',
  BLOCKLIST: 'bloqueada por la lista de términos',
  SPII: 'bloqueada por datos personales',
  IMAGE_SAFETY: 'bloqueada por seguridad de la imagen',
  OTHER: 'bloqueada sin motivo',
};

function tokensOf(json: Json): number {
  const usage = json?.usageMetadata ?? {};
  if (typeof usage.totalTokenCount === 'number') return usage.totalTokenCount;
  return ['promptTokenCount', 'candidatesTokenCount', 'thoughtsTokenCount'].reduce((sum, key) => sum + (typeof usage[key] === 'number' ? usage[key] : 0), 0);
}

/** Texto de la respuesta (sin el razonamiento), tokens gastados y si se cortó. Si no hay texto, GeminiError 'respuesta'. */
export function readGeminiResponse(json: Json): GeminiResult {
  const tokens = tokensOf(json);
  const blockReason = json?.promptFeedback?.blockReason;
  if (blockReason) throw new GeminiError('respuesta', `Petición ${BLOCKED[blockReason] ?? 'bloqueada'} (${blockReason}).`, null, tokens);
  const candidate = json?.candidates?.[0];
  const finish = String(candidate?.finishReason ?? '');
  const parts: { text?: string; thought?: boolean }[] = candidate?.content?.parts ?? [];
  const text = parts
    .filter(part => !part.thought && typeof part.text === 'string')
    .map(part => part.text)
    .join('');
  if (BLOCKED[finish]) throw new GeminiError('respuesta', `Respuesta ${BLOCKED[finish]} (${finish}).`, null, tokens);
  if (!text.trim()) throw new GeminiError('respuesta', 'La API ha respondido sin texto.', null, tokens);
  return { text, cut: finish === 'MAX_TOKENS', tokens };
}

function seconds(delay: unknown): number | null {
  const match = typeof delay === 'string' ? /^(\d+(?:\.\d+)?)s$/.exec(delay.trim()) : null;
  return match ? Math.ceil(Number(match[1]) * 1000) : null;
}

/** Error de la API a partir del código y el cuerpo. */
export function readGeminiError(status: number, json: Json): GeminiError {
  const error = json?.error ?? {};
  const details: Record<string, any>[] = Array.isArray(error.details) ? error.details : [];
  const apiMessage = typeof error.message === 'string' ? error.message.slice(0, 200) : '';
  const message = `La API de Gemini ha respondido ${status}${apiMessage ? `: ${apiMessage}` : ''}`;
  if (status === 429) {
    const quotaIds = details.flatMap(detail => (Array.isArray(detail.violations) ? detail.violations : [])).map(v => String(v?.quotaId ?? ''));
    const retry = seconds(details.find(detail => String(detail['@type'] ?? '').endsWith('RetryInfo'))?.retryDelay);
    return new GeminiError(quotaIds.some(id => /PerDay/i.test(id)) ? 'dia' : 'minuto', message, retry);
  }
  if (status >= 500) return new GeminiError('servicio', message);
  if (status === 401 || status === 403 || /API key/i.test(apiMessage)) return new GeminiError('clave', message);
  return new GeminiError('peticion', message);
}

async function call(fetcher: GeminiFetch, url: string, init: RequestInit): Promise<Json> {
  let response: Response;
  try {
    response = await fetcher(url, init);
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    throw new GeminiError(
      'servicio',
      name === 'TimeoutError' || name === 'AbortError' ? 'La API de Gemini no ha respondido a tiempo.' : 'No se pudo llegar a la API de Gemini.',
    );
  }
  let json: Json = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  if (!response.ok) throw readGeminiError(response.status, json);
  if (!json) throw new GeminiError('servicio', `La API de Gemini ha respondido ${response.status} sin JSON.`);
  return json;
}

export type GeminiOptions = { origin?: string; timeoutMs?: number };

const headers = (key: string, json = false) => ({ 'x-goog-api-key': key, ...(json ? { 'Content-Type': 'application/json' } : {}) });
const signal = (ms?: number) => (ms ? { signal: AbortSignal.timeout(ms) } : {});

/** Una petición generateContent. */
export async function geminiGenerate(fetcher: GeminiFetch, key: string, request: GeminiCall, options: GeminiOptions = {}): Promise<GeminiResult> {
  const url = `${options.origin ?? GEMINI_ORIGIN}/v1beta/models/${encodeURIComponent(request.model)}:generateContent`;
  const json = await call(fetcher, url, {
    method: 'POST',
    headers: headers(key, true),
    body: JSON.stringify(geminiBody(request)),
    ...signal(options.timeoutMs),
  });
  return readGeminiResponse(json);
}

export type ListedModel = { name: string; methods: string[] };

/** Modelos que puede usar la clave (todas las páginas), sin el prefijo models/. */
export async function listGeminiModels(fetcher: GeminiFetch, key: string, options: GeminiOptions = {}): Promise<ListedModel[]> {
  const models: ListedModel[] = [];
  let pageToken = '';
  for (let page = 0; page < 20; page++) {
    const url = new URL('/v1beta/models', options.origin ?? GEMINI_ORIGIN);
    url.searchParams.set('pageSize', '1000');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const json = await call(fetcher, url.toString(), { method: 'GET', headers: headers(key), ...signal(options.timeoutMs) });
    for (const model of Array.isArray(json?.models) ? json.models : []) {
      const name = String(model?.name ?? '').replace(/^models\//, '');
      if (name) models.push({ name, methods: Array.isArray(model.supportedGenerationMethods) ? model.supportedGenerationMethods.map(String) : [] });
    }
    pageToken = typeof json?.nextPageToken === 'string' ? json.nextPageToken : '';
    if (!pageToken) break;
  }
  return models;
}

const SPECIAL = /-(tts|image|live|audio|embedding|native|exp-image)/i;

/**
 * Id que se usa de verdad: el primero de la lista que tiene la clave; si no está ninguno, la
 * versión más corta del primero que genere texto (p. ej. gemini-3.8-flash-preview-09-2026).
 */
export function resolveModel(ids: string[], available: ListedModel[]): string | null {
  const names = new Map(available.map(model => [model.name, model]));
  const exact = ids.find(id => names.has(id));
  if (exact) return exact;
  const variants = available
    .filter(model => model.name.startsWith(ids[0] + '-') && !SPECIAL.test(model.name.slice(ids[0].length)) && model.methods.includes('generateContent'))
    .map(model => model.name)
    .sort((a, b) => a.length - b.length || a.localeCompare(b));
  return variants[0] ?? null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Día de Google para los cupos diarios: el de California. */
export function pacificDay(ms: number): string {
  const p = zonedParts(ms, PACIFIC);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Instante (ms) en que empieza el siguiente día de Google. */
export function nextPacificMidnight(ms: number): number {
  const p = zonedParts(ms, PACIFIC);
  return zonedToUtc(p.year, p.month, p.day + 1, 0, 0, 0, PACIFIC);
}
