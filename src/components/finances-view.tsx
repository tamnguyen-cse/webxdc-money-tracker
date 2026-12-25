import { useState } from "react";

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
import { dealState, dealsOf } from "@/lib/deals";
import { type LoanTotals, loanTotals } from "@/lib/ledger";
import { type LoanState, owedNow, shortDate } from "@/lib/loans";
import { type AppState, type Loan, type LoanKind, live, plural, today } from "@/lib/model";
import { type Cur, moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import { LAYOUT_KEY } from "@/lib/storage";
import {
  EmptyPanel,
  GlassMenuSeparator,
  GrowingList,
  LayoutFilter,
  type ListLayout,
  ListTools,
  Pill,
  RowCard,
  TabHero,
  useListLayout,
} from "@/ui";

export type Which = "all" | LoanKind;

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

const KINDS: { value: LoanKind; label: string }[] = [
  { value: "lent", label: "Lent" },
  { value: "borrowed", label: "Borrowed" },
  { value: "invested", label: "Invested" },
];

type FilterState = { which: Which; shelf: boolean; sort: NameSort };
const DEFAULTS: FilterState = { which: "all", shelf: false, sort: "name" };

type FiltersProps = {
  f: FilterState;
  set: (patch: Partial<FilterState>) => void;
  changed: boolean;
  active: number;
  archived: number;
  layout: ListLayout;
  onLayout: (layout: ListLayout) => void;
};

function Filters({ f, set, changed, active, archived, layout, onLayout }: FiltersProps) {
  return (
    <>
      <ShowFilter
        shelf={f.shelf}
        onShelf={(shelf) => set({ shelf })}
        active={`Active (${active})`}
        shelved={`Archive (${archived})`}
      />
      <GlassMenuSeparator />
      <SubFilter
        label="Kind"
        all="All kinds"
        value={f.which === "all" ? "" : f.which}
        options={KINDS}
        onPick={(v) => set({ which: (v || "all") as Which })}
      />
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

/** The band's figures: over every kind, or the ones of the kind that is chosen. */
export function financeStats(
  which: Which,
  t: LoanTotals,
  nextPayout: string | undefined,
  cur: Cur,
  asOf: string,
) {
  if (which === "invested") return investmentStats(t, nextPayout, cur, asOf);
  if (which !== "all") return loanStats(t, cur);
  const overdue = t.overdue + t.overdueInvested;
  return [
    { value: dash(t.owedToYou, cur), label: "owed to you" },
    { value: dash(t.youOwe, cur), label: "you owe" },
    { value: dash(t.putIn, cur), label: "invested" },
    { value: overdue ? String(overdue) : "—", label: "overdue" },
  ];
}

type Counts = { count: number; archived: number; missing: number };

/** The line under the title. */
export function summaryLine(c: Counts): string {
  if (!c.count && !c.archived) return "What you lend, owe and invest";
  const archived = c.archived ? `${c.archived} archived` : "";
  const missing = c.missing ? `${c.missing} left out (no exchange rate yet)` : "";
  return [plural(c.count, "deal"), archived, missing].filter(Boolean).join(" · ");
}

function earliestNext(loans: Loan[], asOf: string): string | undefined {
  return live(loans)
    .map((l) => dealState(l, asOf).next?.date)
    .filter((d): d is string => !!d)
    .sort()[0];
}

const named = (l: Loan) => ({ name: l.name || l.person, updated: l.updated });

function visible(deals: Loan[], f: FilterState, q: string): Loan[] {
  const needle = q.trim().toLowerCase();
  return deals
    .filter((l) => !!l.archived === f.shelf)
    .filter((l) => f.which === "all" || l.kind === f.which)
    .filter((l) => `${l.person} ${l.name || ""} ${l.notes}`.toLowerCase().includes(needle))
    .sort((a, b) => BY_NAME_SORT[f.sort](named(a), named(b)));
}

/** The Finances tab: loans, debts and investments, as one list. */
export function FinancesView({ ctx }: { ctx: Ctx }) {
  const [q, setQ] = useState("");
  const [f, setF] = useState(DEFAULTS);
  const [layout, setLayout] = useListLayout(LAYOUT_KEY);
  const asOf = today();
  const cur = ctx.data.settings.currency;
  const deals = dealsOf(ctx.data);
  const totals = loanTotals(deals, ctx.rates, cur, asOf);
  const payout = earliestNext(
    deals.filter((l) => l.kind === "invested"),
    asOf,
  );
  const count = live(deals).length;
  const archived = deals.length - count;
  const list = visible(deals, f, q);
  const filtered = f.which !== "all";
  const changed = f.shelf || filtered || f.sort !== DEFAULTS.sort;
  const kind0: LoanKind = f.which === "all" ? "lent" : f.which;

  return (
    <>
      <TabHero
        tone="violet"
        icon={<HandCoinsIcon />}
        title="Finances"
        summary={summaryLine({ count, archived, missing: totals.missing })}
        kicker={f.shelf ? "Archive" : "Your deals"}
        stats={
          f.shelf
            ? [
                { value: String(archived), label: "archived" },
                { value: String(count), label: "active" },
              ]
            : financeStats(f.which, totals, payout, cur, asOf)
        }
      >
        <ListTools
          query={q}
          onQuery={setQ}
          searchLabel="Search deals"
          menu={
            <Filters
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
          newLabel="New deal"
          onNew={
            f.shelf ? null : () => ctx.go({ kind: "loan-edit", id: null, fromView: false, kind0 })
          }
        />
      </TabHero>
      <FinancesWarnings ctx={ctx} />
      {list.length === 0 ? (
        <EmptyPanel>{emptyText("deals", { query: q, filtered, shelf: f.shelf })}</EmptyPanel>
      ) : (
        <GrowingList
          items={list}
          step={STEP}
          resetKey={JSON.stringify([q, f])}
          layout={layout}
          keyOf={(l) => l.id}
        >
          {(l) => <LoanRow loan={l} ctx={ctx} asOf={asOf} />}
        </GrowingList>
      )}
    </>
  );
}
