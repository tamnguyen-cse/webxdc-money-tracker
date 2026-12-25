/**
 * The top of a list tab, the same on every tab: one colour band holding the page's heading (icon,
 * title, a line of what the page holds), a glass summary card of what is happening now, then the
 * tab's tools in one row: search, the utilities menu, +. A user finds the summary, the search and
 * New in the same place on each tab.
 */
import type { ReactNode } from "react";

import { BackMenu } from "@/ui/back-popups";
import { TINTED, TINTED_FILL } from "@/ui/glass";
import { FilterIcon, PlusIcon, SearchIcon } from "@/ui/icons";
import { GlassButton, GlassCard } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassMenuContent, GlassMenuTrigger } from "@/components/liquid-glass/glass-menu";

/* wise-cart's band: a base colour and three large circles clipped to it, so the glass on it has
   shapes to bend. Dark theme takes deep shades, kept below the page's brightest text; light theme
   keeps the bright ones. Base first, then the three circles. */
const TONES = {
  indigo: [
    "bg-indigo-600 dark:bg-indigo-900",
    "bg-fuchsia-500 dark:bg-fuchsia-800",
    "bg-sky-400 dark:bg-sky-800",
    "bg-amber-300 dark:bg-amber-800",
  ],
  blue: [
    "bg-blue-600 dark:bg-blue-900",
    "bg-sky-400 dark:bg-sky-700",
    "bg-indigo-400 dark:bg-indigo-700",
    "bg-cyan-300 dark:bg-cyan-800",
  ],
  emerald: [
    "bg-emerald-600 dark:bg-emerald-900",
    "bg-teal-400 dark:bg-teal-700",
    "bg-lime-300 dark:bg-lime-800",
    "bg-sky-500 dark:bg-sky-800",
  ],
  orange: [
    "bg-orange-500 dark:bg-orange-900",
    "bg-rose-500 dark:bg-rose-800",
    "bg-yellow-300 dark:bg-amber-700",
    "bg-violet-500 dark:bg-violet-800",
  ],
  pink: [
    "bg-pink-500 dark:bg-pink-900",
    "bg-rose-400 dark:bg-rose-800",
    "bg-fuchsia-400 dark:bg-fuchsia-800",
    "bg-amber-300 dark:bg-amber-800",
  ],
  violet: [
    "bg-violet-600 dark:bg-violet-900",
    "bg-fuchsia-500 dark:bg-fuchsia-800",
    "bg-sky-400 dark:bg-sky-800",
    "bg-amber-300 dark:bg-amber-800",
  ],
} as const;

export type HeroTone = keyof typeof TONES;

/* The card and the tools are clear glass, as wise-cart's: they bend the circles behind them.
   Clear glass takes its tone from its ancestors' colour, so the band's colour sits on a child
   layer behind them, never on the section: on an ancestor, the card went dark on blue and green
   but light on orange, one theme with two looks. With the band out of the ancestors the tone
   follows the page, so the theme. They scroll with the page, so they keep their picture of it
   while scrolling: clear glass that stays put over a moving page takes a new one every frame. */
