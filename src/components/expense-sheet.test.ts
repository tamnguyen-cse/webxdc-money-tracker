import { describe, expect, it } from "vitest";

import { expDraft } from "@/components/expense-sheet";
import type { Group } from "@/lib/model";

const group: Group = {
  id: "g",
  name: "Trip",
  notes: "",
  currency: "EUR",
  people: [{ id: "me", name: "You" }],
  expenses: [],
  payments: [],
  updated: "2026-12-01",
};

describe("a new split expense", () => {
  it("starts with no category", () => {
    expect(expDraft(group, undefined, null).category).toBe("");
  });
});
