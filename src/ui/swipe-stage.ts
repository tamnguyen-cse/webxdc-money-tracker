/**
 * The neighbouring tabs shown beside the page while a swipe drags it: without them the
 * drag uncovered an empty screen. Every view stays mounted, so a neighbour is its real, hidden
 * section, shown in place for the drag: no copy to draw, and its glass is the live glass.
 */
export type Stage = { panes: Map<number, HTMLElement>; step: number };

/** The space between the page and a neighbour while they slide side by side. */
const GAP = 12;

const PLACED = ["position", "top", "left", "width", "pointer-events"] as const;

/**
 * Shows the tabs on either side of `at` beside `main`'s current section, each scrolled to where
 * it was left (`scrollOf`), so landing on one shows exactly what the drag showed. `main` must be
 * the positioned parent of one `section` per tab, in tab order.
 */
export function openStage(
  main: HTMLElement,
  at: number,
  tabs: number,
  scrollOf: (index: number) => number,
): Stage {
  const sections = main.querySelectorAll<HTMLElement>(":scope > section");
  const width = main.clientWidth;
  const step = width + GAP;
  const panes = new Map<number, HTMLElement>();
  for (const dir of [-1, 1]) {
    const i = at + dir;
    const el = sections[i];
    if (i < 0 || i >= tabs || !el) continue;
    el.removeAttribute("hidden");
    el.style.position = "absolute";
    el.style.top = `${scrollY - scrollOf(i)}px`;
    el.style.left = `${dir * step}px`;
    el.style.width = `${width}px`;
    el.style.pointerEvents = "none";
    panes.set(i, el);
  }
  return { panes, step };
}

/**
 * Puts the neighbours back in the flow. The one switched to (`shown`) stays visible for the
 * switch to take over in the same task; the others are hidden again.
 */
export function closeStage(stage: Stage, shown: number | null): void {
  for (const [i, el] of stage.panes) {
    for (const name of PLACED) el.style.removeProperty(name);
    if (i !== shown) el.setAttribute("hidden", "");
  }
}
