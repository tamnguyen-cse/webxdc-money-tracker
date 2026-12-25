import { useEffect, useRef } from "react";

import { isTyping, overTab } from "@/ui/overlay";

type Keys = {
  /** How many tabs the dock has: 1–n switch between them. */
  tabs: number;
  onTab: (index: number) => void;
  onSettings: () => void;
  onHelp?: () => void;
};

/** Only what is on screen: every tab stays mounted, the others `hidden`. */
const onScreen = (selector: string): HTMLElement[] =>
  [...document.querySelectorAll<HTMLElement>(`section:not([hidden]) ${selector}`)].filter(
    (el) => el.offsetParent !== null,
  );

function act(el: HTMLElement | null | undefined, how: "click" | "focus"): boolean {
  el?.[how]();
  return !!el;
}

function moveRow(step: 1 | -1): boolean {
  const rows = onScreen("[data-row]");
  const at = rows.findIndex((row) => row === document.activeElement);
  const next = at < 0 ? rows[0] : rows[Math.max(0, Math.min(rows.length - 1, at + step))];
  return act(next, "focus");
}

function deleteRow(): boolean {
  const row = document.activeElement?.closest("[data-row]");
  return act(row?.parentElement?.querySelector<HTMLElement>("[data-act=delete]"), "click");
}

/** What each key presses; false when there is nothing on screen for it. */
const PRESS: Record<string, () => boolean> = {
  n: () => act(onScreen("[data-act=new]")[0], "click"),
  "/": () => act(onScreen("input[type=search]")[0], "focus"),
  ArrowDown: () => moveRow(1),
  ArrowUp: () => moveRow(-1),
  Delete: deleteRow,
  Backspace: deleteRow,
};

/** Runs the key's action, or returns false when the key means nothing here. */
function press(key: string, { tabs, onTab, onSettings, onHelp }: Keys): boolean {
  const index = Number(key) - 1;
  if (index >= 0 && index < tabs) {
    onTab(index);
    return true;
  }
  const open = key === "," ? onSettings : key === "?" ? onHelp : undefined;
  if (open) {
    open();
    return true;
  }
  return PRESS[key === "N" ? "n" : key]?.() ?? false;
}

/**
 * The keys of a tab: 1–n switch, `,` Settings, N new, `/` search, ↑ ↓ between rows, Delete on a
 * row, `?` Help. Each presses the button a mouse would, so a key never does what the screen does
 * not offer (no + on the archive shelf, no N). Off while a field, page or dialog has the keys.
 */
export function useTabKeys(keys: Keys): void {
  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (isTyping(target) || overTab()) return;
      // A radio group and a slider move with the arrows themselves.
      if (target?.matches("input") && event.key.startsWith("Arrow")) return;
      if (press(event.key, latest.current)) event.preventDefault();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
}
