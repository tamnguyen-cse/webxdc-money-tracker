/**
 * The interest engine for loans and investments. Pure: everything a loan shows (balances,
 * interest owed, how each repayment was split, what is due and overdue) is derived here from
 * its terms and entries, never stored. Amounts in and out are minor units; entry amounts and
 * the terms' `fixed` and `total` are whole units, converted with `minor()`.
 *
 * Interest by days (`base × rate × days / 365`) applies only to payback `due` and `whenever`.
 * A repayment covers accrued interest first, then charges, then the base. Interest that
 * compounding added to the base is still interest: a repayment pays it after the charges and
 * before the amount lent, and books it as interest.
 *
 * Payback `period` and `equal` follow a schedule of instalments dated `addPeriods(start, k)`,
 * each worth `rate ÷ periods per year`. On `equal` the schedule is fixed by the terms and the
 * lend entries, and extra money pays later instalments ahead; on `period` the base comes back
 * whenever, and each instalment's interest follows the base actually owed during its period.
 */

import { type Errors, errorsOf, firstError } from "@/lib/errors";
import {
  type Earn,
  type Loan,
  type LoanEntry,
  type LoanEntryKind,
  live,
  type Payback,
  type Period,
  PERIODS,
  type Terms,
} from "@/lib/model";
import { minor, moneyMinor } from "@/lib/money";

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
const perYearOf = (period: Period | undefined): number =>
  PERIODS.find((p) => p.value === period)?.perYear ?? 12;

/**
 * The date `k` periods after `start`, always counted from `start` itself: a day 29–31 falls on
 * the month's last day in shorter months (31 Jan → 28 Feb → 31 Mar).
 */
