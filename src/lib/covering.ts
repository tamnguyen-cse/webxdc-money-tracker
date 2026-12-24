/**
 * A split and the wallet or fund that covers it, together: what your share will leave there, what
 * stops Complete, and completing. The estimate is worked out on read and never stored. Completing
 * is the only thing about a split that writes a move, and there is never more than one: completing
 * again replaces it, as a split synced from another device can be in progress after it was
 * completed here.
 *
 * The write functions change the AppState they are given: call them on a copy.
 */

import { accountById, isEveryday, sideMinor } from "@/lib/accounts";
import { type Account, type AppState, type Group, type Move, today } from "@/lib/model";
import { type Rates, convertMinor, minor, niceRate, readCalc, unitOf } from "@/lib/money";
import { crossAmount } from "@/lib/money-draft";
import { allSettled, allocate, coveredSplits, myParts, myShare, openSplit } from "@/lib/splits";

/** `after` in the account's minor units, null when no share could be converted. */
export type Estimate = { after: number | null; missing: number };

/* What a split's own transaction, left from an earlier completion, already takes from `a`'s
   balance today. */
function counted(s: AppState, g: Group, a: Account): number {
  const now = today();
  return s.moves
    .filter((m) => m.split === g.id && m.from === a.id && m.date <= now)
    .reduce((sum, m) => sum + sideMinor(s, m, "from"), 0);
}

/**
 * null when no split in progress changes what the account will hold. `balance` in minor units, as
 * of today: what a split's own transaction already took from it is added back, so the share is
 * not counted twice.
 */
export function splitEstimate(
  s: AppState,
  a: Account,
  balance: number,
  rates: Rates | null,
): Estimate | null {
  const splits = coveredSplits(s, a.id)
    .map((g) => ({ share: myShare(g), cur: g.currency, back: counted(s, g, a) }))
    .filter((x) => x.share > 0 || x.back > 0);
  if (!splits.length) return null;
  // no share needs no rate
  const known = splits
    .map((x) => (x.share ? convertMinor(rates, x.share, x.cur, a.currency) : 0) - x.back)
    .filter((c) => !Number.isNaN(c));
  const after = known.length ? balance - known.reduce((sum, c) => sum + c, 0) : null;
  return { after, missing: splits.length - known.length };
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

const spendingId = (g: Group): string => `split-${g.id}`;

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
    id: spendingId(g),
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

/*
 * Leaves the split with the one transaction `move`, or with none. One already there keeps its
 * place, name and notes, which can be edited; every figure comes from `move`.
 */
function putSpending(s: AppState, id: string, move: Move | null): void {
  const at = s.moves.findIndex((m) => m.id === id);
  const old = s.moves[at];
  if (!move) s.moves = s.moves.filter((m) => m.id !== id);
  else if (old) s.moves[at] = { ...move, name: old.name, notes: old.notes };
  else s.moves.push(move);
}

/**
 * Marks the split completed on `d.date`. Its one transaction is added, or replaced if it was
 * completed before, or removed when your share is now zero.
 */
export function completeSplit(s: AppState, groupId: string, d: CompleteDraft): void {
  const g = openSplit(s, groupId);
  if (!g || completeProblem(s, g) || completeDraftProblem(s, g, d)) return;
  putSpending(s, spendingId(g), spending(s, g, d));
  g.completed = d.date;
  g.updated = today();
}
