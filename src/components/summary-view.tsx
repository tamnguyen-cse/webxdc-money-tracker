import { ChartIcon } from "@/components/icons";
import { useState } from "react";

import { type DayEntry, HistoryCalendar } from "@/components/history-calendar";
import { SEARCH_CURRENCIES, curOptions } from "@/components/money-fields";
import { Hint, MainButton, Panel, SWATCH, SectionTitle } from "@/components/ui";
import { type Booking, bookings } from "@/lib/bookings";
import { openDeals } from "@/lib/deals";
import {
  type Totals,
  bookingSpend,
  bookingTotals,
  last12,
  leftOutElsewhere,
  moveMonths,
  moveSigned,
  moveTitle,
  noAccountNote,
} from "@/lib/ledger";
import { dueSoon, shortDate } from "@/lib/loans";
import { MONTHS, colourIn, monthName, plural, today } from "@/lib/model";
import { type Cur, isCur, moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import { myBalance, myLine, openSplits } from "@/lib/splits";
import { GlassSelect, Pill, TabHero } from "@/ui";

/* Income and spending per month from what each move books (moving money between accounts books
   nothing). Everything in one currency, the main one unless picked here. */

/* Panels side by side where the page is wide (`PAGE_COLUMN`): at its full width a chart fills the
   screen. */
const PANELS =
  "grid grid-cols-[minmax(0,1fr)] items-start gap-3 [@media(min-width:768px)_and_(min-height:500px)]:grid-cols-2";

function BarChart({ bars }: { bars: { x: string; y: number; label: string }[] }) {
  if (!bars.some((b) => b.y)) return <Hint>No spending yet.</Hint>;
  const W = 560;
  const H = 170;
  const P = 30;
  const max = Math.max(...bars.map((b) => b.y), 1);
  const bw = Math.min((W - 2 * P) / bars.length, 96);
  const x0 = P + (W - 2 * P - bw * bars.length) / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Spending per month">
      <line x1={P} y1={H - P} x2={W - P} y2={H - P} className="stroke-current opacity-20" />
      {bars.map((b, i) => {
        const bh = (b.y * (H - 2 * P)) / max;
        return (
          <g key={b.label}>
            <rect
              x={x0 + i * bw + 3}
              y={H - P - bh}
              width={bw - 6}
              height={bh}
              rx={3}
              className="fill-emerald-500"
            >
              <title>{b.label}</title>
            </rect>
            <text
              x={x0 + i * bw + bw / 2}
              y={H - P + 14}
              fontSize={9}
              textAnchor="middle"
              className="fill-current opacity-60"
            >
              {b.x}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function CategoryBars({ ctx, rows, cur }: { ctx: Ctx; rows: [string, number][]; cur: Cur }) {
  if (!rows.length) return <Hint>No spending this month.</Hint>;
  const max = rows[0]?.[1] ?? 1;
  return (
    <div className="flex flex-col gap-2">
      {rows.map(([c, v]) => {
        const colour = colourIn(ctx.data, c);
        return (
          <div key={c} className="grid grid-cols-[7.5rem_minmax(0,1fr)_auto] items-center gap-2">
            <span className="min-w-0">
              <Pill colour={colour}>{c}</Pill>
            </span>
            <span className="h-2.5 overflow-hidden rounded-full bg-current/5">
              <span
                className={`block h-full rounded-full ${SWATCH[colour]}`}
                style={{ width: `${Math.max(2, Math.round((v / max) * 100))}%` }}
              />
            </span>
            <span className="text-sm tabular-nums">{moneyMinor(v, cur)}</span>
          </div>
        );
      })}
    </div>
  );
}

function DueSoon({ ctx }: { ctx: Ctx }) {
  const asOf = today();
  const rows = dueSoon(openDeals(ctx.data), asOf);
  if (!rows.length) return null;
  return (
    <Panel>
      <SectionTitle>Due soon</SectionTitle>
      <ul className="flex flex-col">
        {rows.map(({ loan, date, amount, overdue }) => (
          <li key={`${loan.id}-${date}-${overdue}`}>
            <button
              type="button"
              onClick={() => ctx.go({ kind: "loan", id: loan.id })}
              className="flex w-full justify-between gap-3 border-b border-black/5 py-2 text-left last:border-b-0 dark:border-white/10"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium text-[#3291FF]">{loan.person}</span>
                <span className="text-sm text-neutral-500">
                  {loan.kind === "borrowed" ? "you pay" : "you collect"}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block tabular-nums">{moneyMinor(amount, loan.currency)}</span>
                <span
                  className={`text-sm ${overdue ? "text-red-600 dark:text-red-400" : "text-neutral-500"}`}
                >
                  {overdue ? "overdue" : shortDate(date, asOf)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

type MonthRow = Totals & { x: string };

function MonthTable({ rows, fmt }: { rows: MonthRow[]; fmt: (c: number) => string }) {
  if (!rows.length) return null;
  return (
    <table className="mt-3 w-full text-sm tabular-nums">
      <thead className="text-neutral-500">
        <tr>
          <th className="py-1 text-left font-medium">Month</th>
          <th className="text-right font-medium">In</th>
          <th className="text-right font-medium">Out</th>
          <th className="text-right font-medium">Net</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const n = r.income - r.expense;
          return (
            <tr key={r.x} className="border-t border-black/5 dark:border-white/10">
              <td className="py-1.5">{monthName(r.x)}</td>
              <td className="text-right">{fmt(r.income)}</td>
              <td className="text-right">{fmt(r.expense)}</td>
              <td
                className={`text-right ${n < 0 ? "text-red-600 dark:text-red-400" : "text-green-700 dark:text-green-400"}`}
              >
                {fmt(n)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function ByDay({ ctx, month }: { ctx: Ctx; month: string }) {
  const days: Record<string, DayEntry[]> = {};
  for (const mv of ctx.data.moves) {
    if (!mv.date) continue;
    (days[mv.date] ??= []).push({
      key: mv.id,
      label: moveTitle(ctx.data, mv),
      right: moveSigned(ctx.data, mv),
      onOpen: () => ctx.go({ kind: "move", id: mv.id }),
    });
  }
  return (
    <Panel>
      <SectionTitle>Transactions by day</SectionTitle>
      <HistoryCalendar days={days} unit="transaction" month={month} />
    </Panel>
  );
}

function OpenSplits({ ctx }: { ctx: Ctx }) {
  const open = openSplits(ctx.data).filter((g) => myBalance(g));
  if (!open.length) return null;
  return (
    <Panel>
      <SectionTitle>Open splits</SectionTitle>
      <ul className="flex flex-col">
        {open.map((g) => (
          <li key={g.id}>
            <button
              type="button"
              onClick={() => ctx.go({ kind: "group", id: g.id })}
              className="flex w-full justify-between gap-3 border-b border-black/5 py-2 text-left last:border-b-0 dark:border-white/10"
            >
              <span className="font-medium text-[#3291FF]">{g.name}</span>
              <span className="text-sm text-neutral-500">{myLine(g)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function SummaryView({ ctx }: { ctx: Ctx }) {
  const { data, rates } = ctx;
  const months = moveMonths(data);
  const [picked, setPicked] = useState("");
  const [pickedCur, setPickedCur] = useState("");
  const m = picked && months.includes(picked) ? picked : (months[0] ?? today().slice(0, 7));
  const cur: Cur = isCur(pickedCur) ? pickedCur : data.settings.currency;
  const fmt = (c: number) => moneyMinor(c, cur);
  const lines = bookings(data);
  const inMonth = (x: string): Booking[] => lines.filter((b) => b.date.startsWith(x));
  const totals = (x: string) => bookingTotals(inMonth(x), cur, rates);
  const t = totals(m);
  const net = t.income - t.expense;
  const noAccount = noAccountNote(inMonth(m), cur, rates);
  const span = last12(m);
  const elsewhere = leftOutElsewhere(lines, span, m, cur, rates);
  const bars = span.map((x) => {
    const y = totals(x).expense;
    return { x: MONTHS[+x.slice(5, 7) - 1] ?? "", y, label: `${monthName(x)}: ${fmt(y)} spent` };
  });
  const table = [...span]
    .reverse()
    .filter((x) => months.includes(x))
    .map((x) => ({ x, ...totals(x) }));

  return (
    <>
      <TabHero
        tone="emerald"
        icon={<ChartIcon />}
        title="Summary"
        summary={
          months.length
            ? `${plural(months.length, "month")} with transactions`
            : "Nothing logged yet"
        }
        kicker={`${monthName(m)} · in ${cur}`}
        stats={[
          { value: t.income ? fmt(t.income) : "—", label: "income" },
          { value: t.expense ? fmt(t.expense) : "—", label: "spent" },
          { value: months.includes(m) ? fmt(net) : "—", label: "net" },
          {
            value: t.income ? `${Math.round((net / t.income) * 100)}%` : "—",
            label: "saved of income",
          },
        ]}
      >
        <div className="grid grid-cols-2 gap-2">
          <GlassSelect
            label={<span className="sr-only">Month</span>}
            value={m}
            onValueChange={(v) => v && setPicked(v)}
            options={(months.length ? months : [m]).map((x) => ({ value: x, label: monthName(x) }))}
            search={months.length >= 10 ? "Search months…" : undefined}
            className="w-full !gap-0"
          />
          <GlassSelect
            label={<span className="sr-only">Show in</span>}
            value={cur}
            onValueChange={(v) => v && setPickedCur(v)}
            options={curOptions(data.settings.currency).map(({ value }) => ({
              value,
              label: `In ${value}`,
            }))}
            search={SEARCH_CURRENCIES}
            className="w-full !gap-0"
          />
        </div>
      </TabHero>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <MainButton onClick={() => ctx.go({ kind: "ledger" })}>All transactions</MainButton>
          <MainButton onClick={() => ctx.go({ kind: "repeats" })}>Repeating</MainButton>
        </div>
        {t.missing > 0 && (
          <Hint warn>
            {plural(t.missing, "transaction")} this month left out: no exchange rate to {cur} yet.
            Refresh rates in Settings when online.
          </Hint>
        )}
        {noAccount && <Hint>{noAccount}</Hint>}
        <div className={PANELS}>
          <Panel>
            <SectionTitle>Spending by category · {monthName(m)}</SectionTitle>
            <CategoryBars ctx={ctx} rows={bookingSpend(inMonth(m), cur, rates)} cur={cur} />
          </Panel>
          <Panel>
            <SectionTitle>Spending · 12 months to {monthName(m)}</SectionTitle>
            <BarChart bars={bars} />
            {elsewhere > 0 && (
              <Hint warn>
                {plural(elsewhere, "transaction")} in the other months left out: no exchange rate to{" "}
                {cur} yet.
              </Hint>
            )}
            <MonthTable rows={table} fmt={fmt} />
          </Panel>
        </div>
        <ByDay ctx={ctx} month={m} />
        <div className={PANELS}>
          <OpenSplits ctx={ctx} />
          <DueSoon ctx={ctx} />
        </div>
      </div>
    </>
  );
}
