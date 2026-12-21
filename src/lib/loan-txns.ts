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
import { type Split, loanState } from "@/lib/loans";
import { type AppState, type Loan, type LoanRef, type Txn } from "@/lib/model";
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

export function syncLoanTxns(state: AppState, rates: Rates | null, loan: Loan): void {
  const splits = loanState(loan, "9999-12-31").splits;
  const notes = `Loan “${loan.name || loan.person}”`;
  const kept = new Set<Txn>();
  for (const e of loan.entries) {
    const lend = e.kind === "lend";
    if (!lend && e.kind !== "repay") continue;
    const split: Split = lend
      ? { base: minor(e.amount, loan.currency), interest: 0, fees: 0 }
      : (splits[e.id] ?? { base: 0, interest: 0, fees: 0 });
    for (const part of PARTS) {
      const ref: LoanRef = { loan: loan.id, entry: e.id, part };
      const find = matches(ref);
      const c = split[part];
      const old = state.transactions.find(find);
      writeLinkedTxn(
        state,
        find,
        { loan: ref },
        c > 0
          ? {
              ...shape(loan, part, lend),
              date: e.date,
              account: loan.account,
              notes,
              ...linkedMoney(state, rates, loan.currency, old, c, loan.account),
            }
          : null,
      );
      const t = state.transactions.find(find);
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
