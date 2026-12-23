import { describe, expect, it } from "vitest";

import { account, move, state } from "@/lib/fixtures";
import type { Group } from "@/lib/model";
import {
  balances,
  recordSettle,
  removeExpense,
  removeGroup,
  removePayment,
  settleUp,
  shareCents,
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

  it("records a settle-up as a payment on the split", () => {
    const s = state({ groups: [structuredClone(g)] });
    recordSettle(s, "g", { from: "a", to: "me", c: 3000 });
    expect(s.groups[0]?.payments).toMatchObject([{ from: "a", to: "me", amount: 30 }]);
  });

  it("never touches accounts or moves", () => {
    const s = state({
      groups: [g],
      accounts: [account({ id: "bank" })],
      moves: [move({ id: "m", from: "bank", amount: 30 })],
    });
    const before = structuredClone([s.accounts, s.moves]);
    recordSettle(s, "g", { from: "a", to: "me", c: 3000 });
    removePayment(s, "g", s.groups[0]?.payments[0]?.id ?? "");
    expect(s.groups[0]?.payments).toEqual([]);
    removeExpense(s, "g", "e");
    removeGroup(s, "g");
    expect(s.groups).toEqual([]);
    expect([s.accounts, s.moves]).toEqual(before);
  });
});
