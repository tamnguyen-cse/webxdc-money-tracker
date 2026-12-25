/**
 * Deals (loan, debt, investment) over accounts and moves. A deal is one account; each of its
 * entries is one move, with the wallet or fund it used on the other side. `dealOf` puts them
 * back into the `Loan` the interest engine takes. A debt an asset was pawned for is closed once
 * that asset has a loss: it was not redeemed, so nothing more is owed.
 *
 * The write functions change the AppState they are given: call them on a copy.
 */

import { accountById, removeAccount } from "@/lib/accounts";
import { type LoanState, loanSplits, loanState } from "@/lib/loans";
import {
  type Account,
  type AppState,
  type DealType,
  type Loan,
  type LoanEntry,
  type LoanEntryKind,
  type LoanKind,
  type Move,
  live,
  today,
} from "@/lib/model";
import { minor } from "@/lib/money";
import type { Colour } from "@/ui/colours";

export const DEAL_KIND: Record<DealType, LoanKind> = {
  loan: "lent",
  debt: "borrowed",
  investment: "invested",
};
const DEAL_TYPE: Record<LoanKind, DealType> = {
  lent: "loan",
  borrowed: "debt",
  invested: "investment",
};
const DEAL_COLOUR: Record<DealType, Colour> = {
  loan: "green",
  debt: "orange",
  investment: "purple",
};

export const defaultColour = (kind: LoanKind): Colour => DEAL_COLOUR[DEAL_TYPE[kind]];

export const isDeal = (a: Account): boolean =>
  a.type === "loan" || a.type === "debt" || a.type === "investment";

export const isEntry = (m: Move): m is Move & { kind: LoanEntryKind } =>
  m.kind === "lend" || m.kind === "repay" || m.kind === "charge";

/* A loan or investment receives what is lent and charged and pays repayments; a debt mirrors. */
const dealSide = (type: Account["type"], kind: Move["kind"]): "from" | "to" =>
  (type === "debt") === (kind === "repay") ? "to" : "from";

const amountOn = (m: Move, side: "from" | "to"): number =>
  side === "to" ? (m.toAmount ?? m.amount) : m.amount;

export function dealIdOf(s: AppState, m: Move): string {
  if (!isEntry(m)) return "";
  const found = [m.from, m.to].find((id) => {
    const a = accountById(s, id);
    return a && isDeal(a);
  });
  return found ?? "";
}

function entriesOf(s: AppState, a: Account): LoanEntry[] {
  return s.moves
    .filter(isEntry)
    .filter((m) => m.from === a.id || m.to === a.id)
    .map((m) => ({
      id: m.id,
      date: m.date,
      kind: m.kind,
      amount: amountOn(m, dealSide(a.type, m.kind)),
      notes: m.notes,
      ...(m.spread !== undefined ? { spread: m.spread } : {}),
      ...(m.orig ? { orig: m.orig } : {}),
      ...(m.expr ? { expr: m.expr } : {}),
    }));
}

/** An asset's loss; a sale comes before it, as hand-edited data can hold both. */
export function lossOf(s: AppState, assetId: string): Move | undefined {
  const ends = s.moves.filter((m) => m.from === assetId);
  return ends.some((m) => m.kind === "sell") ? undefined : ends.find((m) => m.kind === "lose");
}

/* From the moves alone, so it reads right before the asset itself arrives by sync. */
function withPawn(s: AppState, loan: Loan, pawnOf: string): Loan {
  const loss = lossOf(s, pawnOf);
  const closed = loss && !loanState(loan, loss.date).paidOff;
  return { ...loan, pawnOf, ...(closed ? { closed: loss.date } : {}) };
}

export function dealOf(s: AppState, a: Account): Loan {
  const person = a.person ?? a.name;
  const loan: Loan = {
    id: a.id,
    kind: DEAL_KIND[a.type as DealType],
    person,
    ...(a.name !== person ? { name: a.name } : {}),
    currency: a.currency,
    start: a.start ?? "",
    notes: a.purpose,
    updated: a.updated,
    ...(a.archived ? { archived: a.archived } : {}),
    terms: a.terms ?? { earn: "none", payback: "whenever" },
    entries: entriesOf(s, a),
  };
  return a.type === "debt" && a.pawnOf ? withPawn(s, loan, a.pawnOf) : loan;
}

export const dealsOf = (s: AppState): Loan[] => s.accounts.filter(isDeal).map((a) => dealOf(s, a));

export function dealById(s: AppState, id?: string | null): Loan | undefined {
  const a = accountById(s, id ?? undefined);
  return a && isDeal(a) ? dealOf(s, a) : undefined;
}

const isClosed = (loan: Loan): boolean => loan.closed !== undefined;

/** Not archived and not closed. */
export const openDeals = (s: AppState): Loan[] => live(dealsOf(s)).filter((l) => !isClosed(l));

