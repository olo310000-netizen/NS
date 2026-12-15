import test from 'node:test';
import assert from 'node:assert/strict';
import { contrast, darkTone, hue } from './tones.ts';
import { colors } from './subjects.ts';

const INK_DARK = '#ebeae2';
const CARD_DARK = '#1f201b';

test('cada asignatura tiene una versión oscura de su color, con texto claro legible', () => {
  for (const [id, light] of Object.entries(colors)) {
    const dark = darkTone(light);
    assert.match(dark, /^#[0-9a-f]{6}$/, id);
    assert.ok(contrast(dark, INK_DARK) >= 7, `${id}: ${dark} contraste ${contrast(dark, INK_DARK).toFixed(2)}`);
    assert.ok(contrast(dark, CARD_DARK) >= 1.25, `${id}: se distingue de la tarjeta (${contrast(dark, CARD_DARK).toFixed(2)})`);
    if (id !== 'general') assert.ok(Math.abs(((hue(dark) - hue(light) + 540) % 360) - 180) < 6, `${id}: mismo tono`);
  }
});

test('lo que no es un color #rrggbb se queda igual', () => {
  assert.equal(darkTone('var(--soft-2)'), 'var(--soft-2)');
});
