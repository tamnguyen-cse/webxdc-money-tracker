/**
 * Reading Transactions: filters, totals, the Summary's months. Totals across currencies convert
 * at the latest rate on record; anything with no rate yet is left out and counted in `missing`,
 * so the screen can say so rather than show a made-up number. Transfers never count as income
 * or spending; archived transactions still count (the money moved).
 *
 * The second half reads accounts and moves: Daily's list and totals, a move's words.
 */

import { accountById, accountName, isEveryday, sideMinor } from "@/lib/accounts";
import { type Booking, type SplitCache, moveBookings } from "@/lib/bookings";
import { dealIdOf } from "@/lib/deals";
import {
  type Account,
  type AppState,
  type Kind,
  type Loan,
  type Move,
  type Txn,
  live,
  plural,
} from "@/lib/model";
import { type Cur, type Rates, convertMinor, minor, money, moneyMinor } from "@/lib/money";
import { ME } from "@/lib/model";
import { loanState, owedNow } from "@/lib/loans";
import { balances } from "@/lib/splits";

/** −€12.50 spent, +€2,000.00 in, €50.00 moved. */
export function signed(t: Txn): string {
  const m = money(t.amount, t.cur);
  if (t.kind === "expense") return "−" + m;
  if (t.kind === "income") return "+" + m;
  return m;
}

/** "paid $50.00 at 1 USD = 0.8621 EUR" for an amount entered in another currency. */
export function origLine(rec: { orig?: Txn["orig"] }, cur: Cur): string {
  const o = rec.orig;
  return o ? `paid ${money(o.amount, o.cur)} at 1 ${o.cur} = ${o.rate} ${cur}` : "";
}

export function txnMeta(t: Txn): string {
  const parts = [t.date || "no date"];
  if (t.account) parts.push(t.account);
  if (t.orig) parts.push(origLine(t, t.cur));
  if (t.split) parts.push("from a split");
  if (t.archived) parts.push(`archived ${t.archived}`);
  return parts.join(" · ");
}

/** Months with transactions, newest first ("2026-11"). */
export function txnMonths(state: AppState): string[] {
  const set = new Set(state.transactions.map((t) => (t.date || "").slice(0, 7)).filter(Boolean));
  return [...set].sort().reverse();
}

export type TxnFilter = { q: string; kind: "" | Kind; cat: string; month: string; shelf: boolean };

export function txnList(state: AppState, f: TxnFilter): Txn[] {
  const q = f.q.trim().toLowerCase();
  let list = state.transactions.filter((t) => !!t.archived === f.shelf);
  if (f.kind) list = list.filter((t) => t.kind === f.kind);
  if (f.cat) list = list.filter((t) => t.category === f.cat);
  if (f.month) list = list.filter((t) => (t.date || "").startsWith(f.month));
  if (q) {
    list = list.filter((t) =>
      [t.name, t.notes, t.category, t.account].join(" ").toLowerCase().includes(q),
    );
  }
  return list.sort(
    (a, b) => (b.date || "").localeCompare(a.date || "") || a.name.localeCompare(b.name),
  );
}

export type Totals = { income: number; expense: number; missing: number };

/** Income and spending of a list, in minor units of `to`. */
export function totalsIn(list: Txn[], to: Cur, rates: Rates | null): Totals {
  const out: Totals = { income: 0, expense: 0, missing: 0 };
  for (const t of list) {
    if (t.kind !== "income" && t.kind !== "expense") continue;
    const c = convertMinor(rates, minor(t.amount, t.cur), t.cur, to);
    if (Number.isNaN(c)) out.missing++;
    else out[t.kind] += c;
  }
  return out;
}

export const missingNote = (n: number) =>
  n ? ` · ${plural(n, "transaction")} left out (no exchange rate yet)` : "";

/** "12 shown · in €2,400.00 · out €830.20" */
export function listTotals(list: Txn[], cur: Cur, rates: Rates | null): string {
  const t = totalsIn(list, cur, rates);
  return (
    `${plural(list.length, "transaction")} shown · in ${moneyMinor(t.income, cur)}` +
    ` · out ${moneyMinor(t.expense, cur)}${missingNote(t.missing)}`
  );
}

export function monthTotals(state: AppState, m: string, cur: Cur, rates: Rates | null) {
  const list = state.transactions.filter((t) => (t.date || "").startsWith(m));
  return { ...totalsIn(list, cur, rates), list };
}

/** The twelve months up to and including `m`, oldest first. */
export function last12(m: string): string[] {
  const out: string[] = [];
  let y = +m.slice(0, 4);
  let mo = +m.slice(5, 7);
  for (let i = 0; i < 12; i++) {
    out.unshift(`${y}-${String(mo).padStart(2, "0")}`);
    mo--;
    if (!mo) {
      mo = 12;
      y--;
    }
  }
  return out;
}

