/**
 * The transaction editor's draft: spending, income, or a move between accounts. The amount is
 * in the currency of the account the money leaves, or for income the one it enters. A move
 * between two currencies also holds what arrives, and a cost of an asset or a group in another
 * currency the amount in that one's. A completed split's transaction has fixed amounts: only its name,
 * date, account and notes change.
 */

import { accountById, defaultAccountId } from "@/lib/accounts";
import { costTarget } from "@/lib/collections";
import { type Errors, errorsOf, firstError } from "@/lib/errors";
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
  /** The asset spending is upkeep of, or the group that shares it, "" for none. Kept, but not saved, under another type. */
  asset: string;
  notes: string;
  money: MoneyDraft;
  /** The second amount, in `arrivingCur`; `arrivesSet` once typed here. */
  arrives: string;
  arrivesSet: boolean;
  /** Set once the amount, its currency or its rate was typed here. */
  amountEdited: boolean;
  /** What the record being edited holds, to return to it. */
  saved?: Saved;
  /** The types looked away from, oldest first, each as it was: going back takes it up again. */
  left?: Left[];
};

type Left = Pick<MoveDraft, "kind" | "from" | "to" | "money" | "arrives" | "arrivesSet">;

export type Saved = {
  from: string;
  to: string;
  /** The currency of its amount, and the amount block as it was opened. */
  cur: Cur;
  money: MoneyDraft;
  /** A move between currencies, or upkeep in another one, keeps the rate it was saved at. */
  rate?: { from: Cur; to: Cur; amount: number; toAmount: number };
  /** A completed split's transaction: its amounts cannot change. */
  fixed?: true;
};

const curOf = (s: AppState, id: string): Cur | undefined => accountById(s, id)?.currency;

/** The currency the draft's amount is kept in. */
export const amountCur = (s: AppState, d: Pick<MoveDraft, "kind" | "from" | "to">): Cur =>
  curOf(s, d.kind === "income" ? d.to : d.from) ?? s.settings.currency;

/**
 * The currency of the second amount: the one a move arrives in, or the asset's for upkeep.
 * undefined when it is the one the money leaves in.
 */
export function arrivingCur(s: AppState, d: MoveDraft): Cur | undefined {
  if (d.kind === "income") return undefined;
  const from = curOf(s, d.from);
  const to = curOf(s, d.kind === "move" ? d.to : d.asset);
  return from && to && from !== to ? to : undefined;
}

/* The typed arriving amount in `cur`; 0 when it is missing, malformed or rounds to nothing. */
function arriving(text: string, cur: Cur): number {
  if (calcInvalid(text)) return 0;
  return Math.max(0, roundCur(readCalc(text).n || 0, cur));
}

/* The record's own rate, while both sides keep the currencies it was saved in. */
function savedRate(s: AppState, d: MoveDraft) {
  const rate = d.saved?.rate;
  const same = rate && rate.from === amountCur(s, d) && rate.to === arrivingCur(s, d);
  return same ? rate : undefined;
}

/* The second amount; 0 while there is none or it is not known. An amount typed in the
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
  const to = d.kind === "move" ? arrivingCur(s, d) : undefined;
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

/* The draft under another type. One it had before comes back as it was, until the amount or an
   account is edited; the types looked at after that one are forgotten. */
function switched(d: MoveDraft, next: MoveDraft): MoveDraft | undefined {
  const left = d.left ?? [];
  const at = left.findIndex((x) => x.kind === next.kind);
  return at < 0 ? undefined : { ...next, ...left[at], left: at ? left.slice(0, at) : undefined };
}

function leftOf(d: MoveDraft, patch: Partial<MoveDraft>): MoveDraft["left"] {
  if ("money" in patch || "from" in patch || "to" in patch) return undefined;
  if (!patch.kind || patch.kind === d.kind) return d.left;
  const { kind, from, to, money, arrives, arrivesSet } = d;
  return [...(d.left ?? []), { kind, from, to, money, arrives, arrivesSet }];
}

/** What the draft holds: having typed an amount, or what is kept to go back to, is no change. */
export const contentOf = (d: MoveDraft) =>
  JSON.stringify({ ...d, amountEdited: false, left: undefined });

/** The draft after an edit, with the rate and the second amount kept in step. */
export function patchDraft(
  s: AppState,
  d: MoveDraft,
  patch: Partial<MoveDraft>,
  rates: Rates | null,
): MoveDraft {
  let next: MoveDraft = { ...d, ...patch, left: leftOf(d, patch) };
  const back = next.left && next.kind !== d.kind && switched(d, next);
  if (back) return back;
  if (patch.money) next.amountEdited = true;
  if (next.kind !== d.kind) next = sided(next);
  next.money = receivedMoney(s, d, next.kind) ?? keptMoney(s, d, next, rates);
  if (next.kind !== d.kind || arrivingCur(s, next) !== arrivingCur(s, d)) next.arrivesSet = false;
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
    asset: preset?.asset ?? "",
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
  if (m.split) saved.fixed = true;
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
    asset: m.asset ?? "",
    notes: m.notes,
    money: moneyDraft(m, amountCur(s, sides), rates),
    arrives: m.toAmount === undefined ? "" : String(m.toAmount),
    arrivesSet: false,
    amountEdited: false,
  };
  return followArrives(s, { ...d, saved: savedOf(s, m, d) }, rates);
}

