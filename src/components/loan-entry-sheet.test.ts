import { describe, expect, it } from "vitest";

import { deleteEntryProblem, entryDraft, makeEntry } from "@/components/loan-entry-sheet";
import { dealById } from "@/lib/deals";
import { account, move, state } from "@/lib/fixtures";
import type { AppState, Loan } from "@/lib/model";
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
  amount: "50",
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

describe("a euro account paying a loan in dong", () => {
  const bank = account({ id: "bank", name: "Bank" });
  const land = account({ id: "p", type: "debt", currency: "VND", start: "2026-03-01" });
  const got = move({ id: "l", kind: "lend", from: "p", amount: 9_000_000, date: "2026-03-01" });
  const s = state({ accounts: [bank, land], moves: [got] });
  const pay = (typed: string | null, rates: { VND: number } | null) =>
    makeEntry({ data: s, rates } as unknown as Ctx, loanIn(s), "repay", "new", {
      ...draft,
      amount: "3000000",
      side: { account: "bank", typed },
    });

  it("asks for what left the account when there is no rate", () => {
    expect(pay(null, null)).toMatchObject({ field: "side", problem: "Type the amount in EUR." });
    expect(pay("104.5", null)).toMatchObject({
      entry: { amount: 3_000_000 },
      side: { account: "bank", amount: 104.5 },
      problem: "",
    });
  });

  it("suggests it from the rate, and never over what was typed", () => {
    expect(pay(null, { VND: 30_000 }).side.amount).toBe(100);
    expect(pay("104.5", { VND: 30_000 }).side.amount).toBe(104.5);
  });
});

it("keeps what an entry was entered as, on the deal's side, while its amount stays", () => {
  const orig = { cur: "USD", amount: 110, rate: 0.9090909 } as const;
  const s = { ...open, moves: [lent, { ...paid, orig }] };
  const ctx = { data: s, rates: null } as unknown as Ctx;
  const e = loanIn(s).entries.find((x) => x.id === "r");
  const d = entryDraft(ctx, loanIn(s), e, "repay");
  expect(d.amount).toBe("100");
  const save = (amount: string) =>
    makeEntry(ctx, loanIn(s), "repay", "r", { ...d, amount, notes: "x" }).entry;
  expect(save("100")).toMatchObject({ amount: 100, orig });
  expect(save("90")).not.toHaveProperty("orig");
});
