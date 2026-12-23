/**
 * Splits: shared bills, the Halvsies way. Each expense has one payer and a split: evenly among
 * the people in it, by shares, or by exact amounts. Balances are in minor units: + means the
 * group owes that person, − means they owe. Settle-up suggests the fewest payments that bring
 * everyone to zero (largest debtor pays largest creditor). Splits keep their own records and
 * never touch accounts or moves.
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

type Shareable = Pick<Expense, "mode" | "parts" | "amount">;

/**
 * Each person's share of an expense, in minor units of the group's currency. Rounding leftovers
 * go one unit at a time to the largest fractions, so the shares always add up to the bill.
 */
export function shareCents(g: Group, e: Shareable): Record<string, number> {
  const parts = e.parts ?? {};
  const ids = g.people.map((p) => p.id).filter((id) => +(parts[id] ?? 0) > 0);
  const out: Record<string, number> = {};
  if (e.mode === "exact") {
    for (const id of ids) out[id] = minor(parts[id] ?? 0, g.currency);
    return out;
  }
  const w = ids.map((id) => (e.mode === "shares" ? +(parts[id] ?? 0) : 1));
  const total = minor(e.amount, g.currency);
  const W = sum(w);
  if (!W) return out;
  const raw = ids.map((_, i) => (total * (w[i] ?? 0)) / W);
  ids.forEach((id, i) => (out[id] = Math.floor(raw[i] ?? 0)));
  let left = total - sum(Object.values(out));
  const order = ids
    .map((id, i) => [id, (raw[i] ?? 0) - Math.floor(raw[i] ?? 0)] as const)
    .sort((a, b) => b[1] - a[1]);
  for (let i = 0; left > 0 && order.length; i = (i + 1) % order.length, left--) {
    const id = order[i]?.[0];
    if (id !== undefined) out[id] = (out[id] ?? 0) + 1;
  }
  return out;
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
  if (g.archived) parts.push(`archived ${g.archived}`);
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
  const g = state.groups.find((x) => x.id === groupId);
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
  const g = state.groups.find((x) => x.id === groupId);
  if (!g) return;
  g.payments = g.payments.filter((x) => x.id !== paymentId);
  g.updated = today();
}

export function removeExpense(state: AppState, groupId: string, expenseId: string): void {
  const g = state.groups.find((x) => x.id === groupId);
  if (!g) return;
  g.expenses = g.expenses.filter((x) => x.id !== expenseId);
  g.updated = today();
}

export function removeGroup(state: AppState, groupId: string): void {
  state.groups = state.groups.filter((x) => x.id !== groupId);
}
