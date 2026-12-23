import { describe, expect, it } from "vitest";

import { bookings } from "@/lib/bookings";
import { writeEntry } from "@/lib/deals";
import { account, move, state } from "@/lib/fixtures";
import type { AppState, DealType, LoanEntry } from "@/lib/model";
import type { Cur } from "@/lib/money";

const lend: LoanEntry = { id: "e1", date: "2026-10-01", kind: "lend", amount: 2000, notes: "" };
const repay: LoanEntry = { id: "e2", date: "2026-11-01", kind: "repay", amount: 520, notes: "" };

/* A deal at 12% a year paid each month, one month of it repaid: 20 interest. */
function dealt(type: DealType, currency: Cur, used: [number, number] | null): AppState {
  const s = state({
    accounts: [
      account({ id: "bank" }),
      account({
        id: "d",
        type,
        name: "Bike",
        person: "Robin",
        currency,
        start: "2026-10-01",
        terms: { earn: "rate", rate: 12, payback: "period", period: "month" },
      }),
    ],
  });
  const side = (i: 0 | 1) => ({ account: used ? "bank" : "", amount: used?.[i] ?? 0 });
  writeEntry(s, "d", lend, side(0));
  writeEntry(s, "d", repay, side(1));
  return s;
}

const lines = (s: AppState) =>
  bookings(s).map((b) => [b.kind, b.category, b.account, b.minor, b.cur]);

describe("bookings", () => {
  it("books spending, income and interest, and nothing for moves", () => {
    const s = dealt("loan", "USD", [1600, 416]);
    s.accounts.push(account({ id: "fund", type: "fund" }));
    s.moves.push(
      move({ id: "g", from: "bank", amount: 40, category: "Groceries" }),
      move({ id: "o", from: "bank", amount: 5 }),
      move({ id: "f", kind: "move", from: "bank", to: "fund", amount: 200 }),
      move({ id: "a", kind: "adjust", to: "bank", amount: 7 }),
      move({ id: "i", kind: "income", to: "bank", amount: 10 }),
    );
    expect(lines(s)).toEqual([
      ["income", "Interest", "bank", 1600, "EUR"],
      ["expense", "Groceries", "bank", 4000, "EUR"],
      ["expense", "", "bank", 500, "EUR"],
      ["income", "", "bank", 1000, "EUR"],
    ]);
  });

  it("books a debt's interest as spending", () => {
    expect(bookings(dealt("debt", "EUR", [2000, 520]))).toMatchObject([
      { move: "e2", date: "2026-11-01", kind: "expense", category: "Interest", minor: 2000 },
    ]);
  });

  it("converts a debt's interest at the move's own rate", () => {
    expect(lines(dealt("debt", "USD", [1600, 416]))).toEqual([
      ["expense", "Interest", "bank", 1600, "EUR"],
    ]);
  });

  it("keeps interest in the deal's currency when no account was used", () => {
    expect(bookings(dealt("loan", "USD", null))).toMatchObject([
      { account: "", minor: 2000, cur: "USD" },
    ]);
  });

  it("books fees after interest", () => {
    const s = dealt("loan", "EUR", [2000, 520]);
    writeEntry(
      s,
      "d",
      { ...lend, id: "c", kind: "charge", amount: 15 },
      { account: "", amount: 0 },
    );
    expect(lines(s)).toEqual([
      ["income", "Interest", "bank", 2000, "EUR"],
      ["income", "Fees", "bank", 1500, "EUR"],
    ]);
  });

  it("rounds interest and fees together, so they never exceed what arrived", () => {
    const s = dealt("loan", "USD", null);
    s.moves = [];
    writeEntry(s, "d", { ...lend, amount: 2001 }, { account: "", amount: 0 });
    writeEntry(
      s,
      "d",
      { ...lend, id: "c", kind: "charge", amount: 15.01 },
      {
        account: "",
        amount: 0,
      },
    );
    writeEntry(s, "d", { ...repay, amount: 35.02 }, { account: "bank", amount: 17.51 });
    expect(lines(s)).toEqual([
      ["income", "Interest", "bank", 1001, "EUR"],
      ["income", "Fees", "bank", 750, "EUR"],
    ]);
  });

  it("books nothing for a spend whose account is missing", () => {
    expect(bookings(state({ moves: [move({ id: "a", from: "gone" })] }))).toEqual([]);
  });

  it("books nothing for a repayment whose account or deal is missing", () => {
    const noBank = dealt("loan", "EUR", [2000, 520]);
    noBank.accounts.shift();
    const noDeal = dealt("loan", "EUR", [2000, 520]);
    noDeal.accounts.pop();
    expect([bookings(noBank), bookings(noDeal)]).toEqual([[], []]);
  });
});

describe("a completed split's transaction", () => {
  it("books a completed split by its parts", () => {
    const parts = [
      { category: "Food", amount: 120 },
      { category: "", amount: 80 },
    ];
    const s = state({
      accounts: [account({ id: "bank" })],
      moves: [move({ id: "m", from: "bank", amount: 200, split: "g", parts })],
    });
    expect(lines(s)).toEqual([
      ["expense", "Food", "bank", 12000, "EUR"],
      ["expense", "", "bank", 8000, "EUR"],
    ]);
  });
});
