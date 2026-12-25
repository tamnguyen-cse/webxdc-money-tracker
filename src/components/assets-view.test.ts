import { expect, it } from "vitest";

import { assetSummary } from "@/components/assets-view";

it("counts the assets, with the prices that had no rate before the archived ones", () => {
  expect(assetSummary({ count: 0, archived: 0, missing: 0 })).toBe("Things you own");
  expect(assetSummary({ count: 3, archived: 1, missing: 2 })).toBe(
    "3 assets · 2 prices have no rate · 1 archived",
  );
  expect(assetSummary({ count: 1, archived: 0, missing: 1 })).toBe("1 asset · 1 price has no rate");
});
