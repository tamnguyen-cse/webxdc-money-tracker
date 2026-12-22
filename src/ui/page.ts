/**
 * Full-screen pages over a tab: a record's page and its editor.
 */
import { useEffect } from "react";

let holders = 0;
let before = "";

/**
 * While `open`, the page behind cannot scroll: a page is the app's own fixed layer, not a kit
 * dialog, so nothing else stops a wheel or drag over its bar, or over a page too short to
 * scroll, from moving the list under it. Counted, so a view handing over to its editor in one
 * switch never unlocks the page. `overflow: hidden` keeps the scroll position.
 */
export function usePageLock(open: boolean): void {
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    if (holders === 0) {
      before = root.style.overflow;
      root.style.overflow = "hidden";
    }
    holders += 1;
    return () => {
      holders -= 1;
      if (holders === 0) root.style.overflow = before;
    };
  }, [open]);
}
