import { FX_KEY } from "@/lib/fx";
import { type AppState, STORAGE_KEY, countsLine } from "@/lib/model";
import { NOTICE_KEY } from "@/lib/notice";

/** The theme's own key: per device, outside the data and backups (`chooseTheme`). */
export const THEME_KEY = "money-tracker-theme";
/** The layout of the lists on a wide screen, per device as well (`useListLayout`). */
export const LAYOUT_KEY = "money-tracker-layout";

/**
 * Every localStorage key this app writes. Erase clears exactly these; a new key joins here.
 * "money-tracker-cols" is the Prism build's list layout and "money-tracker-v1" the data's key
 * before accounts; neither is written any more, both are still erased.
 */
export const APP_KEYS = [
  STORAGE_KEY,
  THEME_KEY,
  LAYOUT_KEY,
  FX_KEY,
  NOTICE_KEY,
  "money-tracker-cols",
  "money-tracker-v1",
];

/* localStorage holds about 5 MB per origin. Sizes are in characters, which is what browsers
   count against the quota. */
const STORAGE_QUOTA = 5 * 1024 * 1024;

export function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function storageUse(): { app: number; all: number } {
  let app = 0;
  let all = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i) ?? "";
    const n = k.length + (localStorage.getItem(k) ?? "").length;
    all += n;
    if (APP_KEYS.includes(k)) app += n;
  }
  return { app, all };
}

/** "3 accounts · 12 transactions · 2 splits · 4.1 KB · 4.9 MB available", and whether it is nearly full. */
export function storageLine(state: AppState): { text: string; full: boolean } {
  try {
    const use = storageUse();
    const free = Math.max(0, STORAGE_QUOTA - use.all);
    return {
      text: `${countsLine(state)} · ${fmtSize(use.app)} · ${fmtSize(free)} available`,
      full: use.all / STORAGE_QUOTA >= 0.7,
    };
  } catch (error) {
    return {
      text: `Storage size unavailable: ${error instanceof Error ? error.message : String(error)}`,
      full: false,
    };
  }
}

/** Clears every key of the app; the caller reloads into a fresh install. */
export function eraseAll(): void {
  for (const k of APP_KEYS) localStorage.removeItem(k);
}