/** How spending and income without a category are labelled and filtered. */
export const UNCATEGORISED = "Uncategorised";

/** Spending by category in minor units of `cur`, largest first. */
export function categorySpend(list: Txn[], cur: Cur, rates: Rates | null): [string, number][] {
  const by: Record<string, number> = {};
  for (const t of list) {
    if (t.kind !== "expense") continue;
    const v = convertMinor(rates, minor(t.amount, t.cur), t.cur, cur);
    if (Number.isNaN(v)) continue;
    const c = t.category || UNCATEGORISED;
    by[c] = (by[c] ?? 0) + v;
  }
  return Object.entries(by).sort((a, b) => b[1] - a[1]);
}

/**
 * What you are owed and what you owe over the live splits, each a positive amount in the main
 * currency (splits with no rate left out).
 */
export function splitsOwing(state: AppState, rates: Rates | null): { owed: number; owe: number } {
  const cur = state.settings.currency;
  let owed = 0;
  let owe = 0;
  for (const g of live(state.groups)) {
    const c = convertMinor(rates, balances(g)[ME] ?? 0, g.currency, cur);
    if (Number.isNaN(c)) continue;
    if (c > 0) owed += c;
    else owe -= c;
  }
  return { owed, owe };
}

/** Your net over the live splits, in the main currency (those with no rate left out). */
export function splitsNet(state: AppState, rates: Rates | null): number {
  const { owed, owe } = splitsOwing(state, rates);
  return owed - owe;
}

export type LoanTotals = {
  owedToYou: number;
  youOwe: number;
  overdue: number;
  putIn: number;
  returns: number;
  worth: number;
  missing: number;
};

/**
 * The Finances band over the live loans, in minor units of `to`: what you are owed and owe, how
 * many loans are overdue on `asOf`, and what investments put in, returned (interest received)
 * and are worth now (everything still owed on them). A loan with no rate to `to` is left out
 * and counted in `missing`.
 */
export function loanTotals(loans: Loan[], rates: Rates | null, to: Cur, asOf: string): LoanTotals {
  const out: LoanTotals = {
    owedToYou: 0,
    youOwe: 0,
    overdue: 0,
    putIn: 0,
    returns: 0,
    worth: 0,
    missing: 0,
  };
  for (const l of live(loans)) {
    const st = loanState(l, asOf);
    const conv = (v: number) => convertMinor(rates, v, l.currency, to);
    const owed = conv(owedNow(st));
    if (Number.isNaN(owed)) {
      out.missing++;
      continue;
    }
    if (l.kind !== "invested" && st.overdueCount > 0) out.overdue++;
    if (l.kind === "lent") out.owedToYou += owed;
    else if (l.kind === "borrowed") out.youOwe += owed;
    else {
      out.putIn += conv(st.lent);
      out.returns += conv(st.paidInterest);
      out.worth += owed;
    }
  }
  return out;
}

/* ---- accounts and moves ---- */

export type MoveType = "expense" | "income" | "move";
export type MoveFilter = {
  q: string;
  type: "" | MoveType;
  cat: string;
  month: string;
  account: string;
};
export const NO_FILTER: MoveFilter = { q: "", type: "", cat: "", month: "", account: "" };

/* A repayment reads as what it books: interest or fees make it income or spending. */
function typeOf(m: Move, lines: Booking[]): MoveType {
  if (m.kind === "spend") return "expense";
  if (m.kind === "income") return "income";
  return lines[0]?.kind ?? "move";
}

export const moveType = (s: AppState, m: Move): MoveType => typeOf(m, moveBookings(s, m));

function dealWords(deal: Account, kind: Move["kind"]): string {
  const person = deal.person ?? deal.name;
  if (kind === "charge") return "Charge";
  if (kind === "lend") {
    if (deal.type === "debt") return `Borrowed from ${person}`;
    return deal.type === "investment" ? `Invested with ${person}` : `Lent to ${person}`;
  }
  if (deal.type === "debt") return `Paid ${person} back`;
  return deal.type === "investment" ? `Return from ${person}` : `${person} paid you back`;
}

export function moveTitle(s: AppState, m: Move): string {
  if (m.name) return m.name;
  const deal = accountById(s, dealIdOf(s, m));
  if (deal) return dealWords(deal, m.kind);
  return m.from && m.to ? `${accountName(s, m.from)} to ${accountName(s, m.to)}` : "";
}

