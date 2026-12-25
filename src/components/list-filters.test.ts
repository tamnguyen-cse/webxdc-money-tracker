import { describe, expect, it } from "vitest";

import { BY_NAME_SORT, emptyText } from "@/components/list-filters";

describe("emptyText", () => {
  const none = { query: "", filtered: false, shelf: false };

  it("words each reason a list is empty, the search first", () => {
    expect(emptyText("loans", none)).toBe("No loans yet. Add one with +.");
    expect(emptyText("loans", { ...none, query: " ann ", filtered: true })).toBe(
      "No loans match “ann”.",
    );
    expect(emptyText("loans", { ...none, filtered: true })).toBe("No loans match these filters.");
    expect(emptyText("loans", { ...none, shelf: true })).toBe("Nothing archived.");
  });
});

it("orders the last changed first, then by name", () => {
  const rows = [
    { name: "B", updated: "2026-12-01" },
    { name: "A", updated: "2026-12-01" },
    { name: "C", updated: "2026-12-05" },
  ];
  expect([...rows].sort(BY_NAME_SORT.recent).map((r) => r.name)).toEqual(["C", "A", "B"]);
  expect([...rows].sort(BY_NAME_SORT.name).map((r) => r.name)).toEqual(["A", "B", "C"]);
});
