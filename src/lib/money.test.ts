import { describe, expect, it } from "vitest";

import { moneyDraft, moneyResult } from "@/lib/money-draft";
import {
  type Cur,
  calc,
  calcClean,
  convertMinor,
  curLabel,
  fxRate,
  minor,
  money,
  readCalc,
  unitOf,
} from "@/lib/money";

describe("calc", () => {
  it("works out sums, products and parentheses", () => {
    expect(calc("8+2")).toBe(10);
    expect(calc("7*3")).toBe(21);
    expect(calc("2*(3+4)")).toBe(14);
    expect(calc("-3+5")).toBe(2);
    expect(calc("0.1+0.2")).toBe(0.3);
    expect(calc("12,5")).toBe(12.5);
  });

  it("returns NaN for anything malformed", () => {
    for (const bad of ["", "8+", "()", "1/0", "2**3", "4//2", "(1+2"]) {
      expect(calc(bad)).toBeNaN();
    }
  });

  it("cleans letters from the phone keyboard", () => {
    expect(calcClean("7x3")).toBe("7*3");
    expect(calcClean("8÷2abc")).toBe("8/2");
  });

  it("keeps the formula only when it has an operator", () => {
    expect(readCalc("12")).toEqual({ n: 12, expr: "" });
    expect(readCalc("8+2")).toEqual({ n: 10, expr: "8+2" });
    expect(readCalc("-5").expr).toBe("");
  });
});

describe("currency", () => {
  it("knows the minor unit", () => {
    expect(unitOf("EUR")).toBe(100);
    expect(unitOf("JPY")).toBe(1);
    expect(unitOf("VND")).toBe(1);
    expect(minor(12.345, "EUR")).toBe(1235);
  });

  it("formats with a real minus sign", () => {
    expect(money(12.5, "EUR")).toBe("€12.50");
    expect(money(-3, "USD")).toBe("−$3.00");
  });

  it("converts through euro rates, NaN without one", () => {
    const rates = { USD: 1.2, JPY: 160 };
    expect(fxRate(rates, "USD", "JPY")).toBeCloseTo(133.333, 2);
    expect(fxRate(rates, "EUR", "EUR")).toBe(1);
    expect(fxRate(rates, "GBP", "EUR")).toBeNaN();
    expect(fxRate(null, "USD", "EUR")).toBeNaN();
    expect(convertMinor(rates, 1000, "EUR", "USD")).toBe(1200);
  });
});

describe("moneyResult", () => {
  it("keeps the typed amount and the rate for another currency", () => {
    const d = { ...moneyDraft(null, "EUR", { USD: 1.25 }), text: "50", inCur: "USD" as const };
    const r = moneyResult({ ...d, rate: "0.8", rateSet: true }, "EUR");
    expect(r).toEqual({
      problem: "",
      amount: 40,
      orig: { cur: "USD", amount: 50, rate: 0.8 },
      expr: "",
    });
  });

  it("names each problem", () => {
    const d = moneyDraft(null, "EUR", null);
    expect(moneyResult({ ...d, text: "8+" }, "EUR").problem).toMatch("formula");
    expect(moneyResult({ ...d, text: "" }, "EUR").problem).toMatch("above zero");
    expect(moneyResult({ ...d, text: "5", inCur: "USD" }, "EUR").problem).toMatch("no USD → EUR");
    expect(moneyResult({ ...d, text: "0.001" }, "EUR").problem).toMatch("rounds to zero");
  });

  it("starts an editor from a record's formula and original amount", () => {
    const d = moneyDraft(
      { amount: 40, orig: { cur: "USD", amount: 50, rate: 0.8 }, expr: { amount: "20+30" } },
      "EUR",
      null,
    );
    expect(d).toEqual({ text: "20+30", inCur: "USD", rate: "0.8", rateSet: true });
  });
});

describe("a currency code it does not know", () => {
  it("shows and leaves unconverted a currency it does not know", () => {
    const sek = "SEK" as Cur;
    expect(money(12.5, sek)).toContain("12.50");
    expect(convertMinor({ USD: 2 }, 100, sek, "EUR")).toBeNaN();
    expect([curLabel("EUR"), curLabel(sek)]).toEqual(["EUR · Euro", "SEK"]);
  });
});
