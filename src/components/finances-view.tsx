import { type ReactNode, useState } from "react";

import { AssetRow } from "@/components/asset-row";
import { FinancesWarnings } from "@/components/finances-warnings";
import { HandCoinsIcon } from "@/components/icons";
import {
  BY_NAME_SORT,
  NAME_SORTS,
  type NameSort,
  ResetFilters,
  STEP,
  ShowFilter,
  SortFilter,
  SubFilter,
  emptyText,
} from "@/components/list-filters";
import { KindPill, dealStatus, pawnWords, runDeleteLoan } from "@/components/loan-view";
import { assetsOf } from "@/lib/assets";
import { dealState, dealsOf } from "@/lib/deals";
import { type AssetTotals, type LoanTotals, assetTotals, loanTotals } from "@/lib/ledger";
import { type LoanState, owedNow, shortDate } from "@/lib/loans";
import { type AppState, type Loan, type LoanKind, live, plural, today } from "@/lib/model";
import { type Cur, moneyMinor } from "@/lib/money";
import type { Ctx, Nav } from "@/lib/nav";
import { LAYOUT_KEY } from "@/lib/storage";
import {
  EmptyPanel,
  GlassMenuSeparator,
  GlassTabs,
  GrowingList,
  LayoutFilter,
  type ListLayout,
  ListTools,
  Pill,
  RowCard,
  TabHero,
  useListLayout,
} from "@/ui";

type Section = "loans" | "investments" | "assets";
type Which = "all" | "lent" | "borrowed";

type SectionText = { tab: string; noun: string; kicker: string };
const SECTIONS: Record<Section, SectionText> = {
  loans: {
    tab: "Loans",
    noun: "loan",
    kicker: "Your loans",
  },
  investments: {
    tab: "Investments",
    noun: "investment",
    kicker: "Your investments",
  },
  assets: {
    tab: "Assets",
    noun: "asset",
    kicker: "Your assets",
  },
};
const TABS = (Object.keys(SECTIONS) as Section[]).map((value) => ({
  value,
  label: SECTIONS[value].tab,
}));

/** The person when the deal has a name, its asset, the next due date; else when it started. */
function rowLine(s: AppState, loan: Loan, st: LoanState, asOf: string): string {
  const next = st.next ? `next due ${shortDate(st.next.date, asOf)}` : "";
  const line = [loan.name ? loan.person : "", pawnWords(s, loan), next].filter(Boolean).join(" · ");
  return line || `since ${shortDate(loan.start, asOf)}`;
}

function LoanRow({ loan, ctx, asOf }: { loan: Loan; ctx: Ctx; asOf: string }) {
  const st = dealState(loan, asOf);
  const status = dealStatus(loan, st);
  const label = loan.name || loan.person;
  return (
    <RowCard
      name={label}
      onOpen={() => ctx.go({ kind: "loan", id: loan.id })}
      onDelete={() => void runDeleteLoan(ctx, loan)}
    >
      <span className="flex w-full items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-semibold">{label}</span>
        <span className="shrink-0 font-semibold tabular-nums">
          {moneyMinor(owedNow(st), loan.currency)}
        </span>
      </span>
      <span className="flex flex-wrap gap-1.5">
        <KindPill s={ctx.data} loan={loan} />
        {st.overdueCount > 0 && <Pill colour="orange">Overdue</Pill>}
        {status && <Pill colour={status.colour}>{status.text}</Pill>}
      </span>
      <span className="text-sm text-neutral-500">{rowLine(ctx.data, loan, st, asOf)}</span>
      {loan.notes && (
        <span className="line-clamp-2 text-sm whitespace-pre-line text-neutral-500">
          {loan.notes}
        </span>
      )}
    </RowCard>
  );
}

const WHICH = [
  { value: "lent", label: "Lent" },
  { value: "borrowed", label: "Borrowed" },
];

type FilterState = { which: Which; shelf: boolean; sort: NameSort };
const DEFAULTS: FilterState = { which: "all", shelf: false, sort: "name" };

