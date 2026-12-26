/**
 * Assets: things you own. An asset is one account; its buy and its end (a sale or a loss) are
 * moves, its upkeep is ordinary spending that names it, and a pawn is a debt with `pawnOf`.
 * Status, gain, loss and result are worked out from those records, never stored, and any of them
 * can be missing while a sync is under way.
 *
 * The write functions change the AppState they are given: call them on a copy.
 */

import { accountById, removeAccount, sideMinor } from "@/lib/accounts";
import {
  type EntrySide,
  dealOf,
  dealState,
  isUnredeemed,
  lossOf,
  moveSides,
  removeDeal,
  unpaidBase,
} from "@/lib/deals";
import { loanState, owedNow } from "@/lib/loans";
import {
  type Account,
  type AppState,
  type Expr,
  type Loan,
  type Move,
  type Orig,
  today,
} from "@/lib/model";
import { minor } from "@/lib/money";

export type AssetStatus = "owning" | "pawned" | "sold" | "lost";

export const isAsset = (a: Account): boolean => a.type === "asset";

export const assetsOf = (s: AppState): Account[] => s.accounts.filter(isAsset);

export const assetById = (s: AppState, id?: string): Account | undefined =>
  assetsOf(s).find((a) => a.id === id);

export const buyOf = (s: AppState, id: string): Move | undefined =>
  s.moves.find((m) => m.kind === "buy" && m.to === id);

/** Its sale or its loss. A sale comes first if hand-edited data holds both. */
export const endOf = (s: AppState, id: string): Move | undefined =>
  s.moves.find((m) => m.kind === "sell" && m.from === id) ?? lossOf(s, id);

/** The asset a buy, sale or loss belongs to; undefined for any other move, upkeep included. */
export function assetIdOf(m: Move): string | undefined {
  if (m.kind === "buy") return m.to;
  return m.kind === "sell" || m.kind === "lose" ? m.from : undefined;
}

/** Its pawn debts, paid off, closed and archived ones included. */
export const pawnsOf = (s: AppState, id: string): Loan[] =>
  s.accounts.filter((a) => a.type === "debt" && a.pawnOf === id).map((a) => dealOf(s, a));

/** Its pawn debts neither paid off nor closed, archived ones included. */
export const openPawns = (s: AppState, id: string, asOf: string): Loan[] =>
  pawnsOf(s, id).filter((l) => l.closed === undefined && !loanState(l, asOf).paidOff);

export function assetStatus(s: AppState, id: string, asOf: string): AssetStatus {
  const end = endOf(s, id);
  if (end) return end.kind === "sell" ? "sold" : "lost";
  return openPawns(s, id, asOf).length ? "pawned" : "owning";
}

export const upkeepOf = (s: AppState, id: string, asOf: string): Move[] =>
  s.moves.filter((m) => m.kind === "spend" && m.asset === id && m.date <= asOf);

const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0);

/** What its sale or loss made, in its minor units: − is a loss. null: not ended, or no buy here. */
export function assetGain(s: AppState, id: string): number | null {
  const a = assetById(s, id);
  const buy = buyOf(s, id);
  const end = endOf(s, id);
  if (!a || !buy || !end) return null;
  const paid = sideMinor(s, buy, "to");
  if (end.kind === "sell") return sideMinor(s, end, "from") - paid;
  /* The pawned money was kept. Amounts in another currency cannot be set against the price. */
  const kept = pawnsOf(s, id).filter((l) => l.closed !== undefined && l.currency === a.currency);
  return sum(kept.map(unpaidBase)) - paid;
}

/** Minor units of the asset's currency; null where a record is missing or it does not apply. */
export type AssetState = {
  status: AssetStatus;
  buy: number | null;
  sell: number | null;
  upkeep: number;
  owed: number;
  result: number | null;
  ifSold: number | null;
  cashLeft: number | null;
};

export function assetState(s: AppState, a: Account, asOf: string): AssetState {
  const status = assetStatus(s, a.id, asOf);
  const bought = buyOf(s, a.id);
  const end = endOf(s, a.id);
  const buy = bought ? sideMinor(s, bought, "to") : null;
  const upkeep = sum(upkeepOf(s, a.id, asOf).map((m) => minor(m.toAmount ?? m.amount, a.currency)));
  const pawns = openPawns(s, a.id, asOf);
  const same = pawns.filter((l) => l.currency === a.currency);
  const owed = sum(same.map((l) => owedNow(dealState(l, asOf))));
  const gain = assetGain(s, a.id);
  const price = a.market && buy !== null && !end ? minor(a.market.price, a.currency) : null;
  const canPayOff = pawns.length > 0 && same.length === pawns.length;
  return {
    status,
    buy,
    sell: end?.kind === "sell" ? sideMinor(s, end, "from") : null,
    upkeep,
    owed,
    result: gain === null ? null : gain - upkeep,
    ifSold: price === null || buy === null ? null : price - buy - upkeep,
    cashLeft: price === null || !canPayOff ? null : price - owed,
  };
}

/** `amount` in the asset's currency, `side` the wallet or fund as in deals.ts. */
export type AssetEntry = {
  kind: "buy" | "sell" | "lose";
  date: string;
  amount: number;
  side: EntrySide;
  notes: string;
  orig?: Orig;
  expr?: Expr;
};

/**
 * Writes the asset's buy or its end, over the one it has. A new one's id comes from the asset, so
 * two devices that end it differently sync to one record, not two that are both booked.
 */
