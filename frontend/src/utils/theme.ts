export type Theme = "light" | "dark";

const THEME_KEY = "theme";
const TRANSITION_CLASS = "theme-transition";
const TRANSITION_DURATION_MS = 280;

let transitionTimer: number | null = null;

// zapisany wybór użytkownika, a jeśli go nie ma — ustawienie systemu
export function getTheme(): Theme {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

// <html data-theme="..."> przełącza zmienne z index.css
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  const prev = root.dataset.theme;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (prev && prev !== theme && !reduceMotion) {
    if (transitionTimer !== null) window.clearTimeout(transitionTimer);
    root.classList.add(TRANSITION_CLASS);
    // wymuszenie przeliczenia stylów przed zmianą data-theme, żeby animacja wystartowała równo od pierwszej klatki
    void root.offsetWidth;
    transitionTimer = window.setTimeout(() => {
      root.classList.remove(TRANSITION_CLASS);
      transitionTimer = null;
    }, TRANSITION_DURATION_MS);
  }

  root.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
}