/* An account that is unknown has no currency to show: the number stands alone. */
function sideText(s: AppState, m: Move, side: "from" | "to"): string {
  const a = accountById(s, m[side]);
  if (a) return moneyMinor(sideMinor(s, m, side), a.currency);
  const amount = (side === "to" ? (m.toAmount ?? m.amount) : m.amount) ?? 0;
  return amount.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

const onEveryday = (s: AppState, id?: string): boolean => {
  const a = accountById(s, id);
  return !!a && isEveryday(a);
};

/** Seen from `account`; else from the one current or fund it touches; else unsigned. */
export function moveSigned(s: AppState, m: Move, account?: string): string {
  if (account && m.from === account) return "−" + sideText(s, m, "from");
  if (account && m.to === account) return "+" + sideText(s, m, "to");
  const out = onEveryday(s, m.from);
  const into = onEveryday(s, m.to);
  if (out && !into) return "−" + sideText(s, m, "from");
  if (into && !out) return "+" + sideText(s, m, "to");
  return sideText(s, m, m.from ? "from" : "to");
}

/* `orig` describes the deal's side of a deal's move, else the move's first account. */
function origCur(s: AppState, m: Move): Cur {
  const a = accountById(s, dealIdOf(s, m) || (m.from ?? m.to));
  return a?.currency ?? s.settings.currency;
}

export function moveMeta(s: AppState, m: Move): string {
  const sides = [m.from, m.to].filter((id) => id !== undefined);
  const parts = [m.date || "no date", sides.map((id) => accountName(s, id)).join(" to ")];
  if (m.orig) parts.push(origLine(m, origCur(s, m)));
  return parts.filter(Boolean).join(" · ");
}

/** Months with moves, newest first ("2026-11"). */
export function moveMonths(s: AppState): string[] {
  const set = new Set(s.moves.map((m) => m.date.slice(0, 7)).filter(Boolean));
  return [...set].sort().reverse();
}

function matchesPlace(m: Move, f: MoveFilter): boolean {
  if (f.month && !m.date.startsWith(f.month)) return false;
  return !f.account || m.from === f.account || m.to === f.account;
}

function matchesText(s: AppState, m: Move, lines: Booking[], q: string): boolean {
  const names = [m.from, m.to].filter(Boolean).map((id) => accountName(s, id));
  const words = [moveTitle(s, m), m.notes, ...lines.map((b) => b.category), ...names];
  return words.join(" ").toLowerCase().includes(q);
}

const inCategory = (b: Booking, cat: string): boolean => (b.category || UNCATEGORISED) === cat;

function matches(s: AppState, m: Move, lines: Booking[], f: MoveFilter): boolean {
  if (f.type && typeOf(m, lines) !== f.type) return false;
  if (f.cat && !lines.some((b) => inCategory(b, f.cat))) return false;
  const q = f.q.trim().toLowerCase();
  return !q || matchesText(s, m, lines, q);
}

/* The moves of currents and funds that pass the filter, with the lines that pass it too. */
function daily(s: AppState, f: MoveFilter): { moves: Move[]; lines: Booking[] } {
  const cache: SplitCache = new Map();
  const moves: Move[] = [];
  const lines: Booking[] = [];
  for (const m of s.moves) {
    if (!(onEveryday(s, m.from) || onEveryday(s, m.to)) || !matchesPlace(m, f)) continue;
    const own = moveBookings(s, m, cache);
    if (!matches(s, m, own, f)) continue;
    moves.push(m);
    lines.push(
      ...own.filter(
        (b) => (!f.cat || inCategory(b, f.cat)) && (!f.account || b.account === f.account),
      ),
    );
  }
  return { moves, lines };
}

/** Newest first. */
export const dailyMoves = (s: AppState, f: MoveFilter): Move[] =>
  daily(s, f).moves.sort(
    (a, b) => b.date.localeCompare(a.date) || moveTitle(s, a).localeCompare(moveTitle(s, b)),
  );

export const dailyBookings = (s: AppState, f: MoveFilter): Booking[] => daily(s, f).lines;

/** Income and spending of the lines, in minor units of `to`. */
export function bookingTotals(list: Booking[], to: Cur, rates: Rates | null): Totals {
  const out: Totals = { income: 0, expense: 0, missing: 0 };
  for (const b of list) {
    const c = convertMinor(rates, b.minor, b.cur, to);
    if (Number.isNaN(c)) out.missing++;
    else out[b.kind] += c;
  }
  return out;
}

/** Spending by category in minor units of `to`, largest first. */
export function bookingSpend(list: Booking[], to: Cur, rates: Rates | null): [string, number][] {
  const by: Record<string, number> = {};
  for (const b of list) {
    if (b.kind !== "expense") continue;
    const v = convertMinor(rates, b.minor, b.cur, to);
    if (Number.isNaN(v)) continue;
    const c = b.category || UNCATEGORISED;
    by[c] = (by[c] ?? 0) + v;
  }
  return Object.entries(by).sort((a, b) => b[1] - a[1]);
}
