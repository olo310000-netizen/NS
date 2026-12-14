import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as z from './zod-es.ts';

const first = (schema: z.ZodType, value: unknown) => {
  const result = schema.safeParse(value);
  assert.equal(result.success, false);
  return result.error!.issues[0].message;
};

const entry = z.object({
  title: z.string().trim().min(1).max(180),
  kind: z.enum(['study', 'exam']),
  start: z.string().regex(/^\d\d:\d\d$/),
  term: z.number().int().min(1).max(3),
  ids: z.array(z.string()).max(2),
});
const ok = { title: 'Examen', kind: 'exam', start: '10:00', term: 1, ids: [] };

test('falta un dato: «Falta el título.»', () => {
  assert.equal(first(entry, { ...ok, title: undefined }), 'Falta el título.');
  assert.equal(first(entry, { ...ok, title: '   ' }), 'Falta el título.');
});

test('texto demasiado largo, con el máximo', () => {
  assert.equal(first(entry, { ...ok, title: 'x'.repeat(181) }), 'El título es demasiado largo: como mucho 180 caracteres.');
});

test('opción, formato, número y lista no válidos, en español', () => {
  assert.equal(first(entry, { ...ok, kind: 'otra' }), 'Revisa el tipo: esa opción no es válida.');
  assert.equal(first(entry, { ...ok, start: '9h' }), 'Revisa la hora de inicio.');
  assert.equal(first(entry, { ...ok, term: 5 }), 'Revisa el trimestre: tiene que ser como mucho 3.');
  assert.equal(first(entry, { ...ok, term: 0 }), 'Revisa el trimestre: tiene que ser al menos 1.');
  assert.equal(first(entry, { ...ok, term: 'uno' }), 'Revisa el trimestre.');
  assert.equal(first(entry, { ...ok, ids: ['a', 'b', 'c'] }), 'Demasiados elementos: como mucho 2.');
});

test('un campo sin nombre conocido usa «los datos»', () => {
  assert.equal(first(z.object({ raro: z.string() }), {}), 'Faltan datos.');
  assert.equal(first(z.string().max(2), 'abc'), 'El texto es demasiado largo: como mucho 2 caracteres.');
});

test('los mensajes propios de cada esquema mandan', () => {
  assert.equal(first(z.string().min(1, 'Ponle un título.'), ''), 'Ponle un título.');
  assert.equal(first(z.number({ error: 'Escribe un número.' }), 'x'), 'Escribe un número.');
});
