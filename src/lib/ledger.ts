/**
 * Reading accounts and moves: the transactions listed, their filters and totals, a move's words, and what splits
 * and deals add up to. Totals across currencies convert at the latest rate on record; anything
 * with no rate yet is left out and counted in `missing`, so the screen can say so rather than
 * show a made-up number.
 */

import { accountById, accountName, isEveryday, sideMinor } from "@/lib/accounts";
import { assetById, assetGain, assetIdOf, assetState, assetsOf } from "@/lib/assets";
import { costTarget } from "@/lib/collections";
import { type Booking, type SplitCache, moveBookings } from "@/lib/bookings";
import { dealIdOf, isEntry } from "@/lib/deals";
import {
  type Account,
  type AppState,
  type Loan,
  type Move,
  type Orig,
  ME,
  live,
  plural,
} from "@/lib/model";
import { type Cur, type Rates, convertMinor, money, moneyMinor } from "@/lib/money";
import { loanState, owedNow } from "@/lib/loans";
import { balances, openSplits } from "@/lib/splits";

/**
 * "paid $50.00 at 1 USD = 0.8621 EUR" for an amount entered in another currency; without `cur`,
 * the currency it was converted to being unknown, only what was paid.
 */
export function origLine(rec: { orig?: Orig }, cur: Cur | undefined): string {
  const o = rec.orig;
  if (!o) return "";
  const rate = cur ? ` at 1 ${o.cur} = ${o.rate} ${cur}` : "";
  return `paid ${money(o.amount, o.cur)}${rate}`;
}

export type Totals = { income: number; expense: number; missing: number };

export const missingNote = (n: number) =>
  n ? ` · ${plural(n, "transaction")} left out (no exchange rate yet)` : "";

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

/**
 * What you are owed and what you owe over the splits in progress, each a positive amount in the
 * main currency (splits with no rate left out).
 */
export function splitsOwing(state: AppState, rates: Rates | null): { owed: number; owe: number } {
  const cur = state.settings.currency;
  let owed = 0;
  let owe = 0;
  for (const g of openSplits(state)) {
    const c = convertMinor(rates, balances(g)[ME] ?? 0, g.currency, cur);
    if (Number.isNaN(c)) continue;
    if (c > 0) owed += c;
    else owe -= c;
  }
  return { owed, owe };
}

export type LoanTotals = {
  owedToYou: number;
  youOwe: number;
  /** Loans and debts only. */
  overdue: number;
  overdueInvested: number;
  putIn: number;
  returns: number;
  worth: number;
  missing: number;
};

/**
 * The Finances band over the live loans, in minor units of `to`: what you are owed and owe, how
 * many loans and how many investments are overdue on `asOf`, and what investments put in, returned
 * (interest received) and are worth now (everything still owed on them). A loan with no rate to
 * `to` is left out of the sums and counted in `missing`, but still counted when overdue; a pawn
 * debt closed by its asset's loss is owed no more.
 */
