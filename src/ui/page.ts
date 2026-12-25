/**
 * Full-screen pages over a tab: a record's page and its editor.
 */
import { useEffect, useSyncExternalStore } from "react";

let holders = 0;
const listeners = new Set<() => void>();

/* An attribute with its own rule, not the inline `overflow`: the kit's dialogs save and restore
   that one as they close, and a page opened during a dialog's exit kept the kit's "hidden" for
   good, so the app could not scroll until a reload. */
if (typeof document !== "undefined") {
  const rule = document.createElement("style");
  rule.textContent = "html[data-page-open] { overflow: hidden }";
  document.head.append(rule);
}

function hold(change: 1 | -1): void {
  holders += change;
  document.documentElement.toggleAttribute("data-page-open", holders > 0);
  for (const listener of listeners) listener();
}

/**
 * Whether a full-screen page is open. The shell hides its own bar's glass meanwhile: buttons that
 * close to the page's Edit and Save melted into them.
 */
export function usePageOpen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    isPageOpen,
  );
}

/** The same, read once: a page that replaces another one comes in without the entry motion. */
export const isPageOpen = (): boolean => holders > 0;

/**
 * While `open`, the page behind cannot scroll: a page is the app's own fixed layer, not a kit
 * dialog, so nothing else stops a wheel or drag over its bar, or over a page too short to
 * scroll, from moving the list under it. Counted, so a view handing over to its editor in one
 * switch never unlocks the page. `overflow: hidden` keeps the scroll position.
 */
export function usePageLock(open: boolean): void {
  useEffect(() => {
    if (!open) return;
    hold(1);
    return () => hold(-1);
  }, [open]);
}
