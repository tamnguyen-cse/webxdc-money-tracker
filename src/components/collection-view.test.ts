import { expect, it } from "vitest";

import { collectionFigure, collectionLine } from "@/components/collection-view";
import type { CollectionState } from "@/lib/collections";

const st: CollectionState = {
  owned: 2,
  sold: 2,
  lost: 0,
  spent: 438000,
  shared: 18000,
  gotBack: 150000,
  stillOwned: 295000,
  gain: 25000,
  endedCost: 125000,
  ifAllSold: 22000,
  result: null,
  unpriced: 0,
  missing: 0,
};

it("shows what the ended assets made, or what was spent before any ended", () => {
  expect(collectionFigure(st, "EUR")).toBe("+€250.00 on sold");
  expect(collectionFigure({ ...st, gain: null }, "EUR")).toBe("€4,380.00 spent");
  expect(collectionFigure({ ...st, lost: 1, gain: 0 }, "EUR")).toBe("€0.00 on sold or lost");
});

it("counts the assets by what became of them", () => {
  expect(collectionLine({ ...st, owned: 5, sold: 3, lost: 0 })).toBe("5 owned · 3 sold");
  expect(collectionLine({ ...st, owned: 0, sold: 3, lost: 1 })).toBe("3 sold · 1 lost");
  expect(collectionLine({ ...st, owned: 0, sold: 0, lost: 0 })).toBe("No assets yet");
  expect(collectionLine({ ...st, owned: 1, sold: 0, missing: 1 })).toBe("1 owned · 1 left out");
});