export function loanTotals(loans: Loan[], rates: Rates | null, to: Cur, asOf: string): LoanTotals {
  const out: LoanTotals = {
    owedToYou: 0,
    youOwe: 0,
    overdue: 0,
    overdueInvested: 0,
    putIn: 0,
    returns: 0,
    worth: 0,
    missing: 0,
  };
  for (const l of live(loans)) {
    if (l.closed !== undefined) continue;
    const st = loanState(l, asOf);
    if (st.overdueCount > 0) out[l.kind === "invested" ? "overdueInvested" : "overdue"]++;
    const conv = (v: number) => convertMinor(rates, v, l.currency, to);
    const owed = conv(owedNow(st));
    if (Number.isNaN(owed)) {
      out.missing++;
      continue;
    }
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

/** Assets in use: how many, how many pawned, and what they cost in minor units of `to`. */
export type AssetTotals = { owned: number; pawned: number; paid: number; missing: number };

/** An asset whose price has no rate to `to` is counted in `missing` and left out of `paid`. */
export function assetTotals(s: AppState, rates: Rates | null, to: Cur, asOf: string): AssetTotals {
  const out: AssetTotals = { owned: 0, pawned: 0, paid: 0, missing: 0 };
  for (const a of live(assetsOf(s))) {
    const { status, buy } = assetState(s, a, asOf);
    if (status !== "owning" && status !== "pawned") continue;
    out.owned++;
    if (status === "pawned") out.pawned++;
    const paid = convertMinor(rates, buy ?? 0, a.currency, to);
    if (Number.isNaN(paid)) out.missing++;
    else out.paid += paid;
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

const ASSET_WORDS: Partial<Record<Move["kind"], string>> = {
  buy: "Bought",
  sell: "Sold",
  lose: "Lost",
};

export function moveTitle(s: AppState, m: Move): string {
  if (m.name) return m.name;
  const deal = accountById(s, dealIdOf(s, m));
  if (deal) return dealWords(deal, m.kind);
  const verb = ASSET_WORDS[m.kind];
  if (verb) return `${verb} ${assetById(s, assetIdOf(m))?.name ?? "an asset"}`;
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

/* A loss carries no amount: what was lost is worked out, and unknown until the buy is here. */
function lossText(s: AppState, m: Move): string {
  const asset = assetById(s, m.from);
  const gain = asset ? assetGain(s, asset.id) : null;
  if (!asset || gain === null) return "—";
  return (gain > 0 ? "+" : "") + moneyMinor(gain, asset.currency);
}

/** Seen from `account`; else from the one wallet or fund it touches; else unsigned. */
export function moveSigned(s: AppState, m: Move, account?: string): string {
  if (m.kind === "lose") return lossText(s, m);
  if (account && m.from === account) return "−" + sideText(s, m, "from");
  if (account && m.to === account) return "+" + sideText(s, m, "to");
  const out = onEveryday(s, m.from);
  const into = onEveryday(s, m.to);
  if (out && !into) return "−" + sideText(s, m, "from");
  if (into && !out) return "+" + sideText(s, m, "to");
  return sideText(s, m, m.from ? "from" : "to");
}

/* `orig` describes the deal's side of a deal's move and the asset's of a buy or sale, else the
   move's first account; undefined when that account is unknown. */
function origCur(s: AppState, m: Move): Cur | undefined {
  const id = isEntry(m) ? dealIdOf(s, m) : (assetIdOf(m) ?? m.from ?? m.to);
  return accountById(s, id)?.currency;
}

export const moveOrigLine = (s: AppState, m: Move): string => origLine(m, origCur(s, m));

export function moveMeta(s: AppState, m: Move): string {
  const sides = [m.from, m.to].filter((id) => id !== undefined);
  const parts = [m.date || "no date", sides.map((id) => accountName(s, id)).join(" to ")];
  if (m.orig) parts.push(moveOrigLine(s, m));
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
  const categories = lines.map((b) => b.category || UNCATEGORISED);
  const costOf = costTarget(s, m.asset)?.name ?? "";
  const words = [moveTitle(s, m), m.notes, costOf, ...categories, ...names];
  return words.join(" ").toLowerCase().includes(q);
}

const inCategory = (b: Booking, cat: string): boolean => (b.category || UNCATEGORISED) === cat;

function matches(s: AppState, m: Move, lines: Booking[], f: MoveFilter): boolean {
  if (f.type && typeOf(m, lines) !== f.type) return false;
  if (f.cat && !lines.some((b) => inCategory(b, f.cat))) return false;
  const q = f.q.trim().toLowerCase();
  return !q || matchesText(s, m, lines, q);
}

/* The moves of wallets and funds that pass the filter, with the lines that pass it too. */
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

/** Newest first; within a day the last entered first. */
export const dailyMoves = (s: AppState, f: MoveFilter): Move[] =>
  daily(s, f)
    .moves.reverse()
    .sort((a, b) => b.date.localeCompare(a.date));

export const dailyBookings = (s: AppState, f: MoveFilter): Booking[] => daily(s, f).lines;

/** Income and spending of the lines, in minor units of `to`. */
export function bookingTotals(list: Booking[], to: Cur, rates: Rates | null): Totals {
  const out: Totals = { income: 0, expense: 0, missing: 0 };
  /* A repayment books interest and fees as two lines, but is one transaction left out. */
  const left = new Set<string>();
  for (const b of list) {
    const c = convertMinor(rates, b.minor, b.cur, to);
    if (Number.isNaN(c)) left.add(b.move);
    else out[b.kind] += c;
  }
  out.missing = left.size;
  return out;
}

/**
 * How many transactions of the `span` months, `month` apart, have no rate to `to`. `month` is
 * left to its own count.
 */
export function leftOutElsewhere(
  list: Booking[],
  span: string[],
  month: string,
  to: Cur,
  rates: Rates | null,
): number {
  const others = new Set(span.filter((x) => x !== month));
  const lines = list.filter((b) => others.has(b.date.slice(0, 7)));
  return bookingTotals(lines, to, rates).missing;
}

/** What the Summary says of the lines that used no account, "" when there are none. */
export function noAccountNote(list: Booking[], to: Cur, rates: Rates | null): string {
  const t = bookingTotals(
    list.filter((b) => !b.account),
    to,
    rates,
  );
  if (!t.income && !t.expense) return "";
  const both = t.income && t.expense;
  const amount = both
    ? `${moneyMinor(t.income, to)} of income and ${moneyMinor(t.expense, to)} of spending`
    : moneyMinor(t.income || t.expense, to);
  return `Includes ${amount} that is on no account.`;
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
