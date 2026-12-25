import { describe, expect, it } from "vitest";

import { balanceOf } from "@/lib/accounts";
import {
  dealById,
  dealIdOf,
  dealDeleteProblem,
  dealOf,
  dealState,
  dealsOf,
  entrySide,
  openDeals,
  removeDeal,
  unpaidBase,
  writeDeal,
  writeEntry,
} from "@/lib/deals";
import { account, move, state } from "@/lib/fixtures";
import { loanSplits, owedNow } from "@/lib/loans";
import type { Loan, LoanEntry } from "@/lib/model";

const deal = account({
  id: "d",
  type: "loan",
  name: "Bike",
  person: "Robin",
  currency: "USD",
  start: "2026-10-01",
  terms: { earn: "rate", rate: 12, payback: "period", period: "month" },
});
const base = () => state({ accounts: [account({ id: "bank" }), structuredClone(deal)] });
const lend: LoanEntry = { id: "e1", date: "2026-10-01", kind: "lend", amount: 2000, notes: "" };
const repay: LoanEntry = { id: "e2", date: "2026-11-01", kind: "repay", amount: 520, notes: "" };

const loan: Loan = {
  id: "n",
  kind: "borrowed",
  person: "Bob",
  currency: "EUR",
  start: "2026-01-01",
  notes: "For the car",
  updated: "2026-01-01",
  terms: { earn: "none", payback: "whenever" },
  entries: [lend],
};

describe("deal entries", () => {
  it("round-trips entries and works out the same split as the engine", () => {
    const s = base();
    writeEntry(s, "d", lend, { account: "bank", amount: 1600 });
    writeEntry(s, "d", repay, { account: "bank", amount: 416 });
    expect(s.moves[0]).toMatchObject({ from: "bank", to: "d", amount: 1600, toAmount: 2000 });
    expect(s.moves[1]).toMatchObject({ from: "d", to: "bank", amount: 520, toAmount: 416 });
    const out = dealById(s, "d");
    expect(out).toMatchObject({ kind: "lent", person: "Robin", name: "Bike", currency: "USD" });
    expect(out?.entries).toEqual([lend, repay]);
    expect(out && loanSplits(out).e2).toEqual({ interest: 2000, fees: 0, base: 50000 });
    expect(balanceOf(s, "bank", "2026-12-23")).toBe(-118400);
    expect(entrySide(s, "e1")).toEqual({ account: "bank", amount: 1600 });
    expect(entrySide(s, "e2")).toEqual({ account: "bank", amount: 416 });
  });

  it("mirrors the sides for a debt", () => {
    const s = base();
    s.accounts[1] = { ...deal, type: "debt", currency: "EUR" };
    writeEntry(s, "d", lend, { account: "bank", amount: 2000 });
    expect(s.moves[0]).toMatchObject({ from: "d", to: "bank", amount: 2000 });
    expect(s.moves[0]).not.toHaveProperty("toAmount");
    expect(balanceOf(s, "bank", "2026-12-23")).toBe(200000);
    expect(dealOf(s, s.accounts[1]).entries).toEqual([lend]);
  });

  it("records an entry that used no account", () => {
    const s = base();
    writeEntry(s, "d", lend, { account: "", amount: 0 });
    expect(s.moves[0]).toMatchObject({ to: "d", amount: 2000 });
    expect(s.moves[0]).not.toHaveProperty("from");
    expect(entrySide(s, "e1")).toEqual({ account: "", amount: 0 });
  });

  it("gives a charge only the deal's side", () => {
    const s = base();
    writeEntry(s, "d", { ...lend, id: "c", kind: "charge" }, { account: "bank", amount: 1600 });
    expect(s.moves[0]).toMatchObject({ to: "d", amount: 2000 });
    expect(s.moves[0]).not.toHaveProperty("from");
    expect(dealById(s, "d")?.entries[0]).toMatchObject({ kind: "charge", amount: 2000 });
  });

  it("keeps the spread flag, the entered amount and the formula", () => {
    const s = base();
    const e: LoanEntry = {
      ...repay,
      spread: true,
      orig: { cur: "EUR", amount: 416, rate: 1.25 },
      expr: { amount: "500+20" },
    };
    writeEntry(s, "d", e, { account: "bank", amount: 416 });
    expect(dealById(s, "d")?.entries).toEqual([e]);
  });

  it("replaces an entry in place and changes its account", () => {
    const s = base();
    writeEntry(s, "d", lend, { account: "bank", amount: 1600 });
    writeEntry(s, "d", { ...lend, amount: 1000 }, { account: "", amount: 0 });
    expect(s.moves).toHaveLength(1);
    expect(balanceOf(s, "bank", "2026-12-23")).toBe(0);
  });

  it("keeps both amounts when the account used has not arrived", () => {
    const s = base();
    writeEntry(s, "d", lend, { account: "gone", amount: 1600 });
    expect(entrySide(s, "e1")).toEqual({ account: "gone", amount: 1600 });
    expect(dealById(s, "d")?.entries).toEqual([lend]);
  });

  it("refuses to write an entry for an account that is not a deal", () => {
    expect(() => writeEntry(base(), "bank", lend, { account: "", amount: 0 })).toThrow("bank");
  });

  it("removes a deal with its moves and nothing else", () => {
    const s = base();
    s.moves.push(move({ id: "x", from: "bank" }));
    writeEntry(s, "d", lend, { account: "bank", amount: 1600 });
    removeDeal(s, "d");
    expect([s.accounts.length, s.moves.map((m) => m.id)]).toEqual([1, ["x"]]);
  });

  it("says which deal a move belongs to", () => {
    const s = base();
    writeEntry(s, "d", lend, { account: "bank", amount: 1600 });
    s.moves.push(move({ id: "x", from: "bank" }));
    expect(s.moves.map((m) => dealIdOf(s, m))).toEqual(["d", ""]);
  });
});

