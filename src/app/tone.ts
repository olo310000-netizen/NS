// Fondo de color de una asignatura: el pastel en claro y su versión oscura en oscuro (src/lib/tones.ts).
// Se usa con la clase «tone»: style={toneStyle(colors[id])} className="… tone".
import type { CSSProperties } from 'react';
import { darkTone } from '../lib/tones';

const cache = new Map<string, string>();

export function toneStyle(color: string | undefined, extra?: CSSProperties): CSSProperties {
  if (!color) return { background: 'var(--soft-2)', ...extra };
  let dark = cache.get(color);
  if (!dark) cache.set(color, (dark = darkTone(color)));
  return { '--tone': color, '--tone-dark': dark, background: 'var(--tone-bg, var(--tone))', ...extra } as CSSProperties;
}
