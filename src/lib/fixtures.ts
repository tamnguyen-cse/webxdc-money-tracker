/** Builders for tests. */

import type { Account, AppState, Move } from "@/lib/model";

export const account = (over: Partial<Account> & { id: string }): Account => ({
  type: "current",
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

export const state = (over: Partial<AppState> = {}): AppState => ({
  transactions: [],
  groups: [],
  loans: [],
  accounts: [],
  moves: [],
  settings: { currency: "EUR", categories: [], accounts: [] },
  ...over,
});
