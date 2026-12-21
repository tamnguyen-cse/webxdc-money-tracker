/**
 * The interest engine for loans and investments. Pure: everything a loan shows (balances,
 * interest owed, how each repayment was split, what is due and overdue) is derived here from
 * its terms and entries, never stored. Amounts in and out are minor units; entry amounts and
 * the terms' `fixed` and `total` are whole units, converted with `minor()`.
 *
 * Interest by days (`base × rate × days / 365`) applies only to payback `due` and `whenever`.
 * A repayment covers accrued interest first, then charges, then the base.
 */

import { minor, moneyMinor } from "@/lib/money";
import {
  type Earn,
  type Loan,
  type LoanEntry,
  type LoanEntryKind,
  type Payback,
  type Period,
  PERIODS,
  type Terms,
} from "@/lib/model";

export type Split = { interest: number; fees: number; base: number };
export type Instalment = { date: string; interest: number; base: number; paid: number };
export type LoanState = {
  lent: number;
  base: number;
  interest: number;
  fees: number;
  paidBase: number;
  paidInterest: number;
  paidFees: number;
  schedule: Instalment[];
  next: Instalment | null;
  overdue: number;
  overdueCount: number;
  paidOff: boolean;
  splits: Record<string, Split>;
};

/** Interest on `base` minor units at `ratePct` % a year for `days` days, rounded half up. */
export const yearInterest = (base: number, ratePct: number, days: number): number =>
  Math.round((base * ratePct * days) / 36_500);

const DAY_MS = 86_400_000;
const dayNumber = (d: string): number =>
  Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY_MS;
const pad = (n: number): string => String(n).padStart(2, "0");

/**
 * The date `k` periods after `start`, always counted from `start` itself: a day 29–31 falls on
 * the month's last day in shorter months (31 Jan → 28 Feb → 31 Mar).
 */
