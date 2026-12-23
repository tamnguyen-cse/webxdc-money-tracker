import type { ReactNode } from "react";
import {
  BackMenu,
  FilterIcon,
  PlusIcon,
  SearchIcon,
  GlassButton,
  GlassInput,
  GlassMenuContent,
  GlassMenuTrigger,
  TINTED_FILL,
} from "@/ui";

/**
 * A list's 48 px row on the band: search, the filter menu, and New. The adapter's `ListTools`
 * with one difference: New is left out on the Archive or Completed shelf. Search and New are
 * clear glass like the card; the menu's trigger stays filled, so the list it opens never shows
 * the page through its rows.
 */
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
  /** Left out while the Archive or Completed shelf shows: nothing new goes there. */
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
      <BackMenu>
        <GlassMenuTrigger
          aria-label={filtered ? "Filters (on)" : "Filters"}
          data-glass-fill=""
          className={`w-12 !px-0 ${TINTED_FILL}`}
        >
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
      </BackMenu>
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
