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
  typedAmount,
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
  /** What arrives, when a move changes currency; `arrivesSet` once typed here. */
  arrives: string;
  arrivesSet: boolean;
  /** Set once the amount, its currency or its rate was typed here. */
  amountEdited: boolean;
  /** What the record being edited holds, to return to it. */
  saved?: Saved;
};

export type Saved = {
  from: string;
  to: string;
  /** The currency of its amount, and the amount block as it was opened. */
  cur: Cur;
  money: MoneyDraft;
  /** A move between currencies keeps the rate it was saved at. */
  rate?: { from: Cur; to: Cur; amount: number; toAmount: number };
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

/* The record's own rate, while both accounts keep the currencies it was saved in. */
function savedRate(s: AppState, d: MoveDraft) {
  const rate = d.saved?.rate;
  const same = rate && rate.from === amountCur(s, d) && rate.to === arrivingCur(s, d);
  return same ? rate : undefined;
}

/* What arrives in a move between currencies; 0 while it is not known. An amount typed in the
   arriving currency is exactly what arrives. */
function arrivingAmount(s: AppState, d: MoveDraft): number {
  const to = arrivingCur(s, d);
  if (!to) return 0;
  if (d.money.inCur === to) return roundCur(typedAmount(d.money), to);
  return arriving(d.arrives, to);
}

function followArrives(s: AppState, d: MoveDraft, rates: Rates | null): MoveDraft {
  if (d.arrivesSet) return d;
  const to = arrivingCur(s, d);
  if (!to) return { ...d, arrives: "" };
  const from = amountCur(s, d);
  const amount = draftAmount(d.money, from);
  const rate = savedRate(s, d);
  const value = rate
    ? roundCur((amount * rate.toAmount) / rate.amount, to)
    : crossAmount(amount, from, to, rates);
  return { ...d, arrives: value > 0 ? String(value) : "" };
}

/* The amount block after the account side changed: in a new currency the rate follows again,
   an empty amount is typed in that currency, and back in the record's own, an untouched amount
   is the record's again. */
function keptMoney(s: AppState, d: MoveDraft, next: MoveDraft, rates: Rates | null): MoneyDraft {
  const cur = amountCur(s, next);
  if (cur === amountCur(s, d)) return next.money;
  if (next.saved?.cur === cur && !next.amountEdited) return next.saved.money;
  const inCur = next.money.text.trim() ? next.money.inCur : cur;
  return autoRate({ ...next.money, inCur, rateSet: false }, cur, rates);
}

/* A move turned into income starts from what arrived, when that was saved or typed. */
function receivedMoney(s: AppState, d: MoveDraft, kind: MoveDraft["kind"]) {
  const to = arrivingCur(s, d);
  if (kind !== "income" || !to || !(d.arrivesSet || savedRate(s, d))) return undefined;
  const value = arrivingAmount(s, d);
  return value ? { text: String(value), inCur: to, rate: "", rateSet: false } : undefined;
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
  if (patch.money) next.amountEdited = true;
  if (next.kind !== d.kind) next = sided(next);
  next.money = receivedMoney(s, d, next.kind) ?? keptMoney(s, d, next, rates);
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
    amountEdited: false,
  };
}

function savedOf(s: AppState, m: Move, d: MoveDraft): Saved {
  const saved: Saved = { from: d.from, to: d.to, cur: amountCur(s, d), money: d.money };
  const to = arrivingCur(s, d);
  if (to && m.toAmount !== undefined && m.amount > 0) {
    saved.rate = { from: saved.cur, to, amount: m.amount, toAmount: m.toAmount };
  }
  return saved;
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
    arrivesSet: false,
    amountEdited: false,
  };
  return followArrives(s, { ...d, saved: savedOf(s, m, d) }, rates);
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
  return to && !arrivingAmount(s, d) ? `Type how much arrives in ${to}.` : "";
}

/** A record naming an account that has not arrived by sync: its currency is not known. */
export const hasUnarrived = (s: AppState, m: Move): boolean =>
  [m.from, m.to].some((id) => id !== undefined && !accountById(s, id));

/** Whether the transaction editor can take this record. */
export const isEditable = (s: AppState, m: Move): boolean =>
  (m.kind === "spend" || m.kind === "income" || m.kind === "move") && !hasUnarrived(s, m);

/* The record being saved again, without what the draft decides; the rest is kept. */
function keptFields(old: Move | undefined): Partial<Move> {
  if (!old) return {};
  const { from: _from, to: _to, toAmount: _toAmount, category: _category, ...rest } = old;
  return rest.expr ? { ...rest, expr: { ...rest.expr } } : rest;
}

/** The move a draft saves. Call only when `moveDraftProblem` finds nothing. */
export function draftMove(s: AppState, d: MoveDraft, id: string): Move {
  const money = moneyResult(d.money, amountCur(s, d));
  const move: Move = {
    ...keptFields(s.moves.find((m) => m.id === id)),
    id,
    kind: d.kind,
    date: d.date,
    ...(d.kind === "income" ? {} : { from: d.from }),
    ...(d.kind === "spend" ? {} : { to: d.to }),
    amount: money.amount,
    ...(arrivingCur(s, d) ? { toAmount: arrivingAmount(s, d) } : {}),
    ...(d.kind !== "move" && d.category ? { category: d.category } : {}),
    name: d.name.trim(),
    notes: d.notes,
    updated: today(),
  };
  keepOrig(move, money.orig);
  keepExpr(move, money.expr);
  return move;
}
