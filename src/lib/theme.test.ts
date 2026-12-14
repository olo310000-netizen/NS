import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseTheme, resolveTheme } from './theme.ts';

test('Claro y Oscuro mandan; Automático sigue al sistema', () => {
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme('auto', true), 'dark');
  assert.equal(resolveTheme('auto', false), 'light');
});

test('lo guardado se lee con cuidado: si no es válido, Automático', () => {
  assert.equal(parseTheme('dark'), 'dark');
  assert.equal(parseTheme('light'), 'light');
  assert.equal(parseTheme('auto'), 'auto');
  assert.equal(parseTheme(null), 'auto');
  assert.equal(parseTheme(undefined), 'auto');
  assert.equal(parseTheme('negro'), 'auto');
});
