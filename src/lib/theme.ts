/** Tema claro ou escuro: vive no atributo `data-theme` do <html> e a escolha fica guardada neste navegador. */
export const THEME_KEY = "conciliacao-dma-theme";
export type Theme = "light" | "dark";

/** Roda no <head>, antes da pintura, para a página já nascer no tema escolhido, sem piscar. */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem('${THEME_KEY}');document.documentElement.dataset.theme=t==='dark'?'dark':'light'}catch(e){document.documentElement.dataset.theme='light'}`;

export function readTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
}
