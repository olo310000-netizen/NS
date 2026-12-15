/** Tema de la app (Ajustes): Claro, Oscuro o Automático (sigue al sistema). Se guarda en settings con la clave «theme». */
export const themes = ['light', 'dark', 'auto'] as const;
export type Theme = (typeof themes)[number];

export const themeLabels: Record<Theme, string> = { light: 'Claro', dark: 'Oscuro', auto: 'Automático' };
/** Color de la barra del navegador y de la app instalada (--rail de theme.css; también en web/index.html y en el manifest). */
export const barColors = { light: '#f0eee6', dark: '#191a16' } as const;

/** Lo guardado (en D1 o en el navegador); si no es válido, Automático. */
export function parseTheme(value: unknown): Theme {
  return themes.includes(value as Theme) ? (value as Theme) : 'auto';
}

/** El tema que se ve: Claro y Oscuro mandan; Automático sigue al sistema. */
export function resolveTheme(theme: Theme, systemDark: boolean): 'light' | 'dark' {
  if (theme === 'auto') return systemDark ? 'dark' : 'light';
  return theme;
}
