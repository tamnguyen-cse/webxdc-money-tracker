/**
 * Splits: shared bills, the Halvsies way. Each expense has one payer and a split: evenly among
 * the people in it, by shares, or by exact amounts. Balances are in minor units: + means the
 * group owes that person, − means they owe. Settle-up suggests the fewest payments that bring
 * everyone to zero (largest debtor pays largest creditor). The writes here never touch accounts
 * or moves. A completed split is read-only, so they find only splits in progress; it can still be
 * removed.
 *
 * The write functions change the AppState they are given: call them on a copy.
 */

import {
  type AppState,
  type Expense,
  type Group,
  ME,
  type Payment,
  plural,
  today,
  uid,
} from "@/lib/model";
import { minor, moneyMinor, unitOf } from "@/lib/money";

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

export function personName(g: Group, id: string): string {
  return g.people.find((p) => p.id === id)?.name ?? "someone removed";
}

/**
 * `total` shared out by weight, in minor units. Rounding leftovers go one unit at a time to the
 * largest fractions, so the shares always add up to `total`. All zeros when no weight counts.
 */
export function allocate(total: number, weights: number[]): number[] {
  const W = sum(weights);
  if (!W) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / W);
  const out = raw.map(Math.floor);
  let left = total - sum(out);
  const order = raw.map((r, i) => [i, r - Math.floor(r)] as const).sort((a, b) => b[1] - a[1]);
  for (let i = 0; left > 0 && order.length; i = (i + 1) % order.length, left--) {
    const at = order[i]?.[0] ?? 0;
    out[at] = (out[at] ?? 0) + 1;
  }
  return out;
}

type Shareable = Pick<Expense, "mode" | "parts" | "amount">;

/**
 * Each person's share of an expense, in minor units of the group's currency; the shares always
 * add up to the bill.
 */
export function shareCents(g: Group, e: Shareable): Record<string, number> {
  const parts = e.parts ?? {};
  const ids = g.people.map((p) => p.id).filter((id) => +(parts[id] ?? 0) > 0);
  if (e.mode === "exact") {
    return Object.fromEntries(ids.map((id) => [id, minor(parts[id] ?? 0, g.currency)]));
  }
  const weights = ids.map((id) => (e.mode === "shares" ? +(parts[id] ?? 0) : 1));
  if (!sum(weights)) return {};
  const shares = allocate(minor(e.amount, g.currency), weights);
  return Object.fromEntries(ids.map((id, i) => [id, shares[i] ?? 0]));
}

export function balances(g: Group): Record<string, number> {
  const net: Record<string, number> = {};
  for (const p of g.people) net[p.id] = 0;
  for (const e of g.expenses) {
    net[e.payer] = (net[e.payer] ?? 0) + minor(e.amount, g.currency);
    const sh = shareCents(g, e);
    for (const id of Object.keys(sh)) net[id] = (net[id] ?? 0) - (sh[id] ?? 0);
  }
  for (const p of g.payments) {
    net[p.from] = (net[p.from] ?? 0) + minor(p.amount, g.currency);
    net[p.to] = (net[p.to] ?? 0) - minor(p.amount, g.currency);
  }
  return net;
}

export type Settle = { from: string; to: string; c: number };

/** The payments that settle everyone. */
export function settleUp(net: Record<string, number>): Settle[] {
  const side = (sign: number) =>
    Object.entries(net)
      .filter(([, c]) => sign * c > 0)
      .map(([id, c]) => ({ id, c: Math.abs(c) }))
      .sort((a, b) => b.c - a.c);
  const owed = side(1);
  const owing = side(-1);
  const out: Settle[] = [];
  while (owed[0] && owing[0]) {
    const c = Math.min(owed[0].c, owing[0].c);
    out.push({ from: owing[0].id, to: owed[0].id, c });
    owed[0].c -= c;
    owing[0].c -= c;
    if (!owed[0].c) owed.shift();
    if (owing[0] && !owing[0].c) owing.shift();
  }
  return out;
}

export type MyPart = { category: string; c: number };

/** Your share by category, minor units of the split's currency, largest first, no zeros. */
export function myParts(g: Group): MyPart[] {
  const by = new Map<string, number>();
  for (const e of g.expenses) {
    const category = e.category ?? "";
    by.set(category, (by.get(category) ?? 0) + (shareCents(g, e)[ME] ?? 0));
  }
  return [...by]
    .filter(([, c]) => c > 0)
    .map(([category, c]) => ({ category, c }))
    .sort((a, b) => b.c - a.c);
}

export const myShare = (g: Group): number => sum(myParts(g).map((p) => p.c));

/** Every balance is zero; stricter than an empty `settleUp`. */
export const allSettled = (g: Group): boolean => Object.values(balances(g)).every((c) => !c);

/** The splits in progress: those not completed. */
export const openSplits = (s: AppState): Group[] => s.groups.filter((g) => !g.completed);

export const openSplit = (s: AppState, id: string): Group | undefined =>
  openSplits(s).find((g) => g.id === id);

/** The splits in progress an account covers. */
export const coveredSplits = (s: AppState, accountId: string): Group[] =>
  openSplits(s).filter((g) => g.account === accountId);

export const peopleCount = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
export const groupSpend = (g: Group) => sum(g.expenses.map((e) => minor(e.amount, g.currency)));
export const myBalance = (g: Group) => balances(g)[ME] ?? 0;

/** "you are owed €40.00" / "you owe €12.50" / "you are settled up" */
export function myLine(g: Group): string {
  const c = myBalance(g);
  if (c > 0) return `you are owed ${moneyMinor(c, g.currency)}`;
  if (c < 0) return `you owe ${moneyMinor(-c, g.currency)}`;
  return "you are settled up";
}

export function groupMeta(g: Group): string {
  const parts = [
    plural(g.expenses.length, "expense"),
    `${moneyMinor(groupSpend(g), g.currency)} spent`,
    myLine(g),
  ];
  if (g.completed) parts.push(`completed ${g.completed}`);
  return parts.join(" · ");
}

/** Whether a person has expenses or payments, so can be renamed but not removed. */
export function personUsed(g: Group | undefined, id: string): boolean {
  if (!g) return false;
  return (
    g.expenses.some((e) => e.payer === id || +(e.parts[id] ?? 0) > 0) ||
    g.payments.some((p) => p.from === id || p.to === id)
  );
}

/** The settle-up payment `s` recorded today. */
export function recordSettle(state: AppState, groupId: string, s: Settle) {
  const g = openSplit(state, groupId);
  if (!g) return;
  const p: Payment = {
    id: uid(),
    date: today(),
    from: s.from,
    to: s.to,
    amount: s.c / unitOf(g.currency),
  };
  g.payments.push(p);
  g.updated = today();
}

export function removePayment(state: AppState, groupId: string, paymentId: string): void {
  const g = openSplit(state, groupId);
  if (!g) return;
  g.payments = g.payments.filter((x) => x.id !== paymentId);
  g.updated = today();
}

export function removeExpense(state: AppState, groupId: string, expenseId: string): void {
  const g = openSplit(state, groupId);
  if (!g) return;
  g.expenses = g.expenses.filter((x) => x.id !== expenseId);
  g.updated = today();
}

/** Sets the wallet or fund that covers a split; "" clears it. */
export function chooseCover(s: AppState, groupId: string, accountId: string): void {
  const g = openSplit(s, groupId);
  if (!g) return;
  if (accountId) g.account = accountId;
  else delete g.account;
  g.updated = today();
}

export function removeGroup(state: AppState, groupId: string): void {
  state.groups = state.groups.filter((x) => x.id !== groupId);
}
