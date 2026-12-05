/* ============ THEME ============
   "os" follows prefers-color-scheme (no data-theme attribute); "light"/"dark" force one.
   A per-browser display preference, so it lives in its own localStorage key, not in state
   (and never reaches a backup). index.html applies it before first paint; Settings renders
   the segmented control (appearanceHtml). */
const THEME_KEY = "money-tracker-theme";
const THEME_CHOICES = [
  [
    "os",
    "OS",
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6" /><path d="M8 2a6 6 0 0 0 0 12z" fill="currentColor" /></svg>',
  ],
  [
    "light",
    "Light",
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="2.8" /><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1" /></svg>',
  ],
  [
    "dark",
    "Dark",
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 9.6A5.8 5.8 0 1 1 6.4 2.5a4.6 4.6 0 0 0 7.1 7.1z" /></svg>',
  ],
];
function currentTheme() {
  return document.documentElement.dataset.theme || "os";
}
function applyTheme(mode) {
  if (mode === "light" || mode === "dark") document.documentElement.dataset.theme = mode;
  else delete document.documentElement.dataset.theme;
}
function showThemeChoice() {
  const cur = currentTheme();
  document.querySelectorAll("#sec-settings [data-theme-choice]").forEach((b) => {
    const on = b.dataset.themeChoice === cur;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
}
function chooseTheme(mode) {
  applyTheme(mode);
  try {
    if (mode === "os") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, mode);
  } catch (e) {
    console.warn("Theme not saved (storage unavailable):", e);
  }
  showThemeChoice();
}
