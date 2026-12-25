/**
 * A list of records: cards that open a page, growing as the user scrolls. No page numbers and no
 * "show more" button: search finds a record faster than paging does.
 */
import {
  type Key,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { CloseIcon } from "@/ui/icons";
import { LAYOUT_GRID, type ListLayout } from "@/ui/layout";

/** How far below the screen the end of the list may be before more rows are drawn. */
const AHEAD = "800px";

/**
 * The part of a long list drawn so far. `end` goes on an element after the last row: each time it
 * comes near the screen, `step` more rows are drawn. A new `resetKey` (the search, filter and sort)
 * starts again from the top. A list in groups (days, say) slices with this, then groups `shown`.
 */
export function useGrowing<T>(
  items: readonly T[],
  step: number,
  resetKey: string,
): { shown: readonly T[]; end: RefObject<HTMLDivElement | null> } {
  const [count, setCount] = useState(step);
  const [key, setKey] = useState(resetKey);
  if (key !== resetKey) {
    setKey(resetKey);
    setCount(step);
  }
  const end = useRef<HTMLDivElement>(null);
  const more = count < items.length;
  const grow = useCallback(() => setCount((n) => n + step), [step]);
  useEffect(() => {
    const el = end.current;
    if (!el || !more) return;
    // Watched anew after each step: an observer reports only changes, so an end that is still
    // near the screen after growing would never ask again.
    const watch = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) grow();
      },
      { rootMargin: `0px 0px ${AHEAD} 0px` },
    );
    watch.observe(el);
    return () => watch.disconnect();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `count` is what starts a new watch
  }, [more, count, grow]);
  return { shown: items.slice(0, count), end };
}

/**
 * `RowCard`s drawn `step` at a time as the end comes near: in one column, or on a wide screen as
 * `layout` says.
 */
export function GrowingList<T>({
  items,
  step,
  resetKey,
  layout = "list",
  keyOf,
  children,
}: {
  items: readonly T[];
  /** Rows per step: enough to pass the bottom of a phone. The app picks it. */
  step: number;
  /** Changes with the search, filters and sort. */
  resetKey: string;
  /** From `useListLayout`. Left out where rows must line up, such as amounts and dates. */
  layout?: ListLayout;
  keyOf: (item: T) => Key;
  children: (item: T) => ReactNode;
}) {
  const { shown, end } = useGrowing(items, step, resetKey);
  return (
    <>
      <ul className={`grid grid-cols-[minmax(0,1fr)] gap-2 ${LAYOUT_GRID[layout]}`}>
        {shown.map((item) => (
          <li key={keyOf(item)} className="group relative">
            {children(item)}
          </li>
        ))}
      </ul>
      <div ref={end} aria-hidden="true" />
    </>
  );
}

/**
 * One record: a card that opens its page, with a ✕ at its top right (on hover or keyboard focus,
 * always on touch) that asks to delete it. Goes inside `GrowingList`, or an element with
 * `group relative`.
 */
export function RowCard({
  name,
  onOpen,
  onDelete,
  children,
}: {
  /** The record's name, for the ✕'s label. */
  name: string;
  onOpen: () => void;
  onDelete: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <button
        type="button"
        data-row=""
        onClick={onOpen}
        className="flex h-full w-full min-w-0 cursor-pointer flex-col gap-1.5 rounded-2xl bg-white px-4 py-3.5 pr-12 text-left shadow-sm outline-none hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:bg-neutral-900 dark:hover:bg-neutral-800"
      >
        {children}
      </button>
      <button
        type="button"
        data-act="delete"
        aria-label={`Delete ${name}`}
        title="Delete"
        onClick={onDelete}
        className="absolute top-2 right-2 grid size-8 cursor-pointer place-items-center rounded-full text-neutral-400 opacity-100 outline-none hover:bg-black/5 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-[#3291FF] sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100 dark:hover:bg-white/10 [@media(hover:none)]:opacity-100 [&_svg]:size-4"
      >
        <CloseIcon />
      </button>
    </>
  );
}

/** The one line shown in place of an empty list (RULES.md §5 has the wording). */
export const EmptyPanel = ({ children }: { children: ReactNode }) => (
  <p className="rounded-2xl bg-white px-4 py-8 text-center text-[15px] text-neutral-500 shadow-sm dark:bg-neutral-900">
    {children}
  </p>
);
