export type Theme = "light" | "dark";

const THEME_KEY = "theme";

// zapisany wybór użytkownika, a jeśli go nie ma — ustawienie systemu
export function getTheme(): Theme {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

// <html data-theme="..."> przełącza zmienne z index.css
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
}
