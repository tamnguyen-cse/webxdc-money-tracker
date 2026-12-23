import { useState } from "react";

import { AccountRow } from "@/components/account-row";
import { WalletIcon } from "@/components/icons";
import { ListTools, PAGE, ShowMore } from "@/components/list-tools";
import { MoveRow } from "@/components/move-row";
import { Hint } from "@/components/ui";
import { balances, everydayAccounts, isEveryday } from "@/lib/accounts";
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
import { type Account, type AppState, monthName, plural, today } from "@/lib/model";
import { type Cur, type Rates, convertMinor, moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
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
  TabHero,
} from "@/ui";

const TYPES: [MoveType, string][] = [
  ["expense", "Spending"],
  ["income", "Income"],
  ["move", "Move"],
];

type Option = { value: string; label: string };

/* One filter as a submenu; "*" stands for no choice. */
function SubFilter({
  label,
  all,
  value,
  options,
  onPick,
}: {
  label: string;
  all: string;
  value: string;
  options: Option[];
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
          value={value || "*"}
          onValueChange={(v: string) => onPick(v === "*" ? "" : v)}
        >
          <GlassMenuRadioItem value="*">{all}</GlassMenuRadioItem>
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

/* What there is to filter by, so no option leads to an empty list. */
function filterOptions(s: AppState) {
  const accounts = s.accounts.filter(isEveryday);
  const cats = new Set(dailyBookings(s, NO_FILTER).map((b) => b.category || UNCATEGORISED));
  const months = new Set(dailyMoves(s, NO_FILTER).map((m) => m.date.slice(0, 7)));
  return {
    accounts: accounts.map((a) => ({ value: a.id, label: a.name })),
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
  f: MoveFilter;
  set: (patch: Partial<MoveFilter>) => void;
  shelf: boolean;
  onShelf: (shelf: boolean) => void;
  filtered: boolean;
  onClear: () => void;
};

function ShelfFilter({ data, shelf, onShelf }: Pick<FiltersProps, "data" | "shelf" | "onShelf">) {
  return (
    <GlassMenuGroup>
      <GlassMenuLabel>Accounts</GlassMenuLabel>
      <GlassMenuRadioGroup
        value={shelf ? "archive" : "active"}
        onValueChange={(v: string) => onShelf(v === "archive")}
      >
        <GlassMenuRadioItem value="active">
          Active ({everydayAccounts(data).length})
        </GlassMenuRadioItem>
        <GlassMenuRadioItem value="archive">
          Archived ({everydayAccounts(data, true).length})
        </GlassMenuRadioItem>
      </GlassMenuRadioGroup>
    </GlassMenuGroup>
  );
}

function Filters({ data, f, set, shelf, onShelf, filtered, onClear }: FiltersProps) {
  const options = filterOptions(data);
  return (
    <>
      <ShelfFilter data={data} shelf={shelf} onShelf={onShelf} />
      <GlassMenuSeparator />
      <GlassMenuGroup>
        <GlassMenuLabel>Type</GlassMenuLabel>
        <GlassMenuRadioGroup
          value={f.type || "all"}
          onValueChange={(v: string) => set({ type: v === "all" ? "" : (v as MoveType) })}
        >
          <GlassMenuRadioItem value="all">All types</GlassMenuRadioItem>
          {TYPES.map(([value, label]) => (
            <GlassMenuRadioItem key={value} value={value}>
              {label}
            </GlassMenuRadioItem>
          ))}
        </GlassMenuRadioGroup>
      </GlassMenuGroup>
      <GlassMenuSeparator />
      <SubFilter
        label="Account"
        all="All accounts"
        value={f.account}
        options={options.accounts}
        onPick={(account) => set({ account })}
      />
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
      {filtered && (
        <>
          <GlassMenuSeparator />
          <GlassMenuItem onSelect={onClear}>Clear filters</GlassMenuItem>
        </>
      )}
    </>
  );
}

/* The sum of these accounts' balances in `cur`; those with no rate are left out and counted. */
function sumIn(held: Map<string, number>, list: Account[], cur: Cur, rates: Rates | null) {
  let total = 0;
  let missing = 0;
  for (const a of list) {
    const own = held.get(a.id) ?? 0;
    const c = own ? convertMinor(rates, own, a.currency, cur) : 0;
    if (Number.isNaN(c)) missing++;
    else total += c;
  }
  return { total, missing };
}

const leftOutNote = (what: string, n: number) =>
  n ? `${what} leaves out ${plural(n, "account")} (no exchange rate yet).` : "";

/** The band's figures, what is left in archived accounts, and what had no rate. */
export function bandFigures(data: AppState, rates: Rates | null) {
  const cur = data.settings.currency;
  const month = { ...NO_FILTER, month: today().slice(0, 7) };
  const sums = bookingTotals(dailyBookings(data, month), cur, rates);
  const held = balances(data, today());
  const inUse = everydayAccounts(data);
  const now = sumIn(held, inUse, cur, rates);
  const shelved = everydayAccounts(data, true).filter((a) => held.get(a.id));
  const old = sumIn(held, shelved, cur, rates);
  const figure = (c: number) => (c ? moneyMinor(c, cur) : "—");
  const notes = [
    leftOutNote("The total", now.missing),
    leftOutNote("The archived figure", old.missing),
    sums.missing
      ? `This month leaves out ${plural(sums.missing, "transaction")} (no exchange rate yet).`
      : "",
  ];
  return {
    stats: [
      {
        value: inUse.length > now.missing ? moneyMinor(now.total, cur) : "—",
        label: "in accounts",
      },
      { value: figure(sums.expense), label: "spent this month" },
      { value: figure(sums.income), label: "income this month" },
    ],
    archived:
      shelved.length > old.missing ? `${moneyMinor(old.total, cur)} in archived accounts` : "",
    note: notes.filter(Boolean).join(" "),
  };
}

/* "12 transactions shown · in €2,400.00 · out €830.20", from what the lines book. */
function totalsLine(data: AppState, f: MoveFilter, shown: number, rates: Rates | null): string {
  const cur = data.settings.currency;
  const t = bookingTotals(dailyBookings(data, f), cur, rates);
  return (
    `${plural(shown, "transaction")} shown · in ${moneyMinor(t.income, cur)}` +
    ` · out ${moneyMinor(t.expense, cur)}${missingNote(t.missing)}`
  );
}

function emptyText(filtered: boolean, accounts: number): string {
  if (filtered) return "Nothing matches these filters.";
  if (!accounts) return "Create your first account, then add what you spend.";
  return "Nothing here yet — add the first transaction with +.";
}

export function DailyView({ ctx }: { ctx: Ctx }) {
  const [f, setF] = useState<MoveFilter>(NO_FILTER);
  const [shelf, setShelf] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const set = (patch: Partial<MoveFilter>) => {
    setF((x) => ({ ...x, ...patch }));
    setShown(PAGE);
  };
  const { data, rates } = ctx;
  const accounts = everydayAccounts(data).length;
  const band = bandFigures(data, rates);
  const list = dailyMoves(data, f);
  const filtered = Object.values(f).some(Boolean);

  const filters = (
    <Filters
      data={data}
      f={f}
      set={set}
      shelf={shelf}
      onShelf={setShelf}
      filtered={filtered || shelf}
      onClear={() => {
        set({ ...NO_FILTER, q: f.q });
        setShelf(false);
      }}
    />
  );
  const add = () =>
    ctx.go(
      accounts
        ? { kind: "move-edit", id: null, fromView: false }
        : { kind: "account-edit", id: null, fromView: false },
    );

  return (
    <>
      <TabHero
        tone="indigo"
        icon={<WalletIcon />}
        title="Daily"
        summary={plural(accounts, "account")}
        kicker="Your money"
        stats={band.stats}
      >
        {band.archived && <p className="px-1 text-sm text-white/80">{band.archived}</p>}
        <AccountRow ctx={ctx} shelf={shelf} />
        <ListTools
          query={f.q}
          onQuery={(q) => set({ q })}
          filters={filters}
          filtered={filtered || shelf}
          newLabel={accounts ? "New transaction" : "New account"}
          onNew={add}
        />
      </TabHero>
      {band.note && <p className="mb-2 px-1 text-sm text-neutral-500">{band.note}</p>}
      {list.length > 0 && filtered && (
        <p className="mb-2 px-1 text-sm text-neutral-500">
          {totalsLine(data, f, list.length, rates)}
        </p>
      )}
      {list.length === 0 ? (
        <div className="py-10 text-center">
          <Hint>{emptyText(filtered, accounts)}</Hint>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.slice(0, shown).map((m) => (
            <MoveRow key={m.id} ctx={ctx} m={m} />
          ))}
        </ul>
      )}
      <ShowMore shown={shown} total={list.length} onMore={() => setShown((n) => n + PAGE)} />
    </>
  );
}
