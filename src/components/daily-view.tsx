import { useState } from "react";

import { AccountRow } from "@/components/account-row";
import { WalletIcon } from "@/components/icons";
import { STEP, ShowFilter, emptyText } from "@/components/list-filters";
import { Filters, type MoveSort, totalsLine } from "@/components/move-list";
import { MoveRow } from "@/components/move-row";
import { balances, everydayAccounts } from "@/lib/accounts";
import { type MoveFilter, NO_FILTER, bookingTotals, dailyBookings, dailyMoves } from "@/lib/ledger";
import { type Account, type AppState, plural, today } from "@/lib/model";
import { type Cur, type Rates, convertMinor, moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import { EmptyPanel, GlassMenuSeparator, GrowingList, ListTools, TabHero } from "@/ui";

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

export function DailyView({ ctx }: { ctx: Ctx }) {
  const [f, setF] = useState<MoveFilter>(NO_FILTER);
  const [shelf, setShelf] = useState(false);
  const [sort, setSort] = useState<MoveSort>("newest");
  const set = (patch: Partial<MoveFilter>) => setF((x) => ({ ...x, ...patch }));
  const { data, rates } = ctx;
  const accounts = everydayAccounts(data).length;
  const archived = everydayAccounts(data, true).length;
  const band = bandFigures(data, rates);
  const newest = dailyMoves(data, f);
  const list = sort === "newest" ? newest : [...newest].reverse();
  const filtered = !!(f.type || f.cat || f.month || f.account);
  const changed = filtered || shelf || sort !== "newest";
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
        summary={plural(accounts, "account") + (archived ? ` · ${archived} archived` : "")}
        kicker="Your money"
        stats={band.stats}
      >
        {band.archived && <p className="px-1 text-sm text-white/80">{band.archived}</p>}
        <AccountRow ctx={ctx} shelf={shelf} />
        <ListTools
          query={f.q}
          onQuery={(q) => set({ q })}
          searchLabel="Search transactions"
          menu={
            <>
              <ShowFilter
                shelf={shelf}
                onShelf={setShelf}
                active={`Active accounts (${accounts})`}
                shelved={`Archive (${archived})`}
              />
              <GlassMenuSeparator />
              <Filters
                data={data}
                account=""
                f={f}
                set={set}
                sort={sort}
                onSort={setSort}
                changed={changed}
                onReset={() => {
                  set({ ...NO_FILTER, q: f.q });
                  setShelf(false);
                  setSort("newest");
                }}
              />
            </>
          }
          menuChanged={changed}
          newLabel={accounts ? "New transaction" : "New account"}
          onNew={shelf ? null : add}
        />
      </TabHero>
      {band.note && <p className="mb-2 px-1 text-sm text-neutral-500">{band.note}</p>}
      {list.length > 0 && (filtered || f.q.trim()) && (
        <p className="mb-2 px-1 text-sm text-neutral-500">
          {totalsLine(data, f, list.length, data.settings.currency, rates)}
        </p>
      )}
      {list.length === 0 ? (
        <EmptyPanel>
          {accounts || filtered || f.q.trim()
            ? emptyText("transactions", { query: f.q, filtered, shelf: false })
            : "No accounts yet. Add one with +."}
        </EmptyPanel>
      ) : (
        <GrowingList
          items={list}
          step={STEP}
          resetKey={JSON.stringify([f, sort])}
          keyOf={(m) => m.id}
        >
          {(m) => <MoveRow ctx={ctx} m={m} />}
        </GrowingList>
      )}
    </>
  );
}
