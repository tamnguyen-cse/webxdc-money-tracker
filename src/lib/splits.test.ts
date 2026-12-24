import { describe, expect, it } from "vitest";

import { account, expense, group, move, state } from "@/lib/fixtures";
import type { Group } from "@/lib/model";
import {
  allSettled,
  allocate,
  balances,
  chooseCover,
  coveredSplits,
  myParts,
  myShare,
  recordSettle,
  removeExpense,
  removeGroup,
  removePayment,
  settleUp,
  shareCents,
} from "@/lib/splits";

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

const trip = (over: Partial<Group> = {}) =>
  group({
    expenses: [
      expense({ id: "food", payer: "a", amount: 240, category: "Food" }),
      expense({ id: "bus", payer: "a", amount: 160, category: "Transport" }),
    ],
    ...over,
  });
const paid = [{ id: "p", date: "2026-12-02", from: "me", to: "a", amount: 200 }];

describe("your share and the covering account", () => {
  it("adds up your share by category, whoever paid", () => {
    expect(myParts(trip())).toEqual([
      { category: "Food", c: 12000 },
      { category: "Transport", c: 8000 },
    ]);
    expect(myShare(trip())).toBe(20000);
    const theirs = expense({ id: "x", amount: 9, parts: { a: 1 } });
    expect(myParts(group({ expenses: [theirs] }))).toEqual([]);
  });

  it("shares out a total without losing a unit", () => {
    expect(allocate(23001, [12000, 8000])).toEqual([13801, 9200]);
    expect(allocate(611, [333, 667])).toEqual([203, 408]);
    expect(allocate(5, [])).toEqual([]);
  });

  it("is settled only when every balance is zero", () => {
    expect([allSettled(trip()), allSettled(trip({ payments: paid })), allSettled(group())]).toEqual(
      [false, true, true],
    );
    const gone = expense({ id: "x", amount: 9, mode: "exact", parts: { gone: 9 } });
    expect(allSettled(group({ expenses: [gone] }))).toBe(false);
  });

  it("changes nothing in a completed split", () => {
    const s = state({ groups: [trip({ payments: paid, completed: "2026-12-20" })] });
    const before = structuredClone(s);
    recordSettle(s, "g", { from: "me", to: "a", c: 100 });
    removePayment(s, "g", "p");
    removeExpense(s, "g", "food");
    chooseCover(s, "g", "bank");
    expect(s).toEqual(before);
  });

  it("chooses, changes and clears the covering account", () => {
    const s = state({ groups: [trip()] });
    chooseCover(s, "g", "bank");
    expect(coveredSplits(s, "bank").map((g) => g.id)).toEqual(["g"]);
    chooseCover(s, "g", "");
    expect(s.groups[0]).not.toHaveProperty("account");
  });
});