function FinanceFilters({
  byKind,
  f,
  set,
  changed,
  active,
  archived,
  layout,
  onLayout,
}: {
  /** Offers Lent and Borrowed. */
  byKind: boolean;
  f: FilterState;
  set: (patch: Partial<FilterState>) => void;
  changed: boolean;
  active: number;
  archived: number;
  layout: ListLayout;
  onLayout: (layout: ListLayout) => void;
}) {
  return (
    <>
      <ShowFilter
        shelf={f.shelf}
        onShelf={(shelf) => set({ shelf })}
        active={`Active (${active})`}
        shelved={`Archive (${archived})`}
      />
      <GlassMenuSeparator />
      {byKind && (
        <SubFilter
          label="Kind"
          all="All kinds"
          value={f.which === "all" ? "" : f.which}
          options={WHICH}
          onPick={(v) => set({ which: (v || "all") as Which })}
        />
      )}
      <SortFilter value={f.sort} options={NAME_SORTS} onPick={(sort) => set({ sort })} />
      <LayoutFilter value={layout} onPick={onLayout} />
      <ResetFilters changed={changed} onReset={() => set(DEFAULTS)} />
    </>
  );
}

const dash = (v: number, cur: Cur) => (v ? moneyMinor(v, cur) : "—");

function loanStats(t: LoanTotals, cur: Cur) {
  const net = t.owedToYou || t.youOwe ? moneyMinor(t.owedToYou - t.youOwe, cur) : "—";
  return [
    { value: dash(t.owedToYou, cur), label: "owed to you" },
    { value: dash(t.youOwe, cur), label: "you owe" },
    { value: t.overdue ? String(t.overdue) : "—", label: "overdue" },
    { value: net, label: "net" },
  ];
}

function investmentStats(t: LoanTotals, nextPayout: string | undefined, cur: Cur, asOf: string) {
  return [
    { value: dash(t.putIn, cur), label: "put in" },
    { value: dash(t.returns, cur), label: "returns received" },
    { value: dash(t.worth, cur), label: "worth" },
    { value: nextPayout ? shortDate(nextPayout, asOf) : "—", label: "next payout" },
  ];
}

const assetStats = (t: AssetTotals, cur: Cur) => [
  { value: dash(t.paid, cur), label: "paid for them" },
  { value: t.pawned ? String(t.pawned) : "—", label: "pawned" },
];

type Counts = { count: number; archived: number; missing: number };

/**
 * The line under the title; `nothing` when Finances holds no record at all. The band cuts a long
 * line short, so what an asset's figure leaves out comes before the archived ones.
 */
export function summaryLine(section: Section, nothing: boolean, c: Counts): string {
  if (nothing) return "What you lend, owe, invest in and own";
  const count = plural(c.count, SECTIONS[section].noun);
  const archived = c.archived ? `${c.archived} archived` : "";
  if (section === "assets") {
    const have = c.missing === 1 ? "has" : "have";
    const missing = c.missing ? `${plural(c.missing, "price")} ${have} no rate` : "";
    return [count, missing, archived].filter(Boolean).join(" · ");
  }
  const missing = c.missing ? `${c.missing} left out (no exchange rate yet)` : "";
  return [count, archived, missing].filter(Boolean).join(" · ");
}

function earliestNext(loans: Loan[], asOf: string): string | undefined {
  return live(loans)
    .map((l) => dealState(l, asOf).next?.date)
    .filter((d): d is string => !!d)
    .sort()[0];
}

/** What + opens: a deal of the kind the section and the Kind filter show, or an asset. */
function newRecord(section: Section, which: Which): Nav {
  if (section === "assets") return { kind: "asset-edit", id: null };
  const lending = which === "borrowed" ? "borrowed" : "lent";
  const kind0: LoanKind = section === "investments" ? "invested" : lending;
  return { kind: "loan-edit", id: null, fromView: false, kind0 };
}

/** One record of a section, whichever kind: what the filters read and its row. */
type Item = {
  id: string;
  archived?: string;
  name: string;
  updated: string;
  words: string;
  kind?: LoanKind;
  row: () => ReactNode;
};

function dealItem(l: Loan, ctx: Ctx, asOf: string): Item {
  return {
    id: l.id,
    archived: l.archived,
    name: l.name || l.person,
    updated: l.updated,
    words: `${l.person} ${l.name || ""} ${l.notes}`,
    kind: l.kind,
    row: () => <LoanRow loan={l} ctx={ctx} asOf={asOf} />,
  };
}

