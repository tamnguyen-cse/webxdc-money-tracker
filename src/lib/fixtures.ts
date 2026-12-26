/** Builders for tests. */

import type { Account, AppState, Expense, Group, Move, Repeat } from "@/lib/model";

export const account = (over: Partial<Account> & { id: string }): Account => ({
  type: "wallet",
  name: over.id,
  color: "gray",
  currency: "EUR",
  purpose: "",
  updated: "2026-12-01",
  ...over,
});

export const move = (over: Partial<Move> & { id: string }): Move => ({
  kind: "spend",
  amount: 1,
  date: "2026-12-01",
  name: "",
  notes: "",
  updated: "2026-12-01",
  ...over,
});

/** A monthly item from the 1st of December 2026, which was its first occurrence. */
export const repeat = (over: Partial<Repeat> & { id: string }): Repeat => ({
  kind: "spend",
  name: over.id,
  notes: "",
  from: "bank",
  amount: 10,
  every: "month",
  start: "2026-12-01",
  next: "2027-01-01",
  updated: "2026-12-01",
  ...over,
});

export const state = (over: Partial<AppState> = {}): AppState => ({
  groups: [],
  accounts: [],
  moves: [],
  repeats: [],
  settings: { currency: "EUR", categories: [] },
  ...over,
});

export const group = (over: Partial<Group> = {}): Group => ({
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

export const expense = (over: Partial<Expense> & { id: string }): Expense => ({
  title: over.id,
  amount: 1,
  date: "2026-12-01",
  payer: "me",
  category: "",
  mode: "even",
  parts: { me: 1, a: 1 },
  notes: "",
  ...over,
});
