import { describe, expect, it } from "vitest";

import { amountResult, amountText, crossAmount } from "@/lib/money-draft";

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

describe("an amount in the record's own currency", () => {
  const orig = { cur: "USD", amount: 100, rate: 0.9 } as const;

  it("opens as its formula, or as kept when that described another currency", () => {
    expect(amountText(undefined)).toBe("");
    expect(amountText({ amount: 12 })).toBe("12");
    expect(amountText({ amount: 12, expr: { amount: "4*3" } })).toBe("4*3");
    expect(amountText({ amount: 90, orig, expr: { amount: "50+50" } })).toBe("90");
  });

  it("says what is wrong with it", () => {
    expect(amountResult("5+", "EUR").problem).toBe(
      "The amount can't be worked out — fix the formula.",
    );
    expect(amountResult("", "EUR").problem).toBe("Enter an amount above zero.");
    expect(amountResult("0.4", "JPY").problem).toBe("The amount rounds to zero in JPY.");
  });

  it("keeps what was entered only while the amount is the same", () => {
    const was = { amount: 90, orig, expr: { amount: "50+50" } };
    expect(amountResult("90.00", "EUR", was)).toEqual({
      problem: "",
      amount: 90,
      orig,
      expr: "50+50",
    });
    expect(amountResult("91", "EUR", was)).toMatchObject({ amount: 91, orig: null, expr: "" });
  });
});