export type MoveField = "name" | "from" | "to" | "money" | "date" | "asset" | "arrives";

/* An account that is not here counts as not chosen: without its currency the second amount would
   be dropped and the first read in another currency. */
function accountErrors(s: AppState, d: MoveDraft): Errors<MoveField> {
  const from = accountById(s, d.from);
  const to = accountById(s, d.to);
  if (d.kind === "spend") return errorsOf({ from: from ? "" : "Choose an account." });
  if (d.kind === "income") return errorsOf({ to: to ? "" : "Choose an account." });
  if (!from || !to) {
    const both = "Choose both accounts.";
    return errorsOf({ from: from ? "" : both, to: to ? "" : both });
  }
  return errorsOf({ to: d.from === d.to ? "Choose two different accounts." : "" });
}

/* What is wrong with the amount; fixed amounts need an account in their own currency. */
function amountErrors(s: AppState, d: MoveDraft): Errors<MoveField> {
  if (!d.saved?.fixed) return errorsOf({ money: moneyResult(d.money, amountCur(s, d)).problem });
  const right = amountCur(s, d) === d.saved.cur;
  return errorsOf({ from: right ? "" : `Choose an account in ${d.saved.cur}.` });
}

/* What is wrong with the second amount. Without its asset the currency is not known. */
function arrivingErrors(s: AppState, d: MoveDraft): Errors<MoveField> {
  if (d.kind === "spend" && d.asset && !costTarget(s, d.asset)) {
    return { asset: "Choose the asset again." };
  }
  const to = arrivingCur(s, d);
  if (!to || arrivingAmount(s, d)) return {};
  return {
    arrives: d.kind === "spend" ? `Type the amount in ${to}.` : `Type how much arrives in ${to}.`,
  };
}

/** What stops Save, by field. The second amount is judged only once the first one is right. */
export function moveDraftErrors(s: AppState, d: MoveDraft): Errors<MoveField> {
  const accounts = accountErrors(s, d);
  const amounts = firstError(accounts) ? {} : amountErrors(s, d);
  const arrives = firstError(accounts) || firstError(amounts) ? {} : arrivingErrors(s, d);
  return {
    ...errorsOf({
      name: d.kind !== "move" && !d.name.trim() ? "Say what it was first (the title)." : "",
    }),
    ...accounts,
    ...amounts,
    ...errorsOf({ date: d.date ? "" : "Pick a date." }),
    ...arrives,
  };
}

export const moveDraftProblem = (s: AppState, d: MoveDraft): string =>
  firstError(moveDraftErrors(s, d));

const isMissing = (s: AppState, id: string | undefined): boolean =>
  id !== undefined && !accountById(s, id);

/** A record naming an account or asset that is not here: its currency is not known. */
export const hasUnarrived = (s: AppState, m: Move): boolean =>
  [m.from, m.to, m.asset].some((id) => isMissing(s, id));

/**
 * Whether the transaction editor can take this record. Upkeep whose asset alone is missing opens,
 * to choose it again: an asset deleted on another device never arrives.
 */
export const isEditable = (s: AppState, m: Move): boolean =>
  (m.kind === "spend" || m.kind === "income" || m.kind === "move") &&
  !isMissing(s, m.from) &&
  !isMissing(s, m.to);

/* The record being saved again, without what the draft decides; the rest is kept. */
function keptFields(old: Move | undefined): Partial<Move> {
  if (!old) return {};
  const {
    from: _from,
    to: _to,
    toAmount: _toAmount,
    category: _category,
    asset: _asset,
    ...rest
  } = old;
  return rest.expr ? { ...rest, expr: { ...rest.expr } } : rest;
}

/** "" or why a fixed draft cannot be saved: without its record there is nothing to keep. */
export function goneProblem(s: AppState, d: MoveDraft, id: string | null): string {
  const gone = d.saved?.fixed && !s.moves.some((m) => m.id === id);
  return gone ? "This transaction was deleted." : "";
}

/** The move a draft saves. Call only when `moveDraftProblem` finds nothing. */
export function draftMove(s: AppState, d: MoveDraft, id: string): Move {
  const gone = goneProblem(s, d, id);
  if (gone) throw new Error(gone);
  const old = s.moves.find((m) => m.id === id);
  if (old && d.saved?.fixed) {
    const { date, from, notes } = d;
    return { ...old, name: d.name.trim(), date, from, notes, updated: today() };
  }
  const money = moneyResult(d.money, amountCur(s, d));
  const move: Move = {
    ...keptFields(old),
    id,
    kind: d.kind,
    date: d.date,
    ...(d.kind === "income" ? {} : { from: d.from }),
    ...(d.kind === "spend" ? {} : { to: d.to }),
    amount: money.amount,
    ...(arrivingCur(s, d) ? { toAmount: arrivingAmount(s, d) } : {}),
    ...(d.kind !== "move" && d.category ? { category: d.category } : {}),
    ...(d.kind === "spend" && d.asset ? { asset: d.asset } : {}),
    name: d.name.trim(),
    notes: d.notes,
    updated: today(),
  };
  keepOrig(move, money.orig);
  keepExpr(move, money.expr);
  return move;
}