export function writeAssetEntry(s: AppState, assetId: string, e: AssetEntry): void {
  const a = assetById(s, assetId);
  if (!a) throw new Error(`Cannot write a "${e.kind}" entry: no asset account "${assetId}"`);
  const old = e.kind === "buy" ? buyOf(s, assetId) : endOf(s, assetId);
  const common = {
    id: old?.id ?? `${e.kind === "buy" ? "buy" : "end"}-${assetId}`,
    kind: e.kind,
    date: e.date,
    name: "",
    notes: e.notes,
    updated: today(),
  };
  const next: Move =
    e.kind === "lose"
      ? { ...common, from: assetId, amount: 0 }
      : {
          ...common,
          ...moveSides(s, a, e.kind === "buy" ? "to" : "from", e.amount, e.side),
          ...(e.orig ? { orig: e.orig } : {}),
          ...(e.expr ? { expr: e.expr } : {}),
        };
  const i = s.moves.findIndex((m) => m.id === next.id);
  if (i < 0) s.moves.push(next);
  else s.moves[i] = next;
}

/** The wallet or fund a buy or sale used, for editing it. */
export function assetSide(m: Move): EntrySide {
  if (m.kind === "buy" && m.from) return { account: m.from, amount: m.amount };
  if (m.kind === "sell" && m.to) return { account: m.to, amount: m.toAmount ?? m.amount };
  return { account: "", amount: 0 };
}

/** "" or why it cannot be sold, archived or deleted: a pawn debt is open. */
export const pawnProblem = (s: AppState, id: string, asOf: string): string =>
  openPawns(s, id, asOf).length ? "It has an open pawn debt. Pay that off first." : "";

type Dated = { date: string; what: string };

/* When a pawn began, and when it was paid off if it is by `asOf`. */
function pawnDates(l: Loan, asOf: string): Dated[] {
  const began = { date: l.start, what: "it was pawned" };
  if (!loanState(l, asOf).paidOff) return [began];
  const paid = l.entries.filter((e) => e.kind === "repay" && e.date <= asOf).map((e) => e.date);
  return [began, ...paid.map((date) => ({ date, what: "its pawn was paid off" }))];
}

/* A sale or loss before the pawn would book in the wrong month, and a loss before the pawn was
   paid off would close a debt that is already repaid. */
function endDateProblem(s: AppState, id: string, date: string, asOf: string): string {
  if (date > asOf) return "Pick a date up to today.";
  const bought = buyOf(s, id)?.date;
  if (bought && date < bought) return `Pick a date on or after ${bought}, when you got it.`;
  const last = pawnsOf(s, id)
    .flatMap((l) => pawnDates(l, asOf))
    .reduce<Dated>((a, b) => (b.date > a.date ? b : a), { date: "", what: "" });
  return date < last.date ? `Pick a date on or after ${last.date}, when ${last.what}.` : "";
}

function buyDateProblem(s: AppState, id: string, date: string): string {
  const end = endOf(s, id);
  const later: Dated[] = pawnsOf(s, id).map((l) => ({ date: l.start, what: "it was pawned" }));
  if (end)
    later.push({ date: end.date, what: end.kind === "sell" ? "it was sold" : "it was lost" });
  const first = later
    .filter((d) => d.date)
    .reduce<Dated | null>((a, b) => (a && a.date <= b.date ? a : b), null);
  return first && date > first.date
    ? `Pick a date on or before ${first.date}, when ${first.what}.`
    : "";
}

/* One end is never written over the other kind: a sale over a loss would also make a debt that
   the loss closed owed again. */
function otherEndProblem(s: AppState, id: string, kind: "sell" | "lose"): string {
  const end = endOf(s, id);
  if (!end || end.kind === kind) return "";
  if (end.kind === "sell") return "It is already sold. Delete the sale first.";
  if (pawnsOf(s, id).some(isUnredeemed)) return "It was not redeemed. Delete the loss first.";
  return "It is already lost. Delete the loss first.";
}

/** "" or why a buy, sale or loss cannot be saved. */
export function assetEntryProblem(
  s: AppState,
  id: string,
  e: Pick<AssetEntry, "kind" | "date" | "side">,
  asOf: string,
): string {
  if (!e.date) return "Pick a date.";
  if (e.kind === "buy") return buyDateProblem(s, id, e.date);
  const problem = otherEndProblem(s, id, e.kind) || endDateProblem(s, id, e.date, asOf);
  if (problem || e.kind === "lose") return problem;
  if (!e.side.account) return "Choose the account that received it.";
  /* Sold here and pawned on another device: the sale can still be corrected. */
  return endOf(s, id)?.kind === "sell" ? "" : pawnProblem(s, id, asOf);
}

/** Takes back its sale or loss, both if hand-edited data holds both. */
export function removeEnd(s: AppState, id: string): void {
  s.moves = s.moves.filter((m) => !((m.kind === "sell" || m.kind === "lose") && m.from === id));
}

/** Takes a deleted asset or group off its costs, which stay, and repeat, as plain spending. */
export function forgetCostTarget(s: AppState, id: string): void {
  for (const r of [...s.moves, ...s.repeats]) {
    if (r.asset !== id) continue;
    delete r.asset;
    if (!r.to) delete r.toAmount;
  }
}

/**
 * Removes it with its buy, its end and a pawn debt it was not redeemed from, which would read as
 * owed again without the loss. Its upkeep and any other pawn debt stay as ordinary records.
 */
export function removeAsset(s: AppState, id: string): void {
  for (const l of pawnsOf(s, id)) {
    if (isUnredeemed(l)) removeDeal(s, l.id);
    else delete accountById(s, l.id)?.pawnOf;
  }
  s.moves = s.moves.filter((m) => m.from !== id && m.to !== id);
  forgetCostTarget(s, id);
  removeAccount(s, id);
}
