import {
  GlassMenuGroup,
  GlassMenuItem,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSeparator,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
} from "@/ui";

/* The parts of a list's filter menu, in the order of RULES.md §5: Show, filters, Sort, Reset
   filters. */

export type FilterOption = { value: string; label: string };

/** Which shelf shows: the records in use, or the ones put away. */
export function ShowFilter({
  shelf,
  onShelf,
  active,
  shelved,
}: {
  shelf: boolean;
  onShelf: (shelf: boolean) => void;
  /** "Active (3)". */
  active: string;
  shelved: string;
}) {
  return (
    <GlassMenuGroup>
      <GlassMenuLabel>Show</GlassMenuLabel>
      <GlassMenuRadioGroup
        value={shelf ? "shelf" : "active"}
        onValueChange={(v: string) => onShelf(v === "shelf")}
      >
        <GlassMenuRadioItem value="active">{active}</GlassMenuRadioItem>
        <GlassMenuRadioItem value="shelf">{shelved}</GlassMenuRadioItem>
      </GlassMenuRadioGroup>
    </GlassMenuGroup>
  );
}

const ALL = "*";

/** One filter as a submenu that names its choice; `all` words no choice (""). */
export function SubFilter({
  label,
  all,
  value,
  options,
  onPick,
}: {
  label: string;
  all: string;
  value: string;
  options: readonly FilterOption[];
  onPick: (value: string) => void;
}) {
  const chosen = options.find((o) => o.value === value);
  return (
    <GlassMenuSub>
      <GlassMenuSubTrigger>
        {label}
        {chosen ? `: ${chosen.label}` : ""}
      </GlassMenuSubTrigger>
      <GlassMenuSubContent className="max-h-80 overflow-y-auto">
        <GlassMenuRadioGroup
          value={value || ALL}
          onValueChange={(v: string) => onPick(v === ALL ? "" : v)}
        >
          <GlassMenuRadioItem value={ALL}>{all}</GlassMenuRadioItem>
          {options.map((o) => (
            <GlassMenuRadioItem key={o.value} value={o.value}>
              {o.label}
            </GlassMenuRadioItem>
          ))}
        </GlassMenuRadioGroup>
      </GlassMenuSubContent>
    </GlassMenuSub>
  );
}

export function SortFilter<T extends string>({
  value,
  options,
  onPick,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onPick: (value: T) => void;
}) {
  return (
    <GlassMenuSub>
      <GlassMenuSubTrigger>
        Sort: {options.find((o) => o.value === value)?.label}
      </GlassMenuSubTrigger>
      <GlassMenuSubContent>
        <GlassMenuRadioGroup value={value} onValueChange={(v: string) => onPick(v as T)}>
          {options.map((o) => (
            <GlassMenuRadioItem key={o.value} value={o.value}>
              {o.label}
            </GlassMenuRadioItem>
          ))}
        </GlassMenuRadioGroup>
      </GlassMenuSubContent>
    </GlassMenuSub>
  );
}

/** Shown once a choice differs from its default; the search text stays. */
export function ResetFilters({ changed, onReset }: { changed: boolean; onReset: () => void }) {
  if (!changed) return null;
  return (
    <>
      <GlassMenuSeparator />
      <GlassMenuItem onSelect={onReset}>Reset filters</GlassMenuItem>
    </>
  );
}

/** How a list of named records is ordered. */
export type NameSort = "name" | "recent";
export const NAME_SORTS = [
  { value: "name", label: "A–Z" },
  { value: "recent", label: "Last changed" },
] as const satisfies readonly { value: NameSort; label: string }[];

type Named = { name: string; updated: string };
export const BY_NAME_SORT: Record<NameSort, (a: Named, b: Named) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  recent: (a, b) => b.updated.localeCompare(a.updated) || a.name.localeCompare(b.name),
};

/** The one line in place of an empty list (RULES.md §5). `noun` is the plural. */
export function emptyText(
  noun: string,
  f: { query: string; filtered: boolean; shelf: boolean; shelfText?: string },
): string {
  const query = f.query.trim();
  if (query) return `No ${noun} match “${query}”.`;
  if (f.filtered) return `No ${noun} match these filters.`;
  if (f.shelf) return f.shelfText ?? "Nothing archived.";
  return `No ${noun} yet. Add one with +.`;
}

/** Rows drawn at a time: about two phone screens. */
export const STEP = 20;