/** loanState, with nothing owed, due or scheduled on a closed deal. */
export function dealState(loan: Loan, asOf: string): LoanState {
  const st = loanState(loan, asOf);
  if (!isClosed(loan)) return st;
  const nothing = { base: 0, interest: 0, fees: 0, overdue: 0, overdueCount: 0 };
  return { ...st, ...nothing, schedule: [], next: null };
}

/**
 * Lent and never repaid over all entries, minor units, without interest or charges. Not
 * `LoanState.base`, which also holds the interest that compounding added to it.
 */
export function unpaidBase(loan: Loan): number {
  let left = 0;
  for (const e of loan.entries) if (e.kind === "lend") left += minor(e.amount, loan.currency);
  for (const split of Object.values(loanSplits(loan))) left -= split.base;
  return left;
}

/**
 * A pawn debt closed by its asset's loss and not paid off since, counting every entry: without
 * the loss it would be owed again. One whose money has not arrived counts as unpaid.
 */
export function isUnredeemed(loan: Loan): boolean {
  if (!isClosed(loan)) return false;
  const last = loan.entries.reduce((d, e) => (e.date > d ? e.date : d), loan.start);
  return !loanState(loan, last).paidOff;
}

/** "" or why this deal has to stay: its asset's loss is worked out from it. */
export function dealDeleteProblem(s: AppState, id: string): string {
  const loan = dealById(s, id);
  const asset = loan && isUnredeemed(loan) && accountById(s, loan.pawnOf);
  if (!asset) return "";
  return (
    `“${asset.name}” was not redeemed, and its loss is worked out from this debt. ` +
    "Delete the asset instead."
  );
}

/** The wallet or fund an entry used: "" for none; `amount` is in its currency. */
export type EntrySide = { account: string; amount: number };

export function entrySide(s: AppState, entryId: string): EntrySide {
  const none = { account: "", amount: 0 };
  const m = s.moves.find((x) => x.id === entryId);
  const deal = m && accountById(s, dealIdOf(s, m));
  if (!m || !deal) return none;
  const side = dealSide(deal.type, m.kind) === "to" ? "from" : "to";
  const id = m[side];
  return id ? { account: id, amount: amountOn(m, side) } : none;
}

/** `color` is the one picked; without it the deal keeps its own, or takes its type's. */
export function writeDeal(s: AppState, loan: Loan, color?: Colour): void {
  const type = DEAL_TYPE[loan.kind];
  const i = s.accounts.findIndex((a) => a.id === loan.id);
  const next: Account = {
    ...s.accounts[i],
    id: loan.id,
    type,
    name: loan.name || loan.person,
    color: color ?? s.accounts[i]?.color ?? DEAL_COLOUR[type],
    currency: loan.currency,
    purpose: loan.notes,
    updated: loan.updated,
    person: loan.person,
    start: loan.start,
    terms: loan.terms,
  };
  if (loan.pawnOf) next.pawnOf = loan.pawnOf;
  if (loan.archived) next.archived = loan.archived;
  else delete next.archived;
  if (i < 0) s.accounts.push(next);
  else s.accounts[i] = next;
}

/**
 * The two sides of a move between a deal or an asset (`own`, on side `at`, with `amount` in its
 * currency) and a wallet or fund, with the second amount only when the currencies differ.
 */
export function moveSides(
  s: AppState,
  own: Account,
  at: "from" | "to",
  amount: number,
  side: EntrySide,
): Pick<Move, "from" | "to" | "amount" | "toAmount"> {
  if (!side.account) return { [at]: own.id, amount };
  const [from, to] = at === "to" ? [side.account, own.id] : [own.id, side.account];
  const [out, into] = at === "to" ? [side.amount, amount] : [amount, side.amount];
  const other = accountById(s, side.account);
  /* An account that has not arrived has no currency to compare: the amounts have to say. */
  const differ = other ? other.currency !== own.currency : side.amount !== amount;
  return differ ? { from, to, amount: out, toAmount: into } : { from, to, amount };
}

export function writeEntry(s: AppState, dealId: string, e: LoanEntry, side: EntrySide): void {
  const deal = accountById(s, dealId);
  if (!deal || !isDeal(deal)) {
    throw new Error(`Cannot write entry "${e.id}": no deal account "${dealId}"`);
  }
  const used = e.kind === "charge" ? { account: "", amount: 0 } : side;
  const next: Move = {
    id: e.id,
    kind: e.kind,
    date: e.date,
    ...moveSides(s, deal, dealSide(deal.type, e.kind), e.amount, used),
    name: "",
    notes: e.notes,
    updated: today(),
    ...(e.spread !== undefined ? { spread: e.spread } : {}),
    ...(e.orig ? { orig: e.orig } : {}),
    ...(e.expr ? { expr: e.expr } : {}),
  };
  const i = s.moves.findIndex((m) => m.id === e.id);
  if (i < 0) s.moves.push(next);
  else s.moves[i] = next;
}

export function removeDeal(s: AppState, id: string): void {
  s.moves = s.moves.filter((m) => m.from !== id && m.to !== id);
  removeAccount(s, id);
}
