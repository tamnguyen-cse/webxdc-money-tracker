import { expect, it } from "vitest";

import { collectionFigure, collectionLine, leftOutLines } from "@/components/collection-view";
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
  foreign: 0,
  unarrived: 0,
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
  expect(collectionLine({ ...st, owned: 1, sold: 0, foreign: 1 })).toBe("1 owned · 1 left out");
});

it("says how many assets its figures leave out, and why", () => {
  expect(leftOutLines(st, "EUR")).toEqual([]);
  expect(leftOutLines({ ...st, foreign: 1, unarrived: 2 }, "EUR")).toEqual([
    "1 asset is left out of these figures: it is not in EUR.",
    "2 assets are left out of these figures: their buys have not arrived yet.",
  ]);
  expect(leftOutLines({ ...st, unpriced: 2 }, "EUR")).toEqual([
    "The estimate leaves out 2 assets with no market price.",
  ]);
  expect(leftOutLines({ ...st, unpriced: 2, ifAllSold: null }, "EUR")).toEqual([]);
});
