import { describe, expect, it } from "vitest";

import { type Group, upgrade } from "@/lib/model";
import {
  balances,
  linkedTxn,
  recordSettle,
  removeGroup,
  settleUp,
  shareCents,
  syncExpenseTxn,
} from "@/lib/splits";

const group = (over: Partial<Group> = {}): Group => ({
  id: "g",
  name: "Trip",
  notes: "",
  currency: "EUR",
  people: [
    { id: "me", name: "You" },
    { id: "a", name: "Ann" },
    { id: "b", name: "Bo" },
  ],
  expenses: [],
  payments: [],
  updated: "2026-12-01",
  ...over,
});

describe("shareCents", () => {
  it("splits evenly and gives the leftover cents to the largest fractions", () => {
    const sh = shareCents(group(), { mode: "even", amount: 10, parts: { me: 1, a: 1, b: 1 } });
    expect(Object.values(sh).reduce((x, y) => x + y)).toBe(1000);
    expect(Object.values(sh).sort()).toEqual([333, 333, 334]);
  });

  it("weights by shares and leaves out people at zero", () => {
    const sh = shareCents(group(), { mode: "shares", amount: 30, parts: { me: 2, a: 1, b: 0 } });
    expect(sh).toEqual({ me: 2000, a: 1000 });
  });

  it("takes exact amounts as they are", () => {
    const sh = shareCents(group(), { mode: "exact", amount: 9, parts: { me: 4.5, a: 4.5 } });
    expect(sh).toEqual({ me: 450, a: 450 });
  });

  it("is empty when nobody is in", () => {
    expect(shareCents(group(), { mode: "even", amount: 9, parts: {} })).toEqual({});
  });
});

describe("balances and settleUp", () => {
  const g = group({
    expenses: [
      {
        id: "e",
        title: "Dinner",
        amount: 90,
        date: "2026-12-01",
        payer: "me",
        category: "",
        mode: "even",
        parts: { me: 1, a: 1, b: 1 },
        notes: "",
      },
    ],
  });

  it("credits the payer and debits each share", () => {
    expect(balances(g)).toEqual({ me: 6000, a: -3000, b: -3000 });
  });

  it("settles in the fewest payments", () => {
    expect(settleUp(balances(g))).toEqual([
      { from: "a", to: "me", c: 3000 },
      { from: "b", to: "me", c: 3000 },
    ]);
  });

  it("counts recorded payments", () => {
    const paid = { ...g, payments: [{ id: "p", date: "", from: "a", to: "me", amount: 30 }] };
    expect(balances(paid)).toEqual({ me: 3000, a: 0, b: -3000 });
  });
});

describe("linked transactions", () => {
  const exp = {
    id: "e",
    title: "Taxi",
    amount: 20,
    date: "2026-12-02",
    payer: "a",
    category: "",
    mode: "even" as const,
    parts: { me: 1, a: 1 },
    notes: "",
  };

  it("writes your share as an expense, converted into the main currency when someone else paid", () => {
    const state = upgrade({
      transactions: [],
      groups: [group({ currency: "USD", expenses: [exp] })],
    });
    const g = state.groups[0] as Group;
    syncExpenseTxn(state, { USD: 1.25 }, g, exp);
    const t = linkedTxn(state, { group: "g", expense: "e" });
    expect(t).toMatchObject({
      name: "Taxi",
      kind: "expense",
      category: "Shared",
      amount: 8,
      cur: "EUR",
    });
    expect(t?.orig).toEqual({ cur: "USD", amount: 10, rate: 0.8 });
  });

  it("writes a settle-up you are in as a transfer, and removing the group removes it", () => {
    const state = upgrade({ transactions: [], groups: [group({ expenses: [exp] })] });
    recordSettle(state, null, "g", { from: "me", to: "a", c: 1000 });
    expect(state.transactions).toHaveLength(1);
    expect(state.transactions[0]).toMatchObject({ kind: "transfer", name: "Paid Ann back" });
    removeGroup(state, "g");
    expect(state.transactions).toEqual([]);
    expect(state.groups).toEqual([]);
  });
});
