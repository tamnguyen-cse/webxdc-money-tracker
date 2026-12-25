/**
 * The two Finances warnings, in words: debts falling due against the money in wallets, and too
 * much owed by one person. Unlike amounts are never compared: without an exchange rate each
 * currency is shown on its own.
 */

import { balances } from "@/lib/accounts";
import { openDeals } from "@/lib/deals";
import { type LoanState, loanState, owedNow } from "@/lib/loans";
import { type AppState, type Loan, live, plural } from "@/lib/model";
import { type Cur, type Rates, convertMinor, fxRate, moneyMinor } from "@/lib/money";

export type Warning = { text: string; warn: boolean };

const DAYS_AHEAD = 30;

/** Minor units of `cur`. */
type Amount = { cur: Cur; minor: number };
type Money = { main: Cur; rates: Rates | null };

/* One amount per currency, without the zeros. */
function grouped(list: Amount[]): Amount[] {
  const by = new Map<Cur, number>();
  for (const a of list) by.set(a.cur, (by.get(a.cur) ?? 0) + (a.minor || 0));
  return [...by].filter(([, minor]) => minor).map(([cur, minor]) => ({ cur, minor }));
}

/* The one currency they all add up in: their own, else the main one; null without the rates. */
function sharedCur(list: Amount[], { main, rates }: Money): Cur | null {
  const curs = grouped(list).map((a) => a.cur);
  if (curs.length <= 1) return curs[0] ?? main;
  return curs.every((c) => fxRate(rates, c, main) > 0) ? main : null;
}

const sumIn = (list: Amount[], cur: Cur, { rates }: Money): number =>
  grouped(list).reduce((sum, a) => sum + convertMinor(rates, a.minor, a.cur, cur), 0);

/* "€300.00", or each currency when they do not add up: "₫5,000,000 and ¥20,000". */
function amountText(list: Amount[], money: Money, cur = sharedCur(list, money)): string {
  if (cur) return moneyMinor(sumIn(list, cur, money), cur);
  const each = grouped(list).map((a) => moneyMinor(a.minor, a.cur));
  return `${each.slice(0, -1).join(", ")} and ${each.at(-1)}`;
}

