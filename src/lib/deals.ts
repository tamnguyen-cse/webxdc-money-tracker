/**
 * Deals (loan, debt, investment) over accounts and moves. A deal is one account; each of its
 * entries is one move, with the current or fund it used on the other side. `dealOf` puts them
 * back into the `Loan` the interest engine takes.
 *
 * The write functions change the AppState they are given: call them on a copy.
 */

import { accountById, removeAccount } from "@/lib/accounts";
import {
  type Account,
  type AppState,
  type Colour,
  type DealType,
  type Loan,
  type LoanEntry,
  type LoanEntryKind,
  type LoanKind,
  type Move,
  today,
} from "@/lib/model";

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

export function dealOf(s: AppState, a: Account): Loan {
  const person = a.person ?? a.name;
  return {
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
}

export const dealsOf = (s: AppState): Loan[] => s.accounts.filter(isDeal).map((a) => dealOf(s, a));

export function dealById(s: AppState, id?: string | null): Loan | undefined {
  const a = accountById(s, id ?? undefined);
  return a && isDeal(a) ? dealOf(s, a) : undefined;
}

/** The current or fund an entry used: "" for none; `amount` is in its currency. */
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
  if (loan.archived) next.archived = loan.archived;
  else delete next.archived;
  if (i < 0) s.accounts.push(next);
  else s.accounts[i] = next;
}

/* The two sides of an entry's move, with the second amount only when the currencies differ. */
function sides(
  s: AppState,
  deal: Account,
  e: LoanEntry,
  side: EntrySide,
): Pick<Move, "from" | "to" | "amount" | "toAmount"> {
  const at = dealSide(deal.type, e.kind);
  if (e.kind === "charge" || !side.account) return { [at]: deal.id, amount: e.amount };
  const [from, to] = at === "to" ? [side.account, deal.id] : [deal.id, side.account];
  const [out, into] = at === "to" ? [side.amount, e.amount] : [e.amount, side.amount];
  const other = accountById(s, side.account);
  /* An account that has not arrived has no currency to compare: the amounts have to say. */
  const differ = other ? other.currency !== deal.currency : side.amount !== e.amount;
  return differ ? { from, to, amount: out, toAmount: into } : { from, to, amount: e.amount };
}

export function writeEntry(s: AppState, dealId: string, e: LoanEntry, side: EntrySide): void {
  const deal = accountById(s, dealId);
  if (!deal || !isDeal(deal)) {
    throw new Error(`Cannot write entry "${e.id}": no deal account "${dealId}"`);
  }
  const next: Move = {
    id: e.id,
    kind: e.kind,
    date: e.date,
    ...sides(s, deal, e, side),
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
