/**
 * A split and the wallet or fund that covers it, together: what your share will leave there, what
 * stops Complete, and completing. The estimate is worked out on read and never stored. Completing
 * is the only thing about a split that writes a move, and it writes one.
 *
 * The write functions change the AppState they are given: call them on a copy.
 */

import { accountById, isEveryday } from "@/lib/accounts";
import { type Account, type AppState, type Group, type Move, today } from "@/lib/model";
import { type Rates, convertMinor, minor, niceRate, readCalc, unitOf } from "@/lib/money";
import { crossAmount } from "@/lib/money-draft";
import { allSettled, allocate, coveredSplits, myParts, myShare, openSplit } from "@/lib/splits";

/** `after` in the account's minor units, null when no share could be converted. */
export type Estimate = { after: number | null; missing: number };

/** null when no split in progress takes a share from the account. `balance` in minor units. */
export function splitEstimate(
  s: AppState,
  a: Account,
  balance: number,
  rates: Rates | null,
): Estimate | null {
  const shares = coveredSplits(s, a.id)
    .map((g) => ({ c: myShare(g), cur: g.currency }))
    .filter((x) => x.c > 0);
  if (!shares.length) return null;
  const known = shares
    .map((x) => convertMinor(rates, x.c, x.cur, a.currency))
    .filter((c) => !Number.isNaN(c));
  const after = known.length ? balance - known.reduce((sum, c) => sum + c, 0) : null;
  return { after, missing: shares.length - known.length };
}

/** The wallet or fund that covers a split, if it is here. */
export function coverOf(s: AppState, g: Group): Account | undefined {
  const a = accountById(s, g.account);
  return a && isEveryday(a) ? a : undefined;
}

/** "" or why the split cannot be completed yet. */
export function completeProblem(s: AppState, g: Group): string {
  if (!allSettled(g)) return "Settle everyone up first.";
  if (!myShare(g)) return "";
  const a = coverOf(s, g);
  if (!a) return "Choose the account that covers it first.";
  return a.archived ? `“${a.name}” is archived. Choose another account.` : "";
}

/** `amount` is typed text, used only when the account's currency differs from the split's. */
export type CompleteDraft = { date: string; amount: string };

export function newCompleteDraft(s: AppState, g: Group, rates: Rates | null): CompleteDraft {
  const a = coverOf(s, g);
  const draft = { date: today(), amount: "" };
  if (!a || a.currency === g.currency) return draft;
  const n = crossAmount(myShare(g) / unitOf(g.currency), g.currency, a.currency, rates);
  return n > 0 ? { ...draft, amount: String(n) } : draft;
}

/** Your share in the account's minor units: as it is in the same currency, else as typed. */
export function coveredTotal(g: Group, a: Account, d: CompleteDraft): number {
  return a.currency === g.currency ? myShare(g) : minor(readCalc(d.amount).n, a.currency);
}

export function completeDraftProblem(s: AppState, g: Group, d: CompleteDraft): string {
  if (!d.date) return "Pick a date.";
  const a = coverOf(s, g);
  if (!a || !myShare(g) || coveredTotal(g, a, d) > 0) return "";
  return `Type the amount in ${a.currency}.`;
}

/* The one transaction of a completed split, or null when you had no share. */
function spending(s: AppState, g: Group, d: CompleteDraft): Move | null {
  const share = myShare(g);
  const a = coverOf(s, g);
  if (!share || !a) return null;
  const total = coveredTotal(g, a, d);
  const mine = myParts(g);
  const amounts = allocate(
    total,
    mine.map((p) => p.c),
  );
  const amount = total / unitOf(a.currency);
  const move: Move = {
    id: `split-${g.id}`,
    kind: "spend",
    date: d.date,
    from: a.id,
    amount,
    split: g.id,
    parts: mine
      .map((p, i) => ({ category: p.category, amount: (amounts[i] ?? 0) / unitOf(a.currency) }))
      .filter((p) => p.amount),
    name: g.name,
    notes: "",
    updated: today(),
  };
  if (a.currency !== g.currency) {
    const paid = share / unitOf(g.currency);
    move.orig = { cur: g.currency, amount: paid, rate: Number(niceRate(amount / paid)) };
  }
  return move;
}

/** Marks the split completed on `d.date` and adds its one transaction, if you had a share. */
export function completeSplit(s: AppState, groupId: string, d: CompleteDraft): void {
  const g = openSplit(s, groupId);
  if (!g || completeProblem(s, g) || completeDraftProblem(s, g, d)) return;
  const move = spending(s, g, d);
  if (move && !s.moves.some((m) => m.id === move.id)) s.moves.push(move);
  g.completed = d.date;
  g.updated = today();
}
