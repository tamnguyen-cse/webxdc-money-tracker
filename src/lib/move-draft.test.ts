import { describe, expect, it } from "vitest";

import { account, move, state } from "@/lib/fixtures";
import {
  type MoveDraft,
  draftMove,
  moveDraftOf,
  moveDraftProblem,
  newMoveDraft,
  patchDraft,
} from "@/lib/move-draft";

const s = state({
  accounts: [
    account({ id: "bank" }),
    account({ id: "cash" }),
    account({ id: "usd", currency: "USD" }),
  ],
  settings: { currency: "EUR", categories: [], accounts: [], defaultAccount: "bank" },
});

const typed = (d: MoveDraft, text: string): MoveDraft => ({ ...d, money: { ...d.money, text } });
const RATES = { USD: 1.25 };

describe("move draft", () => {
  it("starts spending from, and income into, the default account", () => {
    expect(newMoveDraft(s, undefined, null)).toMatchObject({ kind: "spend", from: "bank" });
    expect(newMoveDraft(s, { kind: "income" }, null)).toMatchObject({ to: "bank" });
    expect(newMoveDraft(s, { kind: "move", to: "cash" }, null)).toMatchObject({
      from: "bank",
      to: "cash",
    });
    expect(newMoveDraft(s, { kind: "move", to: "bank" }, null)).toMatchObject({
      from: "",
      to: "bank",
    });
  });

  it("says what is missing", () => {
    const d = { ...newMoveDraft(s, undefined, null), name: "Market" };
    expect(moveDraftProblem(s, { ...typed(d, "5"), from: "" })).toBe("Choose an account.");
    expect(moveDraftProblem(s, { ...typed(d, "5"), name: "" })).toBe(
      "Say what it was first (the title).",
    );
    const m = typed(newMoveDraft(s, { kind: "move" }, null), "5");
    expect(moveDraftProblem(s, { ...m, to: "" })).toBe("Choose both accounts.");
    expect(moveDraftProblem(s, { ...m, to: "bank" })).toBe("Choose two different accounts.");
  });

  it("needs the arriving amount when there is no rate", () => {
    const m = typed(newMoveDraft(s, { kind: "move", to: "usd" }, null), "80");
    expect(moveDraftProblem(s, m)).toBe("Type how much arrives in USD.");
    const ok = { ...m, arrives: "100", arrivesSet: true };
    expect(moveDraftProblem(s, ok)).toBe("");
    expect(draftMove(s, ok, "m")).toMatchObject({
      from: "bank",
      to: "usd",
      amount: 80,
      toAmount: 100,
    });
  });

  it("never takes an empty, zero or malformed arriving amount", () => {
    const m = typed(newMoveDraft(s, { kind: "move", to: "usd" }, null), "80");
    for (const arrives of ["", "0", "5+", "-3", "0.001"]) {
      expect(moveDraftProblem(s, { ...m, arrives, arrivesSet: true })).toBe(
        "Type how much arrives in USD.",
      );
    }
  });

  it("never stores a category on a move, or an account on the wrong side", () => {
    const m = {
      ...typed(newMoveDraft(s, { kind: "move", to: "cash" }, null), "5"),
      category: "Fun",
    };
    expect(draftMove(s, m, "m")).not.toHaveProperty("category");
    const spend = { ...typed(newMoveDraft(s, undefined, null), "5"), name: "x", to: "cash" };
    expect(draftMove(s, spend, "m")).not.toHaveProperty("to");
  });

  it("reads a saved move back unchanged", () => {
    const m = move({
      id: "m",
      kind: "move",
      from: "bank",
      to: "usd",
      amount: 80,
      toAmount: 100,
      name: "",
    });
    expect(draftMove(s, moveDraftOf(s, m, { USD: 2 }), "m")).toMatchObject({
      amount: 80,
      toAmount: 100,
    });
  });

  it("follows the rate until the arriving amount is typed", () => {
    const d = newMoveDraft(s, { kind: "move", to: "usd" }, RATES);
    const m = patchDraft(s, d, { money: { ...d.money, text: "80" } }, RATES);
    expect(m.arrives).toBe("100");
    const own = patchDraft(s, m, { arrives: "99", arrivesSet: true }, RATES);
    expect(patchDraft(s, own, { money: { ...own.money, text: "8" } }, RATES).arrives).toBe("99");
  });

  it("drops the typed arriving amount when the receiving currency changes", () => {
    const d = typed(newMoveDraft(s, { kind: "move", to: "usd" }, null), "80");
    const own = { ...d, arrives: "100", arrivesSet: true };
    const next = patchDraft(s, own, { to: "cash" }, null);
    expect(next).toMatchObject({ arrives: "", arrivesSet: false });
    expect(draftMove(s, next, "m")).not.toHaveProperty("toAmount");
  });

  it("removes toAmount from an edited move that ends in one currency", () => {
    const m = move({ id: "m", kind: "move", from: "bank", to: "usd", amount: 80, toAmount: 100 });
    const next = patchDraft(s, moveDraftOf(s, m, null), { to: "cash" }, null);
    expect(draftMove(s, next, "m")).not.toHaveProperty("toAmount");
  });

  it("keeps what arrived when the other account has not synced", () => {
    const m = move({ id: "m", kind: "move", from: "ghost", to: "usd", amount: 80, toAmount: 100 });
    expect(draftMove(s, moveDraftOf(s, m, null), "m")).toMatchObject({
      from: "ghost",
      amount: 80,
      toAmount: 100,
    });
  });

  it("moves the account to the side the new type uses", () => {
    const spend = newMoveDraft(s, undefined, null);
    const income = patchDraft(s, spend, { kind: "income" }, null);
    expect(income).toMatchObject({ from: "", to: "bank" });
    expect(patchDraft(s, income, { kind: "spend" }, null)).toMatchObject({ from: "bank", to: "" });
    expect(patchDraft(s, income, { kind: "move" }, null)).toMatchObject({ from: "", to: "bank" });
    expect(patchDraft(s, spend, { kind: "move" }, null)).toMatchObject({ from: "bank", to: "" });
  });

  it("converts an amount paid in another currency and keeps what was typed", () => {
    const d = newMoveDraft(s, undefined, RATES);
    const usd = patchDraft(s, { ...typed(d, "4+1"), name: "x" }, { from: "usd" }, RATES);
    expect(draftMove(s, usd, "m")).toMatchObject({
      amount: 6.25,
      orig: { cur: "EUR", amount: 5, rate: 1.25 },
      expr: { amount: "4+1" },
    });
  });
});
