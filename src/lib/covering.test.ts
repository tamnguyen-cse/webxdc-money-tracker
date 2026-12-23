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

  it("keeps a transaction already there, and completes the split", () => {
    const x = s();
    x.moves.push(move({ id: "split-g", from: "usd", amount: 7, split: "g" }));
    const before = structuredClone(x.moves);
    completeSplit(x, "g", done);
    expect(x.moves).toEqual(before);
    expect(x.groups[0]?.completed).toBe("2026-12-20");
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
      orig: { cur: "JPY", amount: 200, rate: 0.00615 },
      parts: [
        { category: "Food", amount: 0.74 },
        { category: "Transport", amount: 0.49 },
      ],
    });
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
