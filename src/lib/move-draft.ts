/**
 * The transaction editor's draft: spending, income, or a move between accounts. The amount is
 * in the currency of the account the money leaves, or for income the one it enters; a move
 * between two currencies also holds what arrives.
 */

import { accountById, defaultAccountId } from "@/lib/accounts";
import { type AppState, type Move, keepExpr, keepOrig, today } from "@/lib/model";
import { type Cur, type Rates, calcInvalid, readCalc, roundCur } from "@/lib/money";
import {
  type MoneyDraft,
  autoRate,
  crossAmount,
  draftAmount,
  moneyDraft,
  moneyResult,
} from "@/lib/money-draft";
import type { MovePreset } from "@/lib/nav";

export type MoveDraft = {
  kind: "spend" | "income" | "move";
  name: string;
  date: string;
  from: string;
  to: string;
  category: string;
  notes: string;
  money: MoneyDraft;
  /** What arrives, when a move changes currency; `arrivesSet` once typed. */
  arrives: string;
  arrivesSet: boolean;
};

const curOf = (s: AppState, id: string): Cur | undefined => accountById(s, id)?.currency;

/** The currency the draft's amount is kept in. */
export const amountCur = (s: AppState, d: Pick<MoveDraft, "kind" | "from" | "to">): Cur =>
  curOf(s, d.kind === "income" ? d.to : d.from) ?? s.settings.currency;

/** The currency a move arrives in when it differs from the one it leaves, else undefined. */
export function arrivingCur(s: AppState, d: MoveDraft): Cur | undefined {
  if (d.kind !== "move") return undefined;
  const from = curOf(s, d.from);
  const to = curOf(s, d.to);
  return from && to && from !== to ? to : undefined;
}

/* The typed arriving amount in `cur`; 0 when it is missing, malformed or rounds to nothing. */
function arriving(text: string, cur: Cur): number {
  if (calcInvalid(text)) return 0;
  return Math.max(0, roundCur(readCalc(text).n || 0, cur));
}

function followArrives(s: AppState, d: MoveDraft, rates: Rates | null): MoveDraft {
  if (d.arrivesSet) return d;
  const to = arrivingCur(s, d);
  if (!to) return { ...d, arrives: "" };
  const from = amountCur(s, d);
  const value = crossAmount(draftAmount(d.money, from), from, to, rates);
  return { ...d, arrives: value > 0 ? String(value) : "" };
}

/* The account goes to the side the new type uses. */
function sided(d: MoveDraft): MoveDraft {
  if (d.kind === "spend") return { ...d, from: d.from || d.to, to: "" };
  if (d.kind === "income") return { ...d, from: "", to: d.to || d.from };
  return d;
}

/** The draft after an edit, with the rate and the arriving amount kept in step. */
export function patchDraft(
  s: AppState,
  d: MoveDraft,
  patch: Partial<MoveDraft>,
  rates: Rates | null,
): MoveDraft {
  let next = { ...d, ...patch };
  if (next.kind !== d.kind) next = sided(next);
  const cur = amountCur(s, next);
  if (cur !== amountCur(s, d)) {
    next.money = autoRate({ ...next.money, rateSet: false }, cur, rates);
  }
  if (curOf(s, next.to) !== curOf(s, d.to)) next.arrivesSet = false;
  return followArrives(s, next, rates);
}

/* A new transaction starts on the default account, never on both sides of a move. */
function startSides(s: AppState, preset: MovePreset | undefined) {
  const def = defaultAccountId(s);
  const kind = preset?.kind ?? "spend";
  if (kind === "income") return { kind, from: "", to: preset?.to ?? def };
  if (kind === "spend") return { kind, from: preset?.from ?? def, to: "" };
  const to = preset?.to ?? "";
  return { kind, from: preset?.from ?? (def === to ? "" : def), to };
}

export function newMoveDraft(
  s: AppState,
  preset: MovePreset | undefined,
  rates: Rates | null,
): MoveDraft {
  const sides = startSides(s, preset);
  return {
    ...sides,
    name: "",
    date: today(),
    category: "",
    notes: "",
    money: moneyDraft(null, amountCur(s, sides), rates),
    arrives: "",
    arrivesSet: false,
  };
}

export function moveDraftOf(s: AppState, m: Move, rates: Rates | null): MoveDraft {
  const sides = {
    kind: m.kind as MoveDraft["kind"],
    from: m.from ?? "",
    to: m.to ?? "",
  };
  const d: MoveDraft = {
    ...sides,
    name: m.name,
    date: m.date,
    category: m.category ?? "",
    notes: m.notes,
    money: moneyDraft(m, amountCur(s, sides), rates),
    arrives: m.toAmount === undefined ? "" : String(m.toAmount),
    arrivesSet: m.toAmount !== undefined,
  };
  return followArrives(s, d, rates);
}

function accountProblem(d: MoveDraft): string {
  if (d.kind !== "move") return (d.kind === "spend" ? d.from : d.to) ? "" : "Choose an account.";
  if (!d.from || !d.to) return "Choose both accounts.";
  return d.from === d.to ? "Choose two different accounts." : "";
}

export function moveDraftProblem(s: AppState, d: MoveDraft): string {
  if (d.kind !== "move" && !d.name.trim()) return "Say what it was first (the title).";
  const problem = accountProblem(d) || moneyResult(d.money, amountCur(s, d)).problem;
  if (problem) return problem;
  if (!d.date) return "Pick a date.";
  const to = arrivingCur(s, d);
  return to && !arriving(d.arrives, to) ? `Type how much arrives in ${to}.` : "";
}

/* What arrives in another currency. With an account that has not arrived by sync there is no
   currency to compare, so an amount already on the record is kept. */
function toAmountOf(s: AppState, d: MoveDraft, amount: number): number | undefined {
  if (d.kind !== "move") return undefined;
  const to = arrivingCur(s, d);
  if (to) return arriving(d.arrives, to);
  if ((curOf(s, d.from) && curOf(s, d.to)) || !d.arrivesSet) return undefined;
  const kept = readCalc(d.arrives).n;
  return kept > 0 && kept !== amount ? kept : undefined;
}

/** The move a draft saves. Call only when `moveDraftProblem` finds nothing. */
export function draftMove(s: AppState, d: MoveDraft, id: string): Move {
  const money = moneyResult(d.money, amountCur(s, d));
  const toAmount = toAmountOf(s, d, money.amount);
  const move: Move = {
    id,
    kind: d.kind,
    date: d.date,
    ...(d.kind === "income" ? {} : { from: d.from }),
    ...(d.kind === "spend" ? {} : { to: d.to }),
    amount: money.amount,
    ...(toAmount === undefined ? {} : { toAmount }),
    ...(d.kind !== "move" && d.category ? { category: d.category } : {}),
    name: d.name.trim(),
    notes: d.notes,
    updated: today(),
  };
  keepOrig(move, money.orig);
  keepExpr(move, money.expr);
  return move;
}