/** The section's records and its band: figures and how many had no rate. */
function sectionOf(ctx: Ctx, section: Section, asOf: string) {
  const { data, rates } = ctx;
  const cur = data.settings.currency;
  if (section === "assets") {
    const t = assetTotals(data, rates, cur, asOf);
    const items = assetsOf(data).map((a): Item => ({
      id: a.id,
      archived: a.archived,
      name: a.name,
      updated: a.updated,
      words: `${a.name} ${a.purpose}`,
      row: () => <AssetRow asset={a} ctx={ctx} asOf={asOf} />,
    }));
    return { items, stats: assetStats(t, cur), missing: t.missing };
  }
  const investing = section === "investments";
  const all = dealsOf(data);
  const deals = all.filter((l) => (l.kind === "invested") === investing);
  const t = loanTotals(all, rates, cur, asOf);
  const stats = investing
    ? investmentStats(t, earliestNext(deals, asOf), cur, asOf)
    : loanStats(t, cur);
  return { items: deals.map((l) => dealItem(l, ctx, asOf)), stats, missing: t.missing };
}

function visible(items: Item[], f: FilterState & { needle: string }): Item[] {
  return items
    .filter((x) => !!x.archived === f.shelf)
    .filter((x) => f.which === "all" || x.kind === f.which)
    .filter((x) => !f.needle || x.words.toLowerCase().includes(f.needle))
    .sort(BY_NAME_SORT[f.sort]);
}

const isEmpty = (s: AppState): boolean => !dealsOf(s).length && !assetsOf(s).length;

export function FinancesView({ ctx }: { ctx: Ctx }) {
  const [section, setSection] = useState<Section>("loans");
  const [q, setQ] = useState("");
  const [f, setF] = useState(DEFAULTS);
  const [layout, setLayout] = useListLayout(LAYOUT_KEY);
  const { items, stats, missing } = sectionOf(ctx, section, today());
  const byKind = section === "loans";
  const which = byKind ? f.which : "all";
  const { shelf, sort } = f;
  const { noun, kicker } = SECTIONS[section];
  const count = live(items).length;
  const archived = items.length - count;
  const list = visible(items, { shelf, which, sort, needle: q.trim().toLowerCase() });
  const changed = shelf || which !== "all" || sort !== DEFAULTS.sort;

  return (
    <>
      <TabHero
        tone="violet"
        icon={<HandCoinsIcon />}
        title="Finances"
        summary={summaryLine(section, isEmpty(ctx.data), { count, archived, missing })}
        kicker={shelf ? "Archive" : kicker}
        stats={
          shelf
            ? [
                { value: String(archived), label: "archived" },
                { value: String(count), label: "active" },
              ]
            : stats
        }
      >
        <FinancesWarnings ctx={ctx} />
        <GlassTabs
          aria-label="Finances section"
          value={section}
          onValueChange={(v) => {
            setSection(v);
            setF((x) => ({ ...x, shelf: false }));
          }}
          options={TABS}
        />
        <ListTools
          query={q}
          onQuery={setQ}
          searchLabel={`Search ${noun}s`}
          menu={
            <FinanceFilters
              byKind={byKind}
              f={f}
              set={(patch) => setF((x) => ({ ...x, ...patch }))}
              changed={changed}
              active={count}
              archived={archived}
              layout={layout}
              onLayout={setLayout}
            />
          }
          menuChanged={changed}
          newLabel={`New ${noun}`}
          onNew={shelf ? null : () => ctx.go(newRecord(section, which))}
        />
      </TabHero>
      {list.length === 0 ? (
        <EmptyPanel>
          {emptyText(`${noun}s`, { query: q, filtered: which !== "all", shelf })}
        </EmptyPanel>
      ) : (
        <GrowingList
          items={list}
          step={STEP}
          resetKey={[section, q, which, shelf, sort].join("|")}
          layout={layout}
          keyOf={(x) => x.id}
        >
          {(x) => x.row()}
        </GrowingList>
      )}
    </>
  );
}