describe("writeDeal", () => {
  it("writes a new deal as an account, with its colour, and no entries", () => {
    const s = base();
    writeDeal(s, loan);
    expect(s.accounts.at(-1)).toMatchObject({
      id: "n",
      type: "debt",
      name: "Bob",
      person: "Bob",
      color: "orange",
      purpose: "For the car",
    });
    expect(s.moves).toEqual([]);
    expect(dealById(s, "n")).not.toHaveProperty("name");
    expect(dealById(s, "n")).toMatchObject({ kind: "borrowed", notes: "For the car" });
  });

  it("updates in place, keeping the colour, and archives and restores", () => {
    const s = base();
    writeDeal(s, { ...loan, id: "d", kind: "invested", name: "Shop", archived: "2026-02-01" });
    expect(s.accounts).toHaveLength(2);
    expect(s.accounts[1]).toMatchObject({ type: "investment", color: "gray", name: "Shop" });
    expect(dealsOf(s)[0]?.archived).toBe("2026-02-01");
    writeDeal(s, { ...loan, id: "d" });
    expect(s.accounts[1]).not.toHaveProperty("archived");
  });

  it("colours a loan green and an investment purple", () => {
    const s = state();
    writeDeal(s, { ...loan, id: "a", kind: "lent" });
    writeDeal(s, { ...loan, id: "b", kind: "invested" });
    expect(s.accounts.map((a) => a.color)).toEqual(["green", "purple"]);
  });
});

describe("writeDeal with a chosen colour", () => {
  it("takes it for a new deal and for an existing one", () => {
    const s = base();
    writeDeal(s, loan, "pink");
    expect(s.accounts.at(-1)?.color).toBe("pink");
    writeDeal(s, loan, "cyan");
    expect(s.accounts.at(-1)?.color).toBe("cyan");
    writeDeal(s, loan);
    expect(s.accounts.at(-1)?.color).toBe("cyan");
  });
});

/* €800 due on 2026-05-01, pawned for "x", which was lost on 2026-06-01. */
function unredeemed() {
  const s = state();
  const terms = { earn: "none", payback: "due", due: "2026-05-01" } as const;
  writeDeal(s, { ...loan, terms, pawnOf: "x" });
  writeEntry(
    s,
    "n",
    { ...lend, date: "2026-02-01", amount: 800 },
    { account: "bank", amount: 800 },
  );
  s.moves.push(move({ id: "end-x", kind: "lose", from: "x", amount: 0, date: "2026-06-01" }));
  return s;
}

describe("a pawn debt", () => {
  it("keeps its asset through an edit that does not name it", () => {
    const s = unredeemed();
    writeDeal(s, { ...loan, notes: "Edited" });
    expect(dealById(s, "n")?.pawnOf).toBe("x");
    expect(s.accounts[0]).not.toHaveProperty("closed");
  });

  it("owes nothing and has nothing due once its asset is lost", () => {
    const s = unredeemed();
    const debt = dealById(s, "n")!;
    const st = dealState(debt, "2026-12-24");
    expect(st).toMatchObject({
      overdue: 0,
      overdueCount: 0,
      next: null,
      schedule: [],
      lent: 80000,
    });
    expect([owedNow(st), unpaidBase(debt), openDeals(s)]).toEqual([0, 80000, []]);
    s.moves.pop();
    expect(dealState(dealById(s, "n")!, "2026-12-24").overdue).toBe(80000);
  });

  it("can be deleted when its asset is not here, or when it was paid off", () => {
    const s = unredeemed();
    expect(dealDeleteProblem(s, "n")).toBe("");
    s.accounts.push(account({ id: "x", type: "asset", name: "Ring" }));
    expect(dealDeleteProblem(s, "n")).toContain("“Ring” was not redeemed");
    writeEntry(s, "n", { ...repay, date: "2026-05-01", amount: 800 }, { account: "", amount: 0 });
    expect(dealDeleteProblem(s, "n")).toBe("");
  });

  it("leaves archived deals out of the open ones", () => {
    const s = base();
    writeDeal(s, { ...loan, archived: "2026-02-01" });
    expect(openDeals(s).map((l) => l.id)).toEqual(["d"]);
  });
});