export function TabHero({
  tone,
  icon,
  title,
  summary,
  kicker,
  stats,
  children,
}: {
  tone: HeroTone;
  /** The page's icon, beside its title. */
  icon: ReactNode;
  /** The page's title: the band is the page's heading. */
  title: string;
  /** The line under the title: what the page holds. The card's figures never repeat it. */
  summary: string;
  /** The card's small heading: the subject of the figures, never the page's name again. */
  kicker: string;
  /** Two or four figures, two to a row, or all in one on a wide screen; "—" for one with no value, never a 0 that reads as data. */
  stats: readonly { value: string; label: string }[];
  /** The tools row: `ListTools`, a range's tabs, or a page's main action. */
  children?: ReactNode;
}) {
  const [base, a, b, c] = TONES[tone];
  return (
    <section className="relative isolate mb-4 flex flex-col gap-3 rounded-3xl p-3 sm:p-4">
      <div
        aria-hidden="true"
        className={`absolute inset-0 -z-10 overflow-hidden rounded-3xl ${base}`}
      >
        <span className={`absolute -top-10 -left-6 size-40 rounded-full ${a}`} />
        <span className={`absolute top-6 right-4 size-28 rounded-full ${b}`} />
        <span className={`absolute -bottom-12 left-1/3 size-36 rounded-full ${c}`} />
      </div>
      <div className="flex items-center gap-3 px-1 pt-1 text-white">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/20 [&_svg]:size-6">
          {icon}
        </span>
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">{title}</h1>
          <p className="truncate text-sm text-white/80">{summary}</p>
        </div>
      </div>
      <GlassCard className="w-full p-4">
        <p className="mb-2 truncate text-xs font-semibold tracking-wide uppercase opacity-70">
          {kicker}
        </p>
        <div
          className={`grid grid-cols-2 gap-3 ${
            stats.length === 4
              ? "[@media(min-width:768px)_and_(min-height:500px)]:grid-cols-4"
              : ""
          }`}
        >
          {stats.map((s) => (
            <div key={s.label} className="min-w-0">
              <p className="truncate text-xl font-semibold tracking-tight tabular-nums">
                {s.value}
              </p>
              <p className="truncate text-xs opacity-70">{s.label}</p>
            </div>
          ))}
        </div>
      </GlassCard>
      {children}
    </section>
  );
}

/**
 * The hero's tools: search, the utilities menu (`menu` holds its groups) and New. Search and New
 * are clear glass like the card. The menu's trigger stays filled (`data-glass-fill`): the list it
 * opens takes the trigger's colour, and a clear list showed the cards under it through its rows.
 * On a record's page (`onPage`) search and New are filled too: a flat page gives clear glass
 * nothing to bend.
 */
export function ListTools({
  query,
  onQuery,
  searchLabel,
  menu,
  menuChanged,
  newLabel,
  onNew,
  onPage = false,
}: {
  query: string;
  onQuery: (q: string) => void;
  searchLabel: string;
  /** `GlassMenuGroup`s, in the order of RULES.md §5: Show, filters, Sort, Reset filters. */
  menu: ReactNode;
  /** True when the menu's choices differ from their defaults: a dot marks its button. */
  menuChanged: boolean;
  newLabel: string;
  /** Null on the archive shelf, where nothing new goes: no +. */
  onNew: (() => void) | null;
  /** On a record's page rather than on a tab's colour band. */
  onPage?: boolean;
}) {
  const material = onPage ? "tinted" : "clear";
  const fill = onPage ? TINTED : "";
  return (
    <div className="flex items-center gap-2">
      <GlassInput
        size="lg"
        material={material}
        type="search"
        aria-label={searchLabel}
        placeholder={`${searchLabel}…`}
        clearLabel="Clear search"
        start={<SearchIcon />}
        value={query}
        onValueChange={onQuery}
        className={`min-w-0 flex-1 ${fill}`}
      />
      <BackMenu>
        <GlassMenuTrigger
          aria-label={menuChanged ? "Filters (changed)" : "Filters"}
          data-glass-fill=""
          className={`w-12 !px-0 ${TINTED_FILL}`}
        >
          <span className="relative">
            <FilterIcon />
            {menuChanged && (
              <span className="absolute -top-1 -right-1.5 size-2 rounded-full bg-[#3291FF]" />
            )}
          </span>
        </GlassMenuTrigger>
        <GlassMenuContent align="end" className="min-w-56">
          {menu}
        </GlassMenuContent>
      </BackMenu>
      {onNew && (
        <GlassButton
          size="lg"
          material={material}
          data-act="new"
          aria-label={newLabel}
          icon={<PlusIcon />}
          className={`w-12 !px-0 ${fill}`}
          onClick={onNew}
        />
      )}
    </div>
  );
}
