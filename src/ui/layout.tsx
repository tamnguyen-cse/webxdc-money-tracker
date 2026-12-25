/**
 * Wide screens: how wide the page is, and how many cards of a list stand side by side. A phone has
 * one column and no choice, held sideways too: that is wide but not tall, so both are asked for.
 */
import { useSyncExternalStore } from "react";

import {
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
} from "@/components/liquid-glass/glass-menu";

/* The same two sizes stand in the class names below, which Tailwind only finds written out. */
const TABLET = "(min-width: 768px) and (min-height: 500px)";
const MONITOR = "(min-width: 1024px) and (min-height: 500px)";

/**
 * The width of the shell's column, which holds the tabs: a phone's column, and wide from a tablet
 * up. What is read or filled in stays `max-w-2xl`: Settings, and `RecordPage` and `EditorPage`.
 */
export const PAGE_COLUMN =
  "mx-auto max-w-2xl [@media(min-width:768px)_and_(min-height:500px)]:max-w-6xl";

const LAYOUTS = [
  { value: "auto", label: "Auto" },
  { value: "list", label: "List" },
  { value: "cards", label: "Cards" },
  { value: "gallery", label: "Gallery" },
] as const;

/** Auto fits as many cards as the width holds; List is 1 column, Cards 2 and Gallery 3. */
export type ListLayout = (typeof LAYOUTS)[number]["value"];

/** A stored layout, or Auto for one this version does not know. */
export const layoutOf = (value: unknown): ListLayout =>
  LAYOUTS.find((l) => l.value === value)?.value ?? "auto";

/**
 * The columns of a `GrowingList`. A tablet has no room for three, so Gallery is two there. Its `!` is
 * for a monitor, which matches both sizes: Tailwind does not put the larger one last.
 */
export const LAYOUT_GRID: Record<ListLayout, string> = {
  auto: "[@media(min-width:768px)_and_(min-height:500px)]:grid-cols-[repeat(auto-fill,minmax(300px,1fr))]",
  list: "",
  cards: "[@media(min-width:768px)_and_(min-height:500px)]:grid-cols-2",
  gallery:
    "[@media(min-width:768px)_and_(min-height:500px)]:grid-cols-2 [@media(min-width:1024px)_and_(min-height:500px)]:grid-cols-3!",
};

const chosen = new Map<string, ListLayout>();
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function read(key: string): ListLayout {
  const known = chosen.get(key);
  if (known) return known;
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(key);
  } catch (error) {
    console.warn("Layout not read (storage unavailable):", error);
  }
  const layout = layoutOf(stored);
  chosen.set(key, layout);
  return layout;
}

function write(key: string, layout: ListLayout): void {
  chosen.set(key, layout);
  try {
    if (layout === "auto") localStorage.removeItem(key);
    else localStorage.setItem(key, layout);
  } catch (error) {
    console.warn("Layout not saved (storage unavailable):", error);
  }
  for (const listener of listeners) listener();
}

/**
 * The layout of the app's lists and a way to change it. One choice for every list, kept on this
 * device under `key` (`<slug>-layout`), outside the data and backups. An Erase
 * that clears the theme's key clears this one too.
 */
export function useListLayout(key: string): [ListLayout, (layout: ListLayout) => void] {
  const layout = useSyncExternalStore(subscribe, () => read(key));
  return [layout, (next) => write(key, next)];
}

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      const media = matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    () => matchMedia(query).matches,
  );
}

/**
 * The Layout submenu of a list's filter menu, after Sort. Nothing on a phone, and no Gallery on a
 * tablet. It does not light the menu's dot, and Reset filters leaves it: it hides no record.
 */
export function LayoutFilter({
  value,
  onPick,
}: {
  value: ListLayout;
  onPick: (layout: ListLayout) => void;
}) {
  const tablet = useMedia(TABLET);
  const monitor = useMedia(MONITOR);
  if (!tablet) return null;
  const shown = value === "gallery" && !monitor ? "cards" : value;
  const options = LAYOUTS.filter((l) => monitor || l.value !== "gallery");
  return (
    <GlassMenuSub>
      <GlassMenuSubTrigger>
        Layout: {options.find((l) => l.value === shown)?.label}
      </GlassMenuSubTrigger>
      <GlassMenuSubContent>
        <GlassMenuRadioGroup value={shown} onValueChange={(v: string) => onPick(layoutOf(v))}>
          {options.map((l) => (
            <GlassMenuRadioItem key={l.value} value={l.value}>
              {l.label}
            </GlassMenuRadioItem>
          ))}
        </GlassMenuRadioGroup>
      </GlassMenuSubContent>
    </GlassMenuSub>
  );
}
