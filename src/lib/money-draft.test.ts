import { describe, expect, it } from "vitest";

import { crossAmount } from "@/lib/money-draft";

describe("crossAmount", () => {
  it("converts to the other side's currency, or says it cannot", () => {
    expect(crossAmount(80, "EUR", "USD", { USD: 1.25 })).toBe(100);
    expect(crossAmount(1, "EUR", "JPY", { JPY: 160.4 })).toBe(160);
    expect(crossAmount(80, "EUR", "USD", null)).toBeNaN();
    expect(crossAmount(80, "EUR", "EUR", null)).toBe(80);
  });

  it("passes on an amount that is not known yet, never as zero", () => {
    expect(crossAmount(NaN, "EUR", "USD", { USD: 1.25 })).toBeNaN();
  });
});
