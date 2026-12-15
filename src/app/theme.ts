/** Aplica el tema en el navegador. web/index.html hace lo mismo antes de pintar, con lo guardado aquí. */
import { barColors, parseTheme, resolveTheme, type Theme } from '../lib/theme';

const KEY = 'norte-theme';
const system = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
let current: Theme = storedTheme();

function paint() {
  const resolved = resolveTheme(current, !!system?.matches);
  document.documentElement.dataset.theme = resolved;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', barColors[resolved]);
}

// En Automático, si el sistema cambia (de día a noche), la app cambia con él.
system?.addEventListener('change', () => current === 'auto' && paint());

export function storedTheme(): Theme {
  try {
    return parseTheme(localStorage.getItem(KEY));
  } catch {
    return 'auto';
  }
}

export function applyTheme(theme: Theme) {
  current = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Sin almacenamiento (modo privado): se aplica igual.
  }
  paint();
}
