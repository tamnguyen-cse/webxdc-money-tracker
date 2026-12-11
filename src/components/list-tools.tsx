import type { ReactNode } from "react";

import { FilterIcon, PlusIcon, SearchIcon } from "@/components/icons";
import { GlassButton } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import {
  GlassMenu,
  GlassMenuContent,
  GlassMenuTrigger,
} from "@/components/liquid-glass/glass-menu";

/** A list's 48 px row on the hero: search, the filter menu, and New. */
export function ListTools({
  query,
  onQuery,
  filters,
  filtered,
  newLabel,
  onNew,
}: {
  query: string;
  onQuery: (q: string) => void;
  filters: ReactNode;
  filtered: boolean;
  newLabel: string;
  /** Left out while the archive shows: nothing new goes there. */
  onNew: (() => void) | null;
}) {
  return (
    <div className="flex items-center gap-2">
      <GlassInput
        size="lg"
        aria-label="Search"
        placeholder="Search"
        clearLabel="Clear search"
        start={<SearchIcon />}
        value={query}
        onValueChange={(v: string) => onQuery(v)}
        className="min-w-0 flex-1"
      />
      <GlassMenu>
        <GlassMenuTrigger aria-label={filtered ? "Filters (on)" : "Filters"} className="w-12 px-0">
          <span className="relative">
            <FilterIcon />
            {filtered && (
              <span className="absolute -top-1 -right-1.5 size-2 rounded-full bg-[#3291FF]" />
            )}
          </span>
        </GlassMenuTrigger>
        <GlassMenuContent align="end" className="min-w-56">
          {filters}
        </GlassMenuContent>
      </GlassMenu>
      {onNew && (
        <GlassButton
          size="lg"
          aria-label={newLabel}
          icon={<PlusIcon />}
          className="w-12 !px-0"
          onClick={onNew}
        />
      )}
    </div>
  );
}

/** "Show more" under a long list: it grows by a page at a time, so the page never holds hundreds of rows. */
export const PAGE = 50;

export function ShowMore({
  shown,
  total,
  onMore,
}: {
  shown: number;
  total: number;
  onMore: () => void;
}) {
  if (shown >= total) return null;
  return (
    <button
      type="button"
      onClick={onMore}
      className="mt-2 h-11 w-full rounded-2xl bg-white text-[15px] font-medium shadow-sm dark:bg-neutral-900"
    >
      Show {Math.min(PAGE, total - shown)} more of {total - shown}
    </button>
  );
}
