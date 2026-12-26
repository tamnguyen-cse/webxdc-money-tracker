import { describe, expect, it } from "vitest";

import { accountById } from "@/lib/accounts";
import {
  completeDraftProblem,
  completeProblem,
  completeSplit,
  newCompleteDraft,
  splitEstimate,
} from "@/lib/covering";
import { account, expense, group, move, state } from "@/lib/fixtures";
import type { AppState, Group } from "@/lib/model";
import type { Cur, Rates } from "@/lib/money";
import { removeGroup } from "@/lib/splits";

const trip = (over: Partial<Group> = {}) =>
  group({
    expenses: [
      expense({ id: "food", payer: "a", amount: 240, category: "Food" }),
      expense({ id: "bus", payer: "a", amount: 160, category: "Transport" }),
    ],
    ...over,
  });
const paid = [{ id: "p", date: "2026-12-02", from: "me", to: "a", amount: 200 }];

const s = () =>
  state({
    accounts: [
      account({ id: "bank" }),
      account({ id: "usd", currency: "USD" }),
      account({ id: "dong", currency: "VND" }),
    ],
    groups: [trip({ account: "bank", payments: paid })],
  });

const at = (cur: Cur, id: string) => {
  const x = s();
  Object.assign(x.groups[0]!, { currency: cur, account: id });
  return x;
};
const done = { date: "2026-12-20", amount: "" };
const est = (x: AppState, id: string, rates: Rates | null) =>
  splitEstimate(x, accountById(x, id)!, 50000, rates);

describe("splitEstimate", () => {
  it("takes your share, not what you paid", () => {
    expect(est(s(), "bank", null)).toEqual({ after: 30000, missing: 0 });
  });

  it("is nothing without a share to take", () => {
    const x = s();
    x.groups[0]!.completed = "2026-12-20";
    expect([est(s(), "usd", null), est(x, "bank", null)]).toEqual([null, null]);
  });

  it("leaves out a split with no rate, and says so", () => {
    expect(est(at("JPY", "bank"), "bank", null)).toEqual({ after: null, missing: 1 });
    expect(est(at("USD", "bank"), "bank", { USD: 2 })).toEqual({ after: 40000, missing: 0 });
  });
});

describe("splitEstimate with more than one split", () => {
  it("takes what it can convert and counts the rest", () => {
    const x = s();
    x.groups.push({ ...x.groups[0]!, id: "h", currency: "JPY" });
    expect(est(x, "bank", null)).toEqual({ after: 30000, missing: 1 });
  });

  it("goes below zero", () => {
    const x = s();
    expect(splitEstimate(x, accountById(x, "bank")!, 10000, null)).toEqual({
      after: -10000,
      missing: 0,
    });
  });
});

describe("completeProblem", () => {
  it("needs everyone settled and an account in use", () => {
    const x = s();
    const g = x.groups[0]!;
    expect(completeProblem(x, g)).toBe("");
    expect(completeProblem(x, { ...g, payments: [] })).toBe("Settle everyone up first.");
    const none = "Choose the account that covers it first.";
    expect(completeProblem(x, { ...g, account: undefined })).toBe(none);
    expect(completeProblem(x, { ...g, account: "gone" })).toBe(none);
    accountById(x, "bank")!.archived = "2026-12-01";
    expect(completeProblem(x, g)).toBe("“bank” is archived. Choose another account.");
  });

  it("needs no account when your share is zero", () => {
    expect(completeProblem(s(), group())).toBe("");
  });
});

describe("completeSplit", () => {
  it("adds one spending transaction with its parts", () => {
    const x = s();
    completeSplit(x, "g", done);
    expect(x.moves).toEqual([
      expect.objectContaining({
        id: "split-g",
        kind: "spend",
        date: "2026-12-20",
        from: "bank",
        amount: 200,
        name: "Trip",
        split: "g",
        parts: [
          { category: "Food", amount: 120 },
          { category: "Transport", amount: 80 },
        ],
      }),
    ]);
    expect(x.moves[0]).not.toHaveProperty("orig");
    expect(x.groups[0]?.completed).toBe("2026-12-20");
    completeSplit(x, "g", done);
    expect(x.moves).toHaveLength(1);
  });

  it("adds none when your share is zero", () => {
    const x = state({ groups: [group()] });
    completeSplit(x, "g", done);
    expect([x.moves, x.groups[0]?.completed]).toEqual([[], "2026-12-20"]);
  });

  it("needs the amount typed when there is no rate", () => {
    const x = at("JPY", "bank");
    const d = newCompleteDraft(x, x.groups[0]!, null);
    expect(d.amount).toBe("");
    expect(completeDraftProblem(x, x.groups[0]!, d)).toBe("Type the amount in EUR.");
    expect(completeDraftProblem(x, x.groups[0]!, { ...d, amount: "0" })).toBe(
      "Type the amount in EUR.",
    );
    completeSplit(x, "g", { ...d, amount: "1.23" });
    expect(x.moves[0]).toMatchObject({
      amount: 1.23,
      parts: [
        { category: "Food", amount: 0.74 },
        { category: "Transport", amount: 0.49 },
      ],
    });
    expect(x.moves[0]).not.toHaveProperty("orig");
  });

  it("starts from the rate when there is one, in whole dong", () => {
    const x = at("EUR", "dong");
    expect(newCompleteDraft(x, x.groups[0]!, { VND: 30000 }).amount).toBe("6000000");
  });

  it("needs a date", () => {
    const x = s();
    expect(completeDraftProblem(x, x.groups[0]!, { ...done, date: "" })).toBe("Pick a date.");
  });

  it("keeps the transaction when the split is deleted", () => {
    const x = s();
    completeSplit(x, "g", done);
    removeGroup(x, "g");
    expect(x.moves).toHaveLength(1);
  });
});

