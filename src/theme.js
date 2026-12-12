// Themes are defined by CSS variables, so new palettes do not affect editor logic.
const THEMES = new Set(['paper', 'warm', 'dark']);
export function initTheme(select) {
  let stored;
  try { stored = localStorage.getItem('inkstone.theme'); } catch { /* storage may be unavailable */ }
  const apply = value => {
    const theme = THEMES.has(value) ? value : 'paper';
    document.documentElement.dataset.theme = theme;
    select.value = theme;
    try { localStorage.setItem('inkstone.theme', theme); } catch { /* preference is optional */ }
  };
  select.addEventListener('change', () => apply(select.value));
  apply(stored);
}
