import { useState } from "react";

import { ResetFilters, STEP, SortFilter, SubFilter, emptyText } from "@/components/list-filters";
import { MoveRow } from "@/components/move-row";
import { accountById, isEveryday } from "@/lib/accounts";
import {
  type MoveFilter,
  type MoveType,
  NO_FILTER,
  UNCATEGORISED,
  bookingTotals,
  dailyBookings,
  dailyMoves,
  missingNote,
} from "@/lib/ledger";
import { type AppState, monthName, plural } from "@/lib/model";
import { type Cur, type Rates, moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import { EmptyPanel, GrowingList, ListTools } from "@/ui";

const TYPES: { value: MoveType; label: string }[] = [
  { value: "expense", label: "Spending" },
  { value: "income", label: "Income" },
  { value: "move", label: "Move" },
];

type MoveSort = "newest" | "oldest";
const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
] as const satisfies readonly { value: MoveSort; label: string }[];

/* What there is to filter by, so no option leads to an empty list. */
function filterOptions(s: AppState, account: string) {
  const all = { ...NO_FILTER, account };
  const cats = new Set(dailyBookings(s, all).map((b) => b.category || UNCATEGORISED));
  const months = new Set(dailyMoves(s, all).map((m) => m.date.slice(0, 7)));
  return {
    accounts: s.accounts.filter(isEveryday).map((a) => ({ value: a.id, label: a.name })),
    cats: [...cats].sort().map((c) => ({ value: c, label: c })),
    months: [...months]
      .filter(Boolean)
      .sort()
      .reverse()
      .map((m) => ({ value: m, label: monthName(m) })),
  };
}

type FiltersProps = {
  data: AppState;
  /** The account whose list it is; "" offers them all as a filter. */
  account: string;
  f: MoveFilter;
  set: (patch: Partial<MoveFilter>) => void;
  sort: MoveSort;
  onSort: (sort: MoveSort) => void;
  changed: boolean;
  onReset: () => void;
};

function Filters({ data, account, f, set, sort, onSort, changed, onReset }: FiltersProps) {
  const options = filterOptions(data, account);
  return (
    <>
      <SubFilter
        label="Type"
        all="All types"
        value={f.type}
        options={TYPES}
        onPick={(type) => set({ type: type as MoveFilter["type"] })}
      />
      {!account && (
        <SubFilter
          label="Account"
          all="All accounts"
          value={f.account}
          options={options.accounts}
          onPick={(picked) => set({ account: picked })}
        />
      )}
      <SubFilter
        label="Category"
        all="All categories"
        value={f.cat}
        options={options.cats}
        onPick={(cat) => set({ cat })}
      />
      <SubFilter
        label="Month"
        all="All months"
        value={f.month}
        options={options.months}
        onPick={(month) => set({ month })}
      />
      <SortFilter value={sort} options={SORTS} onPick={onSort} />
      <ResetFilters changed={changed} onReset={onReset} />
    </>
  );
}

/** "12 transactions shown · in €2,400.00 · out €830.20", from what the lines book, in `cur`. */
export function totalsLine(
  data: AppState,
  f: MoveFilter,
  shown: number,
  cur: Cur,
  rates: Rates | null,
): string {
  const t = bookingTotals(dailyBookings(data, f), cur, rates);
  return (
    `${plural(shown, "transaction")} shown · in ${moneyMinor(t.income, cur)}` +
    ` · out ${moneyMinor(t.expense, cur)}${missingNote(t.missing)}`
  );
}

/**
 * The transactions of one account, or of every wallet and fund, with their search and filters. It
 * keeps what was chosen for as long as its page stays mounted.
 */
export function MoveList({ ctx, account = "" }: { ctx: Ctx; account?: string }) {
  const { data, rates } = ctx;
  const none: MoveFilter = { ...NO_FILTER, account };
  const [f, setF] = useState(none);
  const [sort, setSort] = useState<MoveSort>("newest");
  const set = (patch: Partial<MoveFilter>) => setF((x) => ({ ...x, ...patch }));
  const cur = accountById(data, account)?.currency ?? data.settings.currency;
  const newest = dailyMoves(data, f);
  const list = sort === "newest" ? newest : [...newest].reverse();
  const filtered = !!(f.type || f.cat || f.month) || f.account !== account;
  const narrowed = filtered || !!f.q.trim();
  const changed = filtered || sort !== "newest";
  const reset = () => {
    setF((x) => ({ ...none, q: x.q }));
    setSort("newest");
  };
  return (
    <div className="flex flex-col gap-3">
      <ListTools
        query={f.q}
        onQuery={(q) => set({ q })}
        searchLabel="Search transactions"
        menu={
          <Filters
            data={data}
            account={account}
            f={f}
            set={set}
            sort={sort}
            onSort={setSort}
            changed={changed}
            onReset={reset}
          />
        }
        menuChanged={changed}
        newLabel="New transaction"
        onNew={null}
        onPage
      />
      {list.length > 0 && narrowed && (
        <p className="px-1 text-sm text-neutral-500">
          {totalsLine(data, f, list.length, cur, rates)}
        </p>
      )}
      {list.length === 0 ? (
        <EmptyPanel>
          {narrowed
            ? emptyText("transactions", { query: f.q, filtered, shelf: false })
            : "No transactions yet."}
        </EmptyPanel>
      ) : (
        <div>
          <GrowingList
            items={list}
            step={STEP}
            resetKey={JSON.stringify([f, sort])}
            keyOf={(m) => m.id}
          >
            {(m) => <MoveRow ctx={ctx} m={m} account={account} />}
          </GrowingList>
        </div>
      )}
    </div>
  );
}
