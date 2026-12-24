import { describe, expect, it } from "vitest";

import { completeMessage } from "@/components/complete-split";
import { account, expense, group, move, state } from "@/lib/fixtures";

const WARNING = "It will be archived and can’t be reopened.";
const data = state({
  accounts: [account({ id: "Bank" }), account({ id: "Dollars", currency: "USD" })],
});
const dinner = expense({ id: "e", amount: 400 });
const draft = { date: "2026-12-05", amount: "" };

describe("the alert before completing", () => {
  it("states your share in the same currency", () => {
    const g = group({ account: "Bank", expenses: [dinner] });
    expect(completeMessage(data, g, draft)).toBe(`${WARNING} €200.00 is spent from Bank.`);
  });

  it("states the typed amount in the account's currency", () => {
    const g = group({ account: "Dollars", expenses: [dinner] });
    expect(completeMessage(data, g, { ...draft, amount: "200+15.5" })).toBe(
      `${WARNING} $215.50 is spent from Dollars.`,
    );
  });

  it("says nothing is spent when your share is zero", () => {
    const g = group({ account: "Bank" });
    const other = move({ id: "split-h", from: "Bank", split: "h" });
    expect(completeMessage({ ...data, moves: [other] }, g, draft)).toBe(WARNING);
  });

  it("says an earlier transaction is removed when your share is now zero", () => {
    const g = group({ account: "Bank" });
    const earlier = move({ id: "split-g", from: "Bank", split: "g" });
    expect(completeMessage({ ...data, moves: [earlier] }, g, draft)).toBe(
      `${WARNING} Its earlier transaction is removed.`,
    );
  });
});