export function addPeriods(start: string, period: Period, k: number): string {
  const perYear = perYearOf(period);
  const monthIndex = +start.slice(5, 7) - 1 + (12 / perYear) * k;
  const year = +start.slice(0, 4) + Math.floor(monthIndex / 12);
  const month = monthIndex - 12 * Math.floor(monthIndex / 12);
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${year}-${pad(month + 1)}-${pad(Math.min(+start.slice(8, 10), lastDay))}`;
}

const KIND_ORDER: Record<LoanEntryKind, number> = { lend: 0, charge: 1, repay: 2 };

/** Entries by date; on one date lend, then charge, then repay; then by id. */
function sortedEntries(entries: LoanEntry[]): LoanEntry[] {
  return [...entries].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      a.id.localeCompare(b.id),
  );
}

/** One instalment of a schedule while a walk runs: what falls due, and what of it is paid. */
type Slot = { date: string; interest: number; base: number; paidI: number; paidB: number };

/** The running totals of one walk through a loan's history. */
type Run = {
  slots: Slot[];
  base: number;
  capital: number;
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
  run.capital += run.accrued;
  run.accrued = 0;
}

/** Compounds on every date still in `folds` that comes before `date`, taking it off. */
function foldBefore(run: Run, folds: string[], date: string, rate: number): void {
  while (folds.length > 0 && (folds[0] ?? "") < date) compound(run, folds.shift() ?? "", rate);
}

/** Books a repayment's `split`; `left` is what it paid beyond everything owed. */
function settle(run: Run, e: LoanEntry, split: Split, left: number): void {
  if (left > 0 && !run.over) run.over = { date: e.date, amount: left };
  run.fees -= split.fees;
  run.base -= split.base;
  run.paidInterest += split.interest;
  run.paidFees += split.fees;
  run.paidBase += split.base;
  run.splits[e.id] = split;
}

/** Pays accrued interest, then charges, then compounded interest, then the amount lent. */
function repay(run: Run, e: LoanEntry, amount: number): void {
  const interest = Math.min(amount, run.accrued);
  const fees = Math.min(amount - interest, run.fees);
  const capital = Math.min(amount - interest - fees, run.capital);
  const base = Math.min(amount - interest - fees - capital, run.base - run.capital);
  run.accrued -= interest;
  run.capital -= capital;
  run.base -= capital;
  const left = amount - interest - fees - capital - base;
  settle(run, e, { interest: interest + capital, fees, base }, left);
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

const entriesTo = (loan: Loan, until: string): LoanEntry[] =>
  sortedEntries(loan.entries).filter((e) => e.date <= until);

const newRun = (last: string): Run => ({
  slots: [],
  base: 0,
  capital: 0,
  accrued: 0,
  fees: 0,
  lent: 0,
  paidBase: 0,
  paidInterest: 0,
  paidFees: 0,
  splits: {},
  last,
  totalAdded: false,
  over: null,
});

/** Walks the entries dated up to `until` and accrues interest by days to `until`. */
function dayWalk(loan: Loan, until: string): Run {
  const rate = dayRate(loan.terms);
  const entries = entriesTo(loan, until);
  const first = entries[0]?.date ?? loan.start;
  const run = newRun(first < loan.start ? first : loan.start);
  const folds = compoundDates(loan, until);
  for (const e of entries) {
    foldBefore(run, folds, e.date, rate);
    accrueTo(run, e.date, rate);
    apply(run, loan, e);
  }
  for (const d of folds) compound(run, d, rate);
  accrueTo(run, until, rate);
  return run;
}

type Part = { interest: number; base: number };

/** An even share of `total` over `n`, rounded, but never so big the last share goes negative. */
function share(total: number, n: number): number {
  const each = Math.round(total / n);
  return each * (n - 1) <= total ? each : Math.floor(total / n);
}

/** `base` and `interest` each in `n` equal parts; the last part takes the rounding. */
function flatParts(base: number, interest: number, n: number): Part[] {
  const b = share(base, n);
  const i = share(interest, n);
  const parts: Part[] = [];
  for (let k = 1; k < n; k++) parts.push({ interest: i, base: b });
  parts.push({ interest: interest - i * (n - 1), base: base - b * (n - 1) });
  return parts;
}

/** An annuity: equal payments at rate `r` a period, interest on what is still owed. */
function decliningParts(base: number, r: number, n: number): Part[] {
  const pay = Math.round((base * r) / (1 - (1 + r) ** -n));
  const parts: Part[] = [];
  let left = base;
  for (let k = 1; k <= n; k++) {
    const interest = Math.round(left * r);
    const part = k === n ? left : Math.min(left, Math.max(0, pay - interest));
    parts.push({ interest, base: part });
    left -= part;
  }
  return parts;
}

/**
 * `amount` paid back over `n` equal payments under the loan's terms. `opening` marks the first
 * amount lent, the only one a fixed total earns on; lent more keeps the total as it is.
 */
function equalParts(loan: Loan, amount: number, n: number, opening: boolean): Part[] {
  const t = loan.terms;
  const perYear = perYearOf(t.period);
  const rate = t.earn === "rate" ? (t.rate ?? 0) : 0;
  if (rate > 0 && t.style === "declining") return decliningParts(amount, rate / 100 / perYear, n);
  let interest = Math.round((amount * rate * n) / (100 * perYear));
  if (t.earn === "total") {
    interest = opening ? Math.max(0, minor(t.total ?? 0, loan.currency) - amount) : 0;
  }
  return flatParts(amount, interest, n);
}

/**
 * Lent more on an equal-payments deal: spread over the instalments after its date as a fresh
 * schedule of its own, or, unspread (or with none left), added to the last instalment's base.
 */
function lendMore(run: Run, loan: Loan, e: LoanEntry, amount: number): void {
  const later = run.slots.filter((s) => s.date > e.date);
  const last = run.slots.at(-1);
  if (!e.spread || later.length === 0) {
    if (last) last.base += amount;
    return;
  }
  const parts = equalParts(loan, amount, later.length, false);
  later.forEach((s, k) => {
    s.interest += parts[k]?.interest ?? 0;
    s.base += parts[k]?.base ?? 0;
  });
}

/** Pays instalments in date order, each its interest, then charges, then its base. */
function payEqual(run: Run, e: LoanEntry, amount: number): void {
  let left = amount;
  const take = (owed: number): number => {
    const paid = Math.min(left, owed);
    left -= paid;
    return paid;
  };
  const split: Split = { interest: 0, fees: 0, base: 0 };
  for (const s of run.slots) {
    const interest = take(s.interest - s.paidI);
    split.fees += take(run.fees - split.fees);
    const base = take(s.base - s.paidB);
    s.paidI += interest;
    s.paidB += base;
    split.interest += interest;
    split.base += base;
  }
  split.fees += take(run.fees - split.fees);
  settle(run, e, split, left);
}

/** Pays the due instalments' interest oldest first, then charges, then the base. */
function payPeriod(run: Run, e: LoanEntry, amount: number): void {
  let left = amount;
  const split: Split = { interest: 0, fees: 0, base: 0 };
  for (const s of run.slots) {
    const interest = Math.min(left, s.interest - s.paidI);
    s.paidI += interest;
    split.interest += interest;
    left -= interest;
  }
  split.fees = Math.min(left, run.fees);
  split.base = Math.min(left - split.fees, run.base);
  left -= split.fees + split.base;
  let credit = split.base;
  for (const s of run.slots) {
    const base = Math.min(credit, s.base - s.paidB);
    s.paidB += base;
    credit -= base;
  }
  settle(run, e, split, left);
}

/** Applies a scheduled deal's entry; on equal payments every lend but `opening` is lent more. */
function applyScheduled(run: Run, loan: Loan, e: LoanEntry, opening?: LoanEntry): void {
  const amount = minor(e.amount, loan.currency);
  if (e.kind === "charge") run.fees += amount;
  if (e.kind === "repay") {
    if (loan.terms.payback === "equal") payEqual(run, e, amount);
    else payPeriod(run, e, amount);
  }
  if (e.kind !== "lend") return;
  run.base += amount;
  run.lent += amount;
  if (loan.terms.payback === "equal" && e !== opening) lendMore(run, loan, e, amount);
}

/**
 * An equal-payments deal: the schedule from the first amount lent, whatever its date, then the
 * entries; every later lend is lent more.
 */
function equalWalk(loan: Loan, until: string): Run {
  const entries = entriesTo(loan, until);
  const t = loan.terms;
  const opening = entries.find((e) => e.kind === "lend");
  const amount = opening ? minor(opening.amount, loan.currency) : 0;
  const run = newRun(loan.start);
  const parts = equalParts(loan, amount, Math.max(1, t.term ?? 1), true);
  run.slots = parts.map((p, k) => ({
    date: addPeriods(loan.start, t.period ?? "month", k + 1),
    ...p,
    paidI: 0,
    paidB: 0,
  }));
  for (const e of entries) applyScheduled(run, loan, e, opening);
  return run;
}

/** Where an interest-each-period deal stands within its running period. */
type Clock = { k: number; last: string; baseDays: number; held: boolean };

function advance(run: Run, clock: Clock, date: string): void {
  const days = dayNumber(date) - dayNumber(clock.last);
  if (days <= 0) return;
  clock.baseDays += run.base * days;
  if (run.base > 0) clock.held = true;
  clock.last = date;
}

/** Instalment interest: the base owed in each stretch of the period, weighed by its days. */
function periodInterest(loan: Loan, clock: Clock, periodDays: number): number {
  const t = loan.terms;
  if (t.earn === "fixed") return clock.held ? minor(t.fixed ?? 0, loan.currency) : 0;
  if (t.earn !== "rate" || periodDays <= 0) return 0;
  return Math.round((clock.baseDays * (t.rate ?? 0)) / (100 * perYearOf(t.period) * periodDays));
}

/** Closes the running instalment on its `date`; the last of a term also returns the base. */
function closeSlot(run: Run, loan: Loan, clock: Clock, date: string): void {
  advance(run, clock, date);
  const from = addPeriods(loan.start, loan.terms.period ?? "month", clock.k - 1);
  const interest = periodInterest(loan, clock, dayNumber(date) - dayNumber(from));
  const base = clock.k === loan.terms.term ? run.base : 0;
  if (interest > 0 || base > 0) run.slots.push({ date, interest, base, paidI: 0, paidB: 0 });
  clock.k += 1;
  clock.baseDays = 0;
  clock.held = run.base > 0;
}

/** Closes every instalment dated up to `upTo`, and none past the term. */
function closeSlots(run: Run, loan: Loan, clock: Clock, upTo: string): void {
  const t = loan.terms;
  for (;;) {
    if (t.term && clock.k > t.term) return;
    const date = addPeriods(loan.start, t.period ?? "month", clock.k);
    if (date > upTo) return;
    closeSlot(run, loan, clock, date);
  }
}

/** An interest-each-period deal to `until`; `ahead` also closes the next instalment after it. */
function periodWalk(loan: Loan, until: string, ahead: boolean): Run {
  const run = newRun(loan.start);
  const clock: Clock = { k: 1, last: loan.start, baseDays: 0, held: false };
  for (const e of entriesTo(loan, until)) {
    closeSlots(run, loan, clock, e.date);
    advance(run, clock, e.date);
    applyScheduled(run, loan, e);
  }
  closeSlots(run, loan, clock, until);
  if (ahead) {
    closeSlots(run, loan, clock, addPeriods(loan.start, loan.terms.period ?? "month", clock.k));
  }
  return run;
}

const scheduled = (loan: Pick<Loan, "terms">): boolean =>
  loan.terms.payback === "period" || loan.terms.payback === "equal";

/** Walks a loan's history to `until`; `ahead` lets a periodic deal show its next instalment. */
function walk(loan: Loan, until: string, ahead = false): Run {
  if (loan.terms.payback === "equal") return equalWalk(loan, until);
  if (loan.terms.payback === "period") return periodWalk(loan, until, ahead);
  return dayWalk(loan, until);
}

const unpaid = (s: Slot): number => s.interest + s.base - s.paidI - s.paidB;
const instalment = (s: Slot): Instalment => ({
  date: s.date,
  interest: s.interest,
  base: s.base,
  paid: s.paidI + s.paidB,
});

/** A scheduled deal: interest owed is what fell due by `asOf`; overdue is what fell due before. */
function scheduleState(run: Run, asOf: string): Partial<LoanState> {
  let interest = 0;
  let overdue = 0;
  let overdueCount = 0;
  for (const s of run.slots) {
    if (s.date <= asOf) interest += s.interest - s.paidI;
    if (s.date < asOf && unpaid(s) > 0) {
      overdue += unpaid(s);
      overdueCount += 1;
    }
  }
  const next = run.slots.find((s) => s.date >= asOf && unpaid(s) > 0);
  const settled = run.base + run.fees === 0 && run.slots.every((s) => unpaid(s) === 0);
  return {
    interest,
    schedule: run.slots.map(instalment),
    next: next ? instalment(next) : null,
    overdue,
    overdueCount,
    paidOff: run.lent > 0 && settled,
  };
}

/** What was repaid after `after`, up to and including `upTo`. */
function repaidBetween(loan: Loan, after: string, upTo: string): number {
  let paid = 0;
  for (const e of loan.entries) {
    if (e.kind === "repay" && e.date > after && e.date <= upTo)
      paid += minor(e.amount, loan.currency);
  }
  return paid;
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
  const overdue = Math.max(0, owed - repaidBetween(loan, due, asOf));
  return { overdue, overdueCount: overdue > 0 ? 1 : 0 };
}

/**
 * Everything a loan owes and has paid as of `asOf`, from its terms and the entries dated up to
 * then. Entries may be stored in any order.
 */
export function loanState(loan: Loan, asOf: string): LoanState {
  const run = walk(loan, asOf, true);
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
  if (scheduled(loan)) Object.assign(st, scheduleState(run, asOf));
  return st;
}

/** Base, interest and charges owed now. */
export const owedNow = (st: LoanState): number => st.base + st.interest + st.fees;

/**
 * The most a repayment on `date` may be; `exceptEntry` is the repay being edited, left out. On
 * equal payments that is everything still owed on the schedule, paid ahead.
 */
export function maxPayment(loan: Loan, date: string, exceptEntry?: string): number {
  const entries = loan.entries.filter((e) => e.id !== exceptEntry);
  const st = loanState({ ...loan, entries }, date);
  if (loan.terms.payback !== "equal") return owedNow(st);
  let left = st.fees;
  for (const i of st.schedule) left += i.interest + i.base - i.paid;
  return left;
}

/** The start date or the last entry's date, whichever is later: where a history ends. */
function historyEnd(loan: Loan): string {
  let end = loan.start;
  for (const e of loan.entries) if (e.date > end) end = e.date;
  return end;
}

/**
 * How each repayment was split. A split depends only on the entries up to its date, so the walk
 * stops at the last entry.
 */
export const loanSplits = (loan: Loan): Record<string, Split> =>
  walk(loan, historyEnd(loan)).splits;

/** "" or why the history does not add up: a repayment that pays more than was owed. */
export function historyProblem(loan: Loan): string {
  const over = walk(loan, historyEnd(loan)).over;
  if (!over) return "";
  const amount = moneyMinor(over.amount, loan.currency);
  return `The repayment on ${over.date} would pay ${amount} more than was owed.`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "01 Jan" for "2026-01-01". */
export const dayMonth = (d: string): string => `${d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}`;

/** "01 Jan", with the year added when it is not the year of `asOf`. */
export const shortDate = (d: string, asOf: string): string =>
  d.slice(0, 4) === asOf.slice(0, 4) ? dayMonth(d) : `${dayMonth(d)} ${d.slice(0, 4)}`;

/** The date the oldest overdue money fell due: the first unpaid instalment, or the due date. */
function oldestDue(loan: Loan, st: LoanState): string {
  const first = st.schedule.find((i) => i.interest + i.base > i.paid);
  return first?.date ?? loan.terms.due ?? loan.start;
}

/**
 * A message for the other person about what is overdue as of `asOf` (the day `st` was worked
 * out for), e.g. to share into the chat.
 */
export function reminderText(loan: Loan, st: LoanState, asOf: string): string {
  const what = loan.kind === "invested" ? "investment" : "loan";
  const overdue = moneyMinor(st.overdue, loan.currency);
  const lent = moneyMinor(st.lent, loan.currency);
  const date = shortDate(oldestDue(loan, st), asOf);
  return `Hi ${loan.person}, ${overdue} was due on ${date} for the ${what} of ${lent}.`;
}

export type Due = { loan: Loan; date: string; amount: number; overdue: boolean };

/** A loan's overdue money, and its next payment when that falls within `days` of `asOf`. */
function loanDue(loan: Loan, asOf: string, days: number): Due[] {
  const st = loanState(loan, asOf);
  const rows: Due[] = [];
  if (st.overdueCount > 0) {
    rows.push({ loan, date: oldestDue(loan, st), amount: st.overdue, overdue: true });
  }
  const next = st.next;
  if (next && dayNumber(next.date) - dayNumber(asOf) <= days) {
    const amount = next.interest + next.base - next.paid;
    rows.push({ loan, date: next.date, amount, overdue: false });
  }
  return rows;
}

/**
 * What live loans have overdue (oldest first), then what falls due from `asOf` to `days` days
 * after it, by date. Amounts are minor units of each loan's currency. A deal paid back
 * whenever has no due date, so it never shows.
 */
export function dueSoon(loans: Loan[], asOf: string, days = 14): Due[] {
  return live(loans)
    .flatMap((l) => loanDue(l, asOf, days))
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.date.localeCompare(b.date));
}

const EARNS = new Set<Earn>(["none", "rate", "fixed", "total"]);
const PAYBACKS = new Set<Payback>(["period", "equal", "due", "whenever"]);
const isPeriod = (p: unknown): boolean => PERIODS.some((x) => x.value === p);
const isDate = (d: unknown): boolean => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
const positive = (n: unknown): boolean => typeof n === "number" && Number.isFinite(n) && n > 0;

function fixedProblem(t: Terms): string {
  if (!positive(t.fixed)) return "Enter the amount earned each period.";
  if (t.payback !== "period") return "A fixed amount per period is paid each period.";
  return "";
}

function totalProblem(t: Terms, firstLend: number): string {
  if (!positive(t.total)) return "Enter the total to pay back.";
  if ((t.total ?? 0) < firstLend) return "The total to pay back is less than the amount lent.";
  if (t.payback === "period") {
    return "A fixed total is paid back at a due date, whenever, or in equal payments.";
  }
  return "";
}

function earnProblem(t: Terms, firstLend: number): string {
  if (t.earn === "rate" && !positive(t.rate)) return "Enter a yearly rate above 0.";
  if (t.earn === "fixed") return fixedProblem(t);
  if (t.earn === "total") return totalProblem(t, firstLend);
  return "";
}

function equalProblem(t: Terms): string {
  if (!Number.isInteger(t.term) || (t.term ?? 0) < 1) return "Enter 1 or more payments.";
  if (t.style !== undefined && t.style !== "flat" && t.style !== "declining") {
    return "Choose flat or declining payments.";
  }
  return "";
}

function dueProblem(t: Terms, start: string): string {
  if (!isDate(t.due)) return "Enter the due date.";
  if ((t.due ?? "") < start) return "The due date is before the start date.";
  return "";
}

function paybackProblem(t: Terms, start: string): string {
  if (scheduled({ terms: t }) && !isPeriod(t.period)) return "Choose how often payments fall due.";
  if (t.payback === "equal") return equalProblem(t);
  if (t.payback === "due") return dueProblem(t, start);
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

type TermsLoan = Pick<Loan, "kind" | "start" | "terms">;

/**
 * What is wrong with these terms, by the part of the form it belongs to. `firstLend` is the first
 * amount lent, in whole units like the terms' `total`.
 */
export function termsErrors(
  loan: TermsLoan,
  firstLend: number,
): Errors<"earn" | "payback" | "compound"> {
  const raw: unknown = loan.terms;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { earn: "The deal has no terms." };
  }
  const t = raw as Terms;
  if (!EARNS.has(t.earn)) return { earn: "Choose how the deal earns." };
  if (!PAYBACKS.has(t.payback)) return { payback: "Choose how the deal is paid back." };
  return errorsOf({
    earn: earnProblem(t, firstLend),
    payback: paybackProblem(t, loan.start),
    compound: compoundProblem(t),
  });
}

/** "" or the first reason these terms cannot be saved. */
export const termsProblem = (loan: TermsLoan, firstLend: number): string =>
  firstError(termsErrors(loan, firstLend));