export function addPeriods(start: string, period: Period, k: number): string {
  const perYear = PERIODS.find((p) => p.value === period)?.perYear ?? 12;
  const monthIndex = +start.slice(5, 7) - 1 + (12 / perYear) * k;
  const year = +start.slice(0, 4) + Math.floor(monthIndex / 12);
  const month = monthIndex - 12 * Math.floor(monthIndex / 12);
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${year}-${pad(month + 1)}-${pad(Math.min(+start.slice(8, 10), lastDay))}`;
}

const KIND_ORDER: Record<LoanEntryKind, number> = { lend: 0, repay: 1, charge: 2 };

/** Entries by date; on one date lend, then repay, then charge; then by id. */
function sortedEntries(entries: LoanEntry[]): LoanEntry[] {
  return [...entries].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      a.id.localeCompare(b.id),
  );
}

/** The running totals of one walk through a loan's history. */
type Run = {
  base: number;
  accrued: number;
  fees: number;
  lent: number;
  paidBase: number;
  paidInterest: number;
  paidFees: number;
  splits: Record<string, Split>;
  last: string;
  totalAdded: boolean;
  over: { date: string; amount: number } | null;
};

/** The yearly rate that accrues by days, or 0 when this loan's interest is not by days. */
function dayRate(t: Terms): number {
  const byDays = t.payback === "due" || t.payback === "whenever";
  return t.earn === "rate" && byDays ? (t.rate ?? 0) : 0;
}

function accrueTo(run: Run, date: string, rate: number): void {
  const days = dayNumber(date) - dayNumber(run.last);
  if (days <= 0) return;
  run.accrued += yearInterest(run.base, rate, days);
  run.last = date;
}

/** Compounding dates up to `until`: unpaid interest joins the base on each. */
function compoundDates(loan: Loan, until: string): string[] {
  const period = loan.terms.compound;
  if (!period || !dayRate(loan.terms)) return [];
  const dates: string[] = [];
  for (let k = 1; ; k++) {
    const d = addPeriods(loan.start, period, k);
    if (d > until) return dates;
    dates.push(d);
  }
}

function compound(run: Run, date: string, rate: number): void {
  accrueTo(run, date, rate);
  run.base += run.accrued;
  run.accrued = 0;
}

function repay(run: Run, e: LoanEntry, amount: number): void {
  const interest = Math.min(amount, run.accrued);
  const fees = Math.min(amount - interest, run.fees);
  const base = Math.min(amount - interest - fees, run.base);
  const left = amount - interest - fees - base;
  if (left > 0 && !run.over) run.over = { date: e.date, amount: left };
  run.accrued -= interest;
  run.fees -= fees;
  run.base -= base;
  run.paidInterest += interest;
  run.paidFees += fees;
  run.paidBase += base;
  run.splits[e.id] = { interest, fees, base };
}

function apply(run: Run, loan: Loan, e: LoanEntry): void {
  const amount = minor(e.amount, loan.currency);
  if (e.kind === "repay") return repay(run, e, amount);
  if (e.kind === "charge") {
    run.fees += amount;
    return;
  }
  if (loan.terms.earn === "total" && !run.totalAdded) {
    run.accrued += Math.max(0, minor(loan.terms.total ?? 0, loan.currency) - amount);
    run.totalAdded = true;
  }
  run.base += amount;
  run.lent += amount;
}

/** Walks the entries dated up to `until` and accrues interest to `until`. */
function walk(loan: Loan, until: string): Run {
  const rate = dayRate(loan.terms);
  const entries = sortedEntries(loan.entries).filter((e) => e.date <= until);
  const first = entries[0]?.date ?? loan.start;
  const run: Run = {
    base: 0,
    accrued: 0,
    fees: 0,
    lent: 0,
    paidBase: 0,
    paidInterest: 0,
    paidFees: 0,
    splits: {},
    last: first < loan.start ? first : loan.start,
    totalAdded: false,
    over: null,
  };
  const folds = compoundDates(loan, until);
  let f = 0;
  for (const e of entries) {
    while (f < folds.length && (folds[f] ?? "") < e.date) compound(run, folds[f++] ?? "", rate);
    accrueTo(run, e.date, rate);
    apply(run, loan, e);
  }
  while (f < folds.length) compound(run, folds[f++] ?? "", rate);
  accrueTo(run, until, rate);
  return run;
}

/** A due-date deal: the one payment due on `due`, and what of it is overdue after that day. */
function dueState(loan: Loan, asOf: string): Partial<LoanState> {
  const due = loan.terms.due;
  if (!due) return {};
  const atDue = walk(loan, due);
  const owed = atDue.base + atDue.accrued + atDue.fees;
  if (asOf <= due) {
    if (!owed) return {};
    const next = { date: due, interest: atDue.accrued, base: atDue.base + atDue.fees, paid: 0 };
    return { next };
  }
  let paidAfter = 0;
  for (const e of loan.entries) {
    if (e.kind === "repay" && e.date > due && e.date <= asOf) {
      paidAfter += minor(e.amount, loan.currency);
    }
  }
  const overdue = Math.max(0, owed - paidAfter);
  return { overdue, overdueCount: overdue > 0 ? 1 : 0 };
}

/**
 * Everything a loan owes and has paid as of `asOf`, from its terms and the entries dated up to
 * then. Entries may be stored in any order.
 */
export function loanState(loan: Loan, asOf: string): LoanState {
  const run = walk(loan, asOf);
  const st: LoanState = {
    lent: run.lent,
    base: run.base,
    interest: run.accrued,
    fees: run.fees,
    paidBase: run.paidBase,
    paidInterest: run.paidInterest,
    paidFees: run.paidFees,
    schedule: [],
    next: null,
    overdue: 0,
    overdueCount: 0,
    paidOff: run.lent > 0 && run.base + run.accrued + run.fees === 0,
    splits: run.splits,
  };
  if (loan.terms.payback === "due") Object.assign(st, dueState(loan, asOf));
  return st;
}

/** Base, interest and charges owed now. */
export const owedNow = (st: LoanState): number => st.base + st.interest + st.fees;

/** The most a repayment on `date` may be; `exceptEntry` is the repay being edited, left out. */
export function maxPayment(loan: Loan, date: string, exceptEntry?: string): number {
  const entries = loan.entries.filter((e) => e.id !== exceptEntry);
  return owedNow(loanState({ ...loan, entries }, date));
}

/** "" or why the history does not add up: a repayment that pays more than was owed. */
export function historyProblem(loan: Loan): string {
  let end = loan.start;
  for (const e of loan.entries) if (e.date > end) end = e.date;
  const over = walk(loan, end).over;
  if (!over) return "";
  const amount = moneyMinor(over.amount, loan.currency);
  return `The repayment on ${over.date} would pay ${amount} more than was owed.`;
}

const EARNS = new Set<Earn>(["none", "rate", "fixed", "total"]);
const PAYBACKS = new Set<Payback>(["period", "equal", "due", "whenever"]);
const isPeriod = (p: unknown): boolean => PERIODS.some((x) => x.value === p);
const isDate = (d: unknown): boolean => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
const positive = (n: unknown): boolean => typeof n === "number" && Number.isFinite(n) && n > 0;

function earnProblem(t: Terms, firstLend: number): string {
  if (t.earn === "rate" && !positive(t.rate)) return "Enter a yearly rate above 0.";
  if (t.earn === "fixed") {
    if (!positive(t.fixed)) return "Enter the amount earned each period.";
    if (t.payback !== "period") return "A fixed amount per period is paid each period.";
  }
  if (t.earn === "total") {
    if (!positive(t.total)) return "Enter the total to pay back.";
    if ((t.total ?? 0) < firstLend) return "The total to pay back is less than the amount lent.";
    if (t.payback === "period") {
      return "A fixed total is paid back at a due date, whenever, or in equal payments.";
    }
  }
  return "";
}

function paybackProblem(t: Terms, start: string): string {
  if ((t.payback === "period" || t.payback === "equal") && !isPeriod(t.period)) {
    return "Choose how often payments fall due.";
  }
  if (t.payback === "equal") {
    if (!Number.isInteger(t.term) || (t.term ?? 0) < 1) return "Enter 1 or more payments.";
    if (t.style !== undefined && t.style !== "flat" && t.style !== "declining") {
      return "Choose flat or declining payments.";
    }
  }
  if (t.payback === "due") {
    if (!isDate(t.due)) return "Enter the due date.";
    if ((t.due ?? "") < start) return "The due date is before the start date.";
  }
  return "";
}

function compoundProblem(t: Terms): string {
  if (t.compound === undefined) return "";
  if (!isPeriod(t.compound)) return "Choose how often interest compounds.";
  if (t.earn !== "rate") return "Only a yearly rate compounds.";
  if (t.payback === "period" || t.payback === "equal") {
    return "Compounding goes only with paying back at a due date or whenever.";
  }
  return "";
}

/**
 * "" or why these terms cannot be saved. `firstLend` is the first amount lent, in whole units
 * like the terms' `total`.
 */
export function termsProblem(
  loan: Pick<Loan, "kind" | "start" | "terms">,
  firstLend: number,
): string {
  const raw: unknown = loan.terms;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "The deal has no terms.";
  const t = raw as Terms;
  if (!EARNS.has(t.earn)) return "Choose how the deal earns.";
  if (!PAYBACKS.has(t.payback)) return "Choose how the deal is paid back.";
  return earnProblem(t, firstLend) || paybackProblem(t, loan.start) || compoundProblem(t);
}
