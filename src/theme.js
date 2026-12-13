import { readPreference, writePreference } from './preferences.js';

// Themes are defined by CSS variables, so new palettes do not affect editor logic.
const THEMES = new Set(['paper', 'warm', 'dark']);
export function initTheme(select) {
  const stored = readPreference('banye.theme', 'inkstone.theme');
  const apply = value => {
    const theme = THEMES.has(value) ? value : 'paper';
    document.documentElement.dataset.theme = theme;
    select.value = theme;
    writePreference('banye.theme', theme);
  };
  select.addEventListener('change', () => apply(select.value));
  apply(stored);
}
