/**
 * The transactions a loan writes: each lend as a transfer, each repay as up to three (the base
 * back as a transfer, the interest and the fees as income, or as expenses on a borrowed loan).
 * Nothing is stored beyond what the loan's entries and terms already say: `syncLoanTxns`
 * re-derives every part from the interest engine and brings Transactions in line, keeping
 * transaction ids. Charges write nothing until a repay pays them.
 *
 * The write functions change the AppState they are given: call them on a copy.
 */

import { type LinkedFields, linkedMoney, writeLinkedTxn } from "@/lib/linked";
import { type Split, loanSplits } from "@/lib/loans";
import { type AppState, type Loan, type LoanEntry, type LoanRef, type Txn } from "@/lib/model";
import { type Rates, minor } from "@/lib/money";

type Part = LoanRef["part"];

const PARTS: Part[] = ["base", "interest", "fees"];

const matches = (ref: LoanRef) => (t: Txn) =>
  t.loan?.loan === ref.loan && t.loan.entry === ref.entry && t.loan.part === ref.part;

function lendName(loan: Loan): string {
  if (loan.kind === "borrowed") return `Borrowed from ${loan.person}`;
  if (loan.kind === "invested") return `Invested with ${loan.person}`;
  return `Lent to ${loan.person}`;
}

function backName(loan: Loan): string {
  if (loan.kind === "borrowed") return `Paid ${loan.person} back`;
  if (loan.kind === "invested") return `Return from ${loan.person}`;
  return `${loan.person} paid you back`;
}

function earnedName(loan: Loan, what: "Interest" | "Fees"): string {
  return `${what} ${loan.kind === "borrowed" ? "to" : "from"} ${loan.person}`;
}

type Shape = Pick<LinkedFields, "name" | "kind" | "category">;

function shape(loan: Loan, part: Part, lend: boolean): Shape {
  if (part === "base") {
    return { name: lend ? lendName(loan) : backName(loan), kind: "transfer", category: "" };
  }
  const kind = loan.kind === "borrowed" ? "expense" : "income";
  if (part === "interest")
    return { name: earnedName(loan, "Interest"), kind, category: "Interest" };
  return { name: earnedName(loan, "Fees"), kind, category: "Fees" };
}

const NO_SPLIT: Split = { base: 0, interest: 0, fees: 0 };

/** What an entry moved, by part: a lend all base, a repay as the engine split it. */
function moneyOf(loan: Loan, e: LoanEntry, splits: Record<string, Split>): Split {
  if (e.kind === "lend") return { ...NO_SPLIT, base: minor(e.amount, loan.currency) };
  return splits[e.id] ?? NO_SPLIT;
}

type Write = { state: AppState; rates: Rates | null; loan: Loan; notes: string };

/** Writes, updates or removes one part's transaction; returns it when it stays. */
function writePart(w: Write, e: LoanEntry, part: Part, amount: number): Txn | undefined {
  const { state, loan } = w;
  const ref: LoanRef = { loan: loan.id, entry: e.id, part };
  const find = matches(ref);
  const old = state.transactions.find(find);
  const fields =
    amount > 0
      ? {
          ...shape(loan, part, e.kind === "lend"),
          date: e.date,
          account: loan.account,
          notes: w.notes,
          ...linkedMoney(state, w.rates, loan.currency, old, amount, loan.account),
        }
      : null;
  writeLinkedTxn(state, find, { loan: ref }, fields);
  return state.transactions.find(find);
}

export function syncLoanTxns(state: AppState, rates: Rates | null, loan: Loan): void {
  const splits = loanSplits(loan);
  const w: Write = { state, rates, loan, notes: `Loan “${loan.name || loan.person}”` };
  const kept = new Set<Txn>();
  for (const e of loan.entries) {
    if (e.kind === "charge") continue;
    const money = moneyOf(loan, e, splits);
    for (const part of PARTS) {
      const t = writePart(w, e, part, money[part]);
      if (t) kept.add(t);
    }
  }
  state.transactions = state.transactions.filter((t) => t.loan?.loan !== loan.id || kept.has(t));
}

export const loanTxns = (state: AppState, loan: Loan) =>
  state.transactions.filter((t) => t.loan?.loan === loan.id);

export function removeLoan(state: AppState, loanId: string): void {
  state.loans = state.loans.filter((l) => l.id !== loanId);
  state.transactions = state.transactions.filter((t) => t.loan?.loan !== loanId);
}
