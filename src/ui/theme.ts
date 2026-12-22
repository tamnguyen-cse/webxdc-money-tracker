/**
 * OS / Light / Dark. A per-device display choice, so it has its own localStorage key (the
 * app's `<slug>-theme`) and never reaches the data or a backup. The app's `src/index.html`
 * applies the saved choice before first paint; `dark:` follows `data-theme` through the
 * `@custom-variant` in its `styles.css`.
 */

export type Theme = "os" | "light" | "dark";

/** The three choices, in the order Settings shows them. */
export const THEMES: readonly { value: Theme; label: string }[] = [
  { value: "os", label: "OS" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** The theme the page shows now. */
export function currentTheme(): Theme {
  const t = document.documentElement.dataset.theme;
  return t === "light" || t === "dark" ? t : "os";
}

/** Shows `mode` at once and remembers it on this device under `key`. */
export function chooseTheme(mode: Theme, key: string): void {
  if (mode === "os") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = mode;
  try {
    if (mode === "os") localStorage.removeItem(key);
    else localStorage.setItem(key, mode);
  } catch (error) {
    console.warn("Theme not saved (storage unavailable):", error);
  }
}