function daysAfter(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/* A payment dated ahead has not left the wallets yet, so it has not paid anything either. */
const upTo = (loan: Loan, asOf: string): Loan => ({
  ...loan,
  entries: loan.entries.filter((e) => e.date <= asOf),
});

/* Everything due up to and including `day`: `next` alone would miss a second payment. */
function dueBy(loan: Loan, day: string): number {
  const { overdue, next } = loanState(loan, day);
  return overdue + (next?.date === day ? next.interest + next.base - next.paid : 0);
}

function dueWords(due: Amount[], overdue: Amount[]): string {
  const late = grouped(overdue);
  if (!late.length) return `due in the next ${DAYS_AHEAD} days`;
  const all = grouped(due);
  const onlyLate = all.every((a) => late.some((b) => b.cur === a.cur && b.minor === a.minor));
  return onlyLate ? "overdue" : `overdue or due in the next ${DAYS_AHEAD} days`;
}

function heldInWallets(s: AppState, asOf: string): Amount[] {
  const all = balances(s, asOf);
  return live(s.accounts)
    .filter((a) => a.type === "wallet")
    .map((a) => ({ cur: a.currency, minor: all.get(a.id) ?? 0 }));
}

/* Every currency due is held in that same currency, and no wallet is overspent. */
const coveredAsHeld = (due: Amount[], wallets: Amount[]): boolean =>
  wallets.every((w) => w.minor >= 0) &&
  grouped(due).every((d) => grouped(wallets).some((w) => w.cur === d.cur && w.minor >= d.minor));

const moneyOf = (s: AppState, rates: Rates | null): Money => ({ main: s.settings.currency, rates });

const openDebts = (s: AppState, asOf: string): Loan[] =>
  openDeals(s)
    .filter((l) => l.kind === "borrowed")
    .map((l) => upTo(l, asOf));

/** Overdue plus the next 30 days on debts, against wallets; null when nothing is due. */
export function debtWarning(s: AppState, rates: Rates | null, asOf: string): Warning | null {
  const money = moneyOf(s, rates);
  const debts = openDebts(s, asOf);
  const until = daysAfter(asOf, DAYS_AHEAD);
  const due = debts.map((l) => ({ cur: l.currency, minor: dueBy(l, until) }));
  if (!grouped(due).length) return null;
  const overdue = debts.map((l) => ({ cur: l.currency, minor: loanState(l, asOf).overdue }));
  const wallets = heldInWallets(s, asOf);
  const cur = sharedCur([...due, ...wallets], money);
  const held = grouped(wallets);
  const has = held.length ? amountText(wallets, money, cur ?? undefined) : "nothing";
  const what = `${amountText(due, money, cur ?? undefined)} ${dueWords(due, overdue)}`;
  const text = `${what}, ${has} in your wallets.`;
  if (cur) return { text, warn: sumIn(due, cur, money) > sumIn(wallets, cur, money) };
  if (coveredAsHeld(due, wallets)) return { text, warn: false };
  /* With no money in any currency there is nothing to compare: it cannot be enough. */
  if (held.every((a) => a.minor < 0)) return { text, warn: true };
  return { text: `${text} There is no exchange rate to compare them yet.`, warn: false };
}

/** "No due date: Alex, Car repair." or "". */
export function undatedDebts(s: AppState, asOf: string): string {
  const names = openDebts(s, asOf)
    .filter((l) => {
      const st = loanState(l, asOf);
      return owedNow(st) > 0 && !st.overdue && !st.next;
    })
    .map((l) => l.name || l.person);
  return names.length ? `No due date: ${names.join(", ")}.` : "";
}

type Owed = Amount & { loan: Loan; st: LoanState };

/* What is owed to you, by person: names match trimmed and ignoring case. */
function byPerson(s: AppState, asOf: string): Owed[][] {
  const people = new Map<string, Owed[]>();
  for (const loan of openDeals(s)) {
    if (loan.kind === "borrowed") continue;
    const st = loanState(loan, asOf);
    const minor = owedNow(st);
    if (!(minor > 0)) continue;
    const key = loan.person.trim().toLowerCase();
    people.set(key, [...(people.get(key) ?? []), { cur: loan.currency, minor, loan, st }]);
  }
  return [...people.values()];
}

/* As written on their largest deal, or on the first when the deals cannot be compared. */
function nameOf(deals: Owed[], money: Money): string {
  const cur = sharedCur(deals, money);
  const size = (d: Owed) => (cur ? sumIn([d], cur, money) : 0);
  const largest = deals.reduce((best, d) => (size(d) > size(best) ? d : best));
  return largest.loan.person.trim();
}

/** One for each person to watch, the largest first. */
export function personWarnings(s: AppState, rates: Rates | null, asOf: string): Warning[] {
  const money = moneyOf(s, rates);
  const people = byPerson(s, asOf);
  const cur = sharedCur(people.flat(), money);
  const total = cur ? sumIn(people.flat(), cur, money) : 0;
  return people
    .map((deals) => ({ deals, sum: cur ? sumIn(deals, cur, money) : 0 }))
    .sort((a, b) => b.sum - a.sum)
    .flatMap(({ deals, sum }) => {
      const overdue = deals.filter((d) => d.st.overdue > 0).length;
      const leans = people.length > 1 && cur !== null && sum * 2 >= total;
      if (!overdue && !leans) return [];
      const count = plural(deals.length, "deal") + (overdue ? `, ${overdue} overdue` : "");
      const share = leans ? ` ${Math.floor((sum * 100) / total)}% of what you’re owed.` : "";
      const owes = `${nameOf(deals, money)} owes you ${amountText(deals, money)} over ${count}.`;
      return [{ text: owes + share, warn: true }];
    });
}
