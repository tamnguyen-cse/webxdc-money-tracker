import { describe, expect, it } from "vitest";

import { deleteEntryProblem, makeEntry } from "@/components/loan-entry-sheet";
import { dealById } from "@/lib/deals";
import { account, move, state } from "@/lib/fixtures";
import type { AppState, Loan } from "@/lib/model";
import { moneyDraft } from "@/lib/money-draft";
import type { Ctx } from "@/lib/nav";

const pawn = account({ id: "p", type: "debt", pawnOf: "x", start: "2026-03-01" });
const lent = move({ id: "l", kind: "lend", from: "p", amount: 800, date: "2026-03-01" });
const paid = move({ id: "r", kind: "repay", to: "p", amount: 100, date: "2026-04-01" });
const loss = move({ id: "end-x", kind: "lose", from: "x", amount: 0, date: "2026-06-01" });
const open = state({ accounts: [pawn], moves: [lent, paid] });
const CLOSED = "This debt was closed when its asset was not redeemed.";

const loanIn = (s: AppState): Loan => {
  const loan = dealById(s, "p");
  if (!loan) throw new Error("The fixture has no pawn debt");
  return loan;
};
const draft = {
  date: "2026-05-01",
  notes: "",
  spread: true,
  money: moneyDraft({ amount: 50 }, "EUR", null),
  side: { account: "", typed: null },
};
const made = (s: AppState) =>
  makeEntry({ data: s, rates: null } as unknown as Ctx, loanIn(s), "repay", "new", draft);

describe("a debt that closes while its entry pane is open", () => {
  it("takes entries while it is open", () => {
    expect(made(open).problem).toBe("");
    expect(deleteEntryProblem(loanIn(open), "r")).toBe("");
  });

  it("refuses to save or delete one after that", () => {
    for (const date of ["2026-06-01", ""]) {
      const lost = { ...open, moves: [lent, paid, { ...loss, date }] };
      expect(made(lost)).toMatchObject({ entry: null, problem: CLOSED });
      expect(deleteEntryProblem(loanIn(lost), "r")).toBe(CLOSED);
    }
  });
});