/* Only you are in the expense you paid, so the split is settled and your share is all of it. */
const mine = (amount: number) => expense({ id: "x", amount, category: "Food", parts: { me: 1 } });

/* Completed with a €50 share, then in progress again with €80, as a later edit synced in does. */
function reopened() {
  const x = s();
  Object.assign(x.groups[0]!, { expenses: [mine(50)], payments: [] });
  completeSplit(x, "g", done);
  delete x.groups[0]!.completed;
  x.groups[0]!.expenses = [mine(80)];
  return x;
}
const again = { date: "2026-12-21", amount: "" };

describe("completing a split again", () => {
  it("replaces its transaction with the new figures", () => {
    const x = reopened();
    completeSplit(x, "g", again);
    expect(x.moves).toEqual([
      expect.objectContaining({
        id: "split-g",
        from: "bank",
        date: "2026-12-21",
        amount: 80,
        parts: [{ category: "Food", amount: 80 }],
      }),
    ]);
    expect(x.groups[0]?.completed).toBe("2026-12-21");
  });

  it("keeps the transaction's name and notes", () => {
    const x = reopened();
    Object.assign(x.moves[0]!, { name: "Ski trip", notes: "Alps" });
    completeSplit(x, "g", again);
    expect(x.moves[0]).toMatchObject({ name: "Ski trip", notes: "Alps", amount: 80 });
  });

  it("takes the amount in the account's currency, and drops what an earlier one was entered as", () => {
    const x = reopened();
    x.groups[0]!.account = "usd";
    completeSplit(x, "g", { ...again, amount: "88" });
    expect(x.moves).toHaveLength(1);
    expect(x.moves[0]).toMatchObject({ from: "usd", amount: 88 });
    x.moves[0]!.orig = { cur: "EUR", amount: 80, rate: 1.1 };
    delete x.groups[0]!.completed;
    x.groups[0]!.account = "bank";
    completeSplit(x, "g", again);
    expect(x.moves).toHaveLength(1);
    expect(x.moves[0]).toMatchObject({ from: "bank", amount: 80 });
    expect(x.moves[0]).not.toHaveProperty("orig");
  });

  it("removes the transaction when your share is now zero", () => {
    const x = reopened();
    x.moves.push(move({ id: "other", from: "bank", amount: 3 }));
    x.groups[0]!.expenses = [];
    completeSplit(x, "g", again);
    expect(x.moves.map((m) => m.id)).toEqual(["other"]);
    expect(x.groups[0]?.completed).toBe("2026-12-21");
  });
});

const bankAfter = (x: AppState, balance: number, rates: Rates | null = null) =>
  splitEstimate(x, accountById(x, "bank")!, balance, rates);

describe("splitEstimate while the split's transaction is still there", () => {
  it("does not count the share twice", () => {
    expect(bankAfter(reopened(), -5000)).toEqual({ after: -8000, missing: 0 });
  });

  it("gives it back when your share is now zero", () => {
    const x = reopened();
    x.groups[0]!.expenses = [];
    expect(bankAfter(x, -5000)).toEqual({ after: 0, missing: 0 });
  });

  it("adds nothing back that the balance does not count", () => {
    const later = reopened();
    later.moves[0]!.date = "9999-01-01";
    expect(bankAfter(later, -5000)).toEqual({ after: -13000, missing: 0 });
    const elsewhere = reopened();
    elsewhere.moves[0]!.from = "usd";
    expect(bankAfter(elsewhere, -5000)).toEqual({ after: -13000, missing: 0 });
  });

  it("leaves a split with no rate out altogether", () => {
    const x = reopened();
    x.groups[0]!.currency = "JPY";
    expect(bankAfter(x, -5000)).toEqual({ after: null, missing: 1 });
  });
});
