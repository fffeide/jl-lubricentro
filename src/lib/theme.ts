/** Tema como en Tábora: claro de día y oscuro de 20 a 7, salvo que la persona elija uno. */
export type Theme = 'light' | 'dark';
const KEY = 'jl:tema';
const DARK_FROM = 20;
const DARK_TO = 7;

const byHour = (d = new Date()): Theme => (d.getHours() >= DARK_FROM || d.getHours() < DARK_TO ? 'dark' : 'light');

export function readTheme(): Theme {
  try { const v = localStorage.getItem(KEY); if (v === 'light' || v === 'dark') return v; } catch { /* sin almacenamiento */ }
  return byHour();
}

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#15110e' : '#f3ebdf');
}

export function setTheme(t: Theme) {
  try { localStorage.setItem(KEY, t); } catch { /* sin almacenamiento */ }
  applyTheme(t);
  window.dispatchEvent(new CustomEvent('jl:tema', { detail: t }));
}

/** Sigue el horario mientras la persona no eligió: revisa cada minuto. */
export function startTheme() {
  applyTheme(readTheme());
  window.setInterval(() => applyTheme(readTheme()), 60_000);
}
