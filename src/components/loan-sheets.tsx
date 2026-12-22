import type { Instalment } from "@/lib/loans";
import type { AppState, Loan, LoanEntryKind, LoanKind } from "@/lib/model";

/* What the loan page and its panes share. */

export const loanById = (s: AppState, id: string | null | undefined) =>
  s.loans.find((l) => l.id === id);

export const loanLabel = (l: Loan) => l.name || l.person;

/** What is left to pay of an instalment. */
export const leftOf = (i: Instalment) => i.interest + i.base - i.paid;

/** What each entry is called on the page, and the title of its editor when it is new. */
export const ENTRY_WORDS: Record<LoanEntryKind, Record<LoanKind, { name: string; add: string }>> = {
  lend: {
    lent: { name: "Lent", add: "Lend More" },
    borrowed: { name: "Borrowed", add: "Borrow More" },
    invested: { name: "Put in", add: "Add More" },
  },
  repay: {
    lent: { name: "Repayment", add: "Record Repayment" },
    borrowed: { name: "Payment", add: "Record Payment" },
    invested: { name: "Return", add: "Record Return" },
  },
  charge: {
    lent: { name: "Charge", add: "Add Charge" },
    borrowed: { name: "Charge", add: "Add Charge" },
    invested: { name: "Charge", add: "Add Charge" },
  },
};
