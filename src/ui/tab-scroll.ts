import { useCallback, useLayoutEffect, useRef } from "react";

/**
 * Each tab keeps its own scroll, though one window scroll serves them all. Call `leave()` before
 * any switch; the tab switched to is scrolled back to where it was left before it paints, inside
 * a swipe's `flushSync` too. `savedOf` tells `useTabSwipe` where to show a neighbour.
 */
export function useTabScroll<T extends string>(
  tab: T,
): { leave: () => void; savedOf: (tab: T) => number } {
  const shown = useRef(tab);
  const saved = useRef(new Map<T, number>());
  useLayoutEffect(() => {
    if (shown.current === tab) return;
    shown.current = tab;
    scrollTo(0, saved.current.get(tab) ?? 0);
  }, [tab]);
  const leave = useCallback(() => {
    saved.current.set(shown.current, scrollY);
  }, []);
  const savedOf = useCallback((of: T) => saved.current.get(of) ?? 0, []);
  return { leave, savedOf };
}
