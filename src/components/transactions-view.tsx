import { WalletIcon } from "@/components/icons";
import { useState } from "react";

import { ListTools, PAGE, ShowMore } from "@/components/list-tools";
import { AMOUNT_TONE, runDeleteTxn } from "@/components/txn-sheets";
import { Hint, Pill } from "@/components/ui";
import {
  type TxnFilter,
  listTotals,
  monthTotals,
  signed,
  txnList,
  txnMeta,
  txnMonths,
} from "@/lib/ledger";
import {
  KINDS,
  type Kind,
  type Txn,
  colourIn,
  kindInfo,
  live,
  monthName,
  plural,
  today,
} from "@/lib/model";
import { moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import {
  CloseIcon,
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

const NO_FILTER: TxnFilter = { q: "", kind: "", cat: "", month: "", shelf: false };

function TxnRow({ t, ctx }: { t: Txn; ctx: Ctx }) {
  const canDelete = !t.split && !t.loan;
  return (
    <li className="group relative">
      <button
        type="button"
        onClick={() => ctx.go({ kind: "txn", id: t.id })}
        className="flex w-full flex-col gap-1.5 rounded-2xl bg-white px-4 py-3 pr-12 text-left shadow-sm focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:bg-neutral-900"
      >
        <span className="flex w-full items-baseline justify-between gap-3">
          <span className="min-w-0 truncate font-medium">{t.name}</span>
          <span className={`shrink-0 font-semibold tabular-nums ${AMOUNT_TONE[t.kind]}`}>
            {signed(t)}
          </span>
        </span>
        <span className="flex flex-wrap gap-1.5">
          <Pill text={kindInfo(t.kind).label} colour={kindInfo(t.kind).colour} />
          <Pill text={t.category} colour={colourIn(ctx.data, "categories", t.category)} />
        </span>
        <span className="text-sm text-neutral-500">{txnMeta(t)}</span>
        {t.notes && (
          <span className="line-clamp-2 text-sm whitespace-pre-line text-neutral-500">
            {t.notes}
          </span>
        )}
      </button>
      {canDelete && (
        <button
          type="button"
          aria-label={`Delete ${t.name}`}
          title="Delete"
          onClick={() => void runDeleteTxn(ctx, t)}
          className="absolute top-2 right-2 grid size-8 place-items-center rounded-full text-neutral-400 opacity-100 hover:bg-black/5 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 dark:hover:bg-white/10 [@media(hover:none)]:opacity-100 [&_svg]:size-4"
        >
          <CloseIcon />
        </button>
      )}
    </li>
  );
}

export function TransactionsView({ ctx }: { ctx: Ctx }) {
  const [f, setF] = useState<TxnFilter>(NO_FILTER);
  const [shown, setShown] = useState(PAGE);
  const set = (patch: Partial<TxnFilter>) => {
    setF((x) => ({ ...x, ...patch }));
    setShown(PAGE);
  };
  const { data, rates } = ctx;
  const cur = data.settings.currency;
  const month = monthTotals(data, today().slice(0, 7), cur, rates);
  const list = txnList(data, f);
  const filtered = !!(f.q || f.kind || f.cat || f.month);
  const cats = [...new Set(data.transactions.map((t) => t.category).filter(Boolean))].sort();
  const archivedCount = data.transactions.length - live(data.transactions).length;

  const filters = (
    <>
      <GlassMenuGroup>
        <GlassMenuLabel>Show</GlassMenuLabel>
        <GlassMenuRadioGroup
          value={f.shelf ? "archive" : "active"}
          onValueChange={(v: string) => set({ shelf: v === "archive" })}
        >
          <GlassMenuRadioItem value="active">
            Active ({data.transactions.length - archivedCount})
          </GlassMenuRadioItem>
          <GlassMenuRadioItem value="archive">Archive ({archivedCount})</GlassMenuRadioItem>
        </GlassMenuRadioGroup>
      </GlassMenuGroup>
      <GlassMenuSeparator />
      <GlassMenuGroup>
        <GlassMenuLabel>Type</GlassMenuLabel>
        <GlassMenuRadioGroup
          value={f.kind || "all"}
          onValueChange={(v: string) => set({ kind: v === "all" ? "" : (v as Kind) })}
        >
          <GlassMenuRadioItem value="all">All types</GlassMenuRadioItem>
          {KINDS.map((k) => (
            <GlassMenuRadioItem key={k.value} value={k.value}>
              {k.label}
            </GlassMenuRadioItem>
          ))}
        </GlassMenuRadioGroup>
      </GlassMenuGroup>
      <GlassMenuSeparator />
      <GlassMenuSub>
        <GlassMenuSubTrigger>Category{f.cat ? `: ${f.cat}` : ""}</GlassMenuSubTrigger>
        <GlassMenuSubContent className="max-h-80 overflow-y-auto">
          <GlassMenuRadioGroup
            value={f.cat || "*"}
            onValueChange={(v: string) => set({ cat: v === "*" ? "" : v })}
          >
            <GlassMenuRadioItem value="*">All categories</GlassMenuRadioItem>
            {cats.map((c) => (
              <GlassMenuRadioItem key={c} value={c}>
                {c}
              </GlassMenuRadioItem>
            ))}
          </GlassMenuRadioGroup>
        </GlassMenuSubContent>
      </GlassMenuSub>
      <GlassMenuSub>
        <GlassMenuSubTrigger>Month{f.month ? `: ${monthName(f.month)}` : ""}</GlassMenuSubTrigger>
        <GlassMenuSubContent className="max-h-80 overflow-y-auto">
          <GlassMenuRadioGroup
            value={f.month || "*"}
            onValueChange={(v: string) => set({ month: v === "*" ? "" : v })}
          >
            <GlassMenuRadioItem value="*">All months</GlassMenuRadioItem>
            {txnMonths(data).map((m) => (
              <GlassMenuRadioItem key={m} value={m}>
                {monthName(m)}
              </GlassMenuRadioItem>
            ))}
          </GlassMenuRadioGroup>
        </GlassMenuSubContent>
      </GlassMenuSub>
      {(filtered || f.shelf) && (
        <>
          <GlassMenuSeparator />
          <GlassMenuItem onSelect={() => set({ ...NO_FILTER, q: f.q })}>
            Clear filters
          </GlassMenuItem>
        </>
      )}
    </>
  );

  return (
    <>
      <TabHero
        tone="indigo"
        icon={<WalletIcon />}
        title="Transactions"
        summary={`${plural(live(data.transactions).length, "transaction")}${archivedCount ? ` · ${archivedCount} archived` : ""}`}
        kicker={f.shelf ? "Archive" : "This month"}
        stats={
          f.shelf
            ? [
                { value: String(archivedCount), label: "archived" },
                {
                  value: month.expense ? moneyMinor(month.expense, cur) : "—",
                  label: "out this month",
                },
              ]
            : [
                { value: month.income ? moneyMinor(month.income, cur) : "—", label: "in" },
                { value: month.expense ? moneyMinor(month.expense, cur) : "—", label: "out" },
              ]
        }
      >
        <ListTools
          query={f.q}
          onQuery={(q) => set({ q })}
          filters={filters}
          filtered={filtered || f.shelf}
          newLabel="New transaction"
          onNew={f.shelf ? null : () => ctx.go({ kind: "txn-edit", id: null, fromView: false })}
        />
      </TabHero>
      {list.length > 0 && filtered && (
        <p className="mb-2 px-1 text-sm text-neutral-500">{listTotals(list, cur, rates)}</p>
      )}
      {list.length === 0 ? (
        <div className="py-10 text-center">
          <Hint>
            {filtered
              ? "Nothing matches these filters."
              : f.shelf
                ? "Nothing archived."
                : "Nothing here yet — add the first transaction with +."}
          </Hint>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.slice(0, shown).map((t) => (
            <TxnRow key={t.id} t={t} ctx={ctx} />
          ))}
        </ul>
      )}
      <ShowMore shown={shown} total={list.length} onMore={() => setShown((n) => n + PAGE)} />
    </>
  );
}
