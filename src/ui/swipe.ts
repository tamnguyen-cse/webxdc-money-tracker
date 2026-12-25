/**
 * Phone swipes: a sideways drag switches tab, a downward drag on a record's
 * read-only page closes it. These are the decisions; the hooks move the page.
 */

/** Tab swipe: px before a direction locks, how much more sideways than down, edge band, … */
export const TAB_SWIPE = { lock: 10, ratio: 1.2, edge: 20, commit: 0.33, flick: 0.5, ms: 280 };

/** Page swipe down: the same lock, plus the flick needs 36 px within the last 100 ms. */
export const SHEET_SWIPE = {
  lock: 10,
  ratio: 1.2,
  commit: 0.33,
  flick: 0.5,
  minFlick: 36,
  windowMs: 100,
  ms: 220,
};

/** Phones only: wider screens have the dock and the keyboard. */
export const PHONE = "(max-width: 760px)";

export type Lock = "" | "sideways" | "down" | "other";

/** Which way a drag goes, once it has moved past `lock` px; "" until then. */
export function lockDirection(dx: number, dy: number, lock = TAB_SWIPE.lock): Lock {
  if (Math.abs(dx) < lock && Math.abs(dy) < lock) return "";
  if (Math.abs(dx) > TAB_SWIPE.ratio * Math.abs(dy)) return "sideways";
  if (dy > SHEET_SWIPE.ratio * Math.abs(dx)) return "down";
  return "other";
}

/**
 * The tab a released sideways drag lands on: the neighbour when the drag went a third of the
 * width, or was flicked that way; else the same tab. `v` is px/ms at release.
 */
export function swipeTarget(
  tab: number,
  tabs: number,
  dx: number,
  v: number,
  width: number,
): number {
  const next = tab + (dx < 0 ? 1 : -1);
  if (next < 0 || next >= tabs || !dx) return tab;
  const far = Math.abs(dx) > TAB_SWIPE.commit * width;
  const flick = Math.abs(v) > TAB_SWIPE.flick && Math.sign(v) === Math.sign(dx);
  return far || flick ? next : tab;
}

/** How far the page follows the finger: a quarter as far where there is no tab that way. */
export const swipeOffset = (tab: number, tabs: number, dx: number): number => {
  const next = tab + (dx < 0 ? 1 : -1);
  return next < 0 || next >= tabs ? dx * 0.25 : dx;
};

export type Sample = { y: number; at: number };

/** Keeps the samples of the last `windowMs`, at least two. */
export function pushSample(samples: Sample[], y: number, at: number): void {
  samples.push({ y, at });
  while (samples.length > 2 && at - samples[0].at > SHEET_SWIPE.windowMs) samples.shift();
}

/** Downward speed in px/ms over the last `windowMs`; 0 when the finger has stopped. */
export function sampleVelocity(samples: readonly Sample[], now: number): number {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  if (now - last.at > SHEET_SWIPE.windowMs) return 0;
  let first = samples[0];
  for (let i = samples.length - 2; i >= 0; i--) {
    first = samples[i];
    if (now - first.at >= SHEET_SWIPE.windowMs) break;
  }
  return (last.y - first.y) / Math.max(1, last.at - first.at);
}

/** Whether a released downward drag closes the page: a third of its height, or a flick. */
export function closesSheet(dy: number, maxDy: number, v: number, height: number): boolean {
  const far = dy > SHEET_SWIPE.commit * height;
  const flick = dy >= SHEET_SWIPE.minFlick && dy >= maxDy - 12 && v > SHEET_SWIPE.flick;
  return far || flick;
}

/** Reduced Motion: a swipe still lands, but nothing follows the finger. */
export const reducedMotion = (): boolean =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
