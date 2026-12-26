import { useState } from "react";

import { runDeleteAccount } from "@/components/account-view";
import { DuePanel } from "@/components/due-panel";
import { WalletIcon } from "@/components/icons";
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
import { Dot, Hint, MainButton } from "@/components/ui";
import { balances, defaultAccountId, everydayAccounts } from "@/lib/accounts";
import { splitEstimate } from "@/lib/covering";
import { NO_FILTER, bookingTotals, dailyBookings } from "@/lib/ledger";
import { type Account, type AppState, type EverydayType, plural, today } from "@/lib/model";
import { type Cur, type Rates, convertMinor, moneyMinor } from "@/lib/money";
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

export type AccountFilter = {
  q: string;
  type: "" | EverydayType;
  shelf: boolean;
  sort: NameSort;
};
const DEFAULTS: AccountFilter = { q: "", type: "", shelf: false, sort: "name" };

const TYPES: { value: EverydayType; label: string }[] = [
  { value: "wallet", label: "Wallet" },
  { value: "fund", label: "Fund" },
];

/** The wallets and funds that pass the filter: the default one first, then the rest as sorted. */
export function accountList(s: AppState, f: AccountFilter): Account[] {
  const needle = f.q.trim().toLowerCase();
  const first = defaultAccountId(s);
  return everydayAccounts(s, f.shelf)
    .filter((a) => !f.type || a.type === f.type)
    .filter((a) => `${a.name} ${a.purpose}`.toLowerCase().includes(needle))
    .sort((a, b) => Number(b.id === first) - Number(a.id === first) || BY_NAME_SORT[f.sort](a, b));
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
      { value: figure(sums.income - sums.expense), label: "net this month" },
    ],
    archived:
      shelved.length > old.missing ? `${moneyMinor(old.total, cur)} in archived accounts` : "",
    note: notes.filter(Boolean).join(" "),
  };
}

type FiltersProps = {
  data: AppState;
  f: AccountFilter;
  set: (patch: Partial<AccountFilter>) => void;
  changed: boolean;
  layout: ListLayout;
  onLayout: (layout: ListLayout) => void;
};

function Filters({ data, f, set, changed, layout, onLayout }: FiltersProps) {
  return (
    <>
      <ShowFilter
        shelf={f.shelf}
        onShelf={(shelf) => set({ shelf })}
        active={`Active (${everydayAccounts(data).length})`}
        shelved={`Archive (${everydayAccounts(data, true).length})`}
      />
      <GlassMenuSeparator />
      <SubFilter
        label="Type"
        all="All types"
        value={f.type}
        options={TYPES}
        onPick={(type) => set({ type: type as AccountFilter["type"] })}
      />
      <SortFilter value={f.sort} options={NAME_SORTS} onPick={(sort) => set({ sort })} />
      <LayoutFilter value={layout} onPick={onLayout} />
      <ResetFilters changed={changed} onReset={() => set({ ...DEFAULTS, q: f.q })} />
    </>
  );
}

type RowProps = { ctx: Ctx; a: Account; balance: number; isDefault: boolean };

function AccountCard({ ctx, a, balance, isDefault }: RowProps) {
  const estimate = a.archived ? null : splitEstimate(ctx.data, a, balance, ctx.rates);
  /* Only a complete figure: the row has no room to say what was left out. */
  const after = estimate && !estimate.missing ? estimate.after : null;
  return (
    <RowCard
      name={a.name}
      onOpen={() => ctx.go({ kind: "account", id: a.id })}
      onDelete={() => void runDeleteAccount(ctx, a)}
    >
      <span className="flex w-full items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-center gap-1.5 font-semibold">
          <Dot colour={a.color} />
          <span className="truncate">{a.name}</span>
        </span>
        <span
          className={`shrink-0 font-semibold tabular-nums ${balance < 0 ? "text-red-600 dark:text-red-400" : ""}`}
        >
          {moneyMinor(balance, a.currency)}
        </span>
      </span>
      <span className="flex flex-wrap gap-1.5">
        <Pill colour={a.color}>{a.type === "fund" ? "Fund" : "Wallet"}</Pill>
        {isDefault && <Pill colour="blue">Default</Pill>}
        {balance < 0 && !a.archived && <Pill colour="red">Overspent</Pill>}
      </span>
      {after !== null && (
        <span className="text-sm text-neutral-500 tabular-nums">
          about {moneyMinor(after, a.currency)} after splits
        </span>
      )}
      {a.purpose && <span className="line-clamp-2 text-sm text-neutral-500">{a.purpose}</span>}
    </RowCard>
  );
}

/* The quick add belongs to the default account's row, so it goes whenever that row does. */
function AccountCell(props: RowProps) {
  const { ctx, a, isDefault } = props;
  if (!isDefault) return <AccountCard {...props} />;
  const add = () =>
    ctx.go({
      kind: "move-edit",
      id: null,
      fromView: false,
      preset: { kind: "spend", from: a.id },
    });
  return (
    <div className="flex flex-col gap-2">
      <div className="group relative">
        <AccountCard {...props} />
      </div>
      <MainButton onClick={add}>Add transaction</MainButton>
    </div>
  );
}

/** The Daily tab: the wallets and funds. Their transactions are on each one's page. */
export function DailyView({ ctx }: { ctx: Ctx }) {
  const [f, setF] = useState(DEFAULTS);
  const [layout, setLayout] = useListLayout(LAYOUT_KEY);
  const set = (patch: Partial<AccountFilter>) => setF((x) => ({ ...x, ...patch }));
  const { data, rates } = ctx;
  const active = everydayAccounts(data).length;
  const archived = everydayAccounts(data, true).length;
  const band = bandFigures(data, rates);
  const list = accountList(data, f);
  const held = balances(data, today());
  const first = defaultAccountId(data);
  const changed = !!f.type || f.shelf || f.sort !== DEFAULTS.sort;

  return (
    <>
      <TabHero
        tone="indigo"
        icon={<WalletIcon />}
        title="Daily"
        summary={plural(active, "account") + (archived ? ` · ${archived} archived` : "")}
        kicker="Your money"
        stats={band.stats}
      >
        <ListTools
          query={f.q}
          onQuery={(q) => set({ q })}
          searchLabel="Search accounts"
          menu={
            <Filters
              data={data}
              f={f}
              set={set}
              changed={changed}
              layout={layout}
              onLayout={setLayout}
            />
          }
          menuChanged={changed}
          newLabel="New account"
          onNew={f.shelf ? null : () => ctx.go({ kind: "account-edit", id: null, fromView: false })}
        />
      </TabHero>
      <DuePanel ctx={ctx} />
      {(band.archived || band.note) && (
        <div className="mb-3 flex flex-col gap-1">
          {band.archived && <Hint>{band.archived}</Hint>}
          {band.note && <Hint>{band.note}</Hint>}
        </div>
      )}
      {list.length === 0 ? (
        <EmptyPanel>
          {emptyText("accounts", { query: f.q, filtered: !!f.type, shelf: f.shelf })}
        </EmptyPanel>
      ) : (
        <GrowingList
          items={list}
          step={STEP}
          resetKey={JSON.stringify(f)}
          layout={layout}
          keyOf={(a) => a.id}
        >
          {(a) => (
            <AccountCell ctx={ctx} a={a} balance={held.get(a.id) ?? 0} isDefault={a.id === first} />
          )}
        </GrowingList>
      )}
    </>
  );
}
