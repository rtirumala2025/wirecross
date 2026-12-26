export type Theme = "dark" | "light";

const THEME_KEY = "wirecross.theme";
const CHANGE_EVENT = "wirecross:theme";

/** Runs in <head> before first paint so a saved light theme never flashes dark. */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="light")document.documentElement.dataset.theme="light"}catch(e){}`;

/** The <html> attribute is the source of truth. Browser only. */
export function getTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

/** Re-applies the saved theme where the <head> script did not run, as on a client-rendered 404. */
export function restoreTheme(): void {
  try {
    if (window.localStorage.getItem(THEME_KEY) === "light" && getTheme() !== "light") setTheme("light");
  } catch {
    // Storage blocked: stay dark.
  }
}

export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage blocked: the choice lasts until reload.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeTheme(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}
