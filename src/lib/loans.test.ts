import { describe, expect, it } from "vitest";

import {
  addPeriods,
  historyProblem,
  loanState,
  maxPayment,
  owedNow,
  termsProblem,
  yearInterest,
} from "@/lib/loans";
import type { Loan, LoanEntry, LoanEntryKind, Terms } from "@/lib/model";

const M = 1_000_000;

const entry = (id: string, date: string, kind: LoanEntryKind, amount: number): LoanEntry => ({
  id,
  date,
  kind,
  amount,
  notes: "",
});

const loan = (terms: Terms, entries: LoanEntry[], over: Partial<Loan> = {}): Loan => ({
  id: "l",
  kind: "lent",
  person: "Minh",
  currency: "VND",
  account: "Cash",
  start: "2026-01-01",
  notes: "",
  updated: "2026-01-01",
  terms,
  entries,
  ...over,
});

const rate = (r: number, more: Partial<Terms> = {}): Terms => ({
  earn: "rate",
  rate: r,
  payback: "whenever",
  ...more,
});

describe("yearInterest", () => {
  it("is base × rate × days / 365, rounded half up", () => {
    expect(yearInterest(20 * M, 12, 181)).toBe(1_190_137);
    expect(yearInterest(1, 50, 365)).toBe(1);
    expect(yearInterest(0, 12, 100)).toBe(0);
  });
});

describe("example 1: whenever at 12%", () => {
  const l = loan(rate(12), [
    entry("a", "2026-01-01", "lend", 20 * M),
    entry("r", "2026-07-01", "repay", 5 * M),
  ]);

  it("pays interest first, then base", () => {
    const st = loanState(l, "2026-07-01");
    expect(st.splits.r).toEqual({ interest: 1_190_137, fees: 0, base: 3_809_863 });
    expect(st.paidInterest).toBe(1_190_137);
    expect(st.paidBase).toBe(3_809_863);
  });

  it("accrues on the new base to the year end", () => {
    const st = loanState(l, "2026-12-31");
    expect(st.base).toBe(16_190_137);
    expect(st.interest).toBe(974_070);
    expect(st.lent).toBe(20 * M);
    expect(st.schedule).toEqual([]);
    expect(st.paidOff).toBe(false);
  });

  it("gives the same numbers for borrowed and invested", () => {
    const lent = loanState(l, "2026-12-31");
    expect(loanState({ ...l, kind: "borrowed" }, "2026-12-31")).toEqual(lent);
    expect(loanState({ ...l, kind: "invested" }, "2026-12-31")).toEqual(lent);
  });

  it("ignores entries dated after asOf", () => {
    const st = loanState(l, "2026-06-30");
    expect(st.splits.r).toBeUndefined();
    expect(st.base).toBe(20 * M);
  });
});

describe("example 2: compounding yearly", () => {
  const l = loan(rate(10, { compound: "year" }), [entry("a", "2026-01-01", "lend", 20 * M)]);

  it("adds a year's interest to the base on the anniversary", () => {
    const st = loanState(l, "2027-01-01");
    expect(st.base).toBe(22 * M);
    expect(st.interest).toBe(0);
  });

  it("earns interest on interest the next year", () => {
    expect(loanState(l, "2028-01-01").base).toBe(24_200_000);
  });

  it("counts interest paid on the anniversary as interest", () => {
    const paid = loan(l.terms, [...l.entries, entry("r", "2027-01-01", "repay", 2 * M)]);
    const st = loanState(paid, "2027-01-01");
    expect(st.splits.r).toEqual({ interest: 2 * M, fees: 0, base: 0 });
    expect(st.base).toBe(20 * M);
  });
});

describe("example 4: fixed total up front", () => {
  const terms: Terms = { earn: "total", total: 22 * M, payback: "whenever" };

  it("owes the difference from day one", () => {
    const st = loanState(loan(terms, [entry("a", "2026-01-01", "lend", 20 * M)]), "2026-01-01");
    expect(st.interest).toBe(2 * M);
    expect(owedNow(st)).toBe(22 * M);
  });

  it("keeps the total when more is lent", () => {
    const l = loan(terms, [
      entry("a", "2026-01-01", "lend", 20 * M),
      entry("b", "2026-03-01", "lend", 5 * M),
    ]);
    const st = loanState(l, "2026-12-31");
    expect(st.interest).toBe(2 * M);
    expect(owedNow(st)).toBe(27 * M);
  });

  it("works in minor units for a currency with cents", () => {
    const eur = loan({ earn: "total", total: 110, payback: "whenever" }, [
      entry("a", "2026-01-01", "lend", 100),
    ]);
    const st = loanState({ ...eur, currency: "EUR" }, "2026-01-01");
    expect(st.base).toBe(10_000);
    expect(st.interest).toBe(1_000);
  });
});

describe("due date", () => {
  const l = loan(rate(10, { payback: "due", due: "2026-07-01" }), [
    entry("a", "2026-01-01", "lend", 10 * M),
  ]);
  const atDue = 10 * M + yearInterest(10 * M, 10, 181);

  it("is not overdue before the date", () => {
    const st = loanState(l, "2026-04-01");
    expect(st.overdueCount).toBe(0);
    expect(st.overdue).toBe(0);
    expect(st.next).toEqual({
      date: "2026-07-01",
      interest: yearInterest(10 * M, 10, 181),
      base: 10 * M,
      paid: 0,
    });
  });

  it("is not overdue on the date itself", () => {
    expect(loanState(l, "2026-07-01").overdueCount).toBe(0);
  });

  it("is overdue by what was owed on the date", () => {
    const st = loanState(l, "2026-07-02");
    expect(st.overdue).toBe(atDue);
    expect(st.overdueCount).toBe(1);
    expect(st.next).toBeNull();
    expect(st.interest).toBe(yearInterest(10 * M, 10, 182));
  });

  it("counts payments after the date against the overdue amount", () => {
    const part = loan(l.terms, [...l.entries, entry("r", "2026-08-01", "repay", 1 * M)]);
    expect(loanState(part, "2026-09-01").overdue).toBe(atDue - 1 * M);
    const all = loan(l.terms, [...l.entries, entry("r", "2026-08-01", "repay", 11 * M)]);
    const st = loanState(all, "2026-09-01");
    expect(st.overdue).toBe(0);
    expect(st.overdueCount).toBe(0);
  });
});

describe("charges", () => {
  it("pays due interest, then charges, then base", () => {
    const l = loan({ earn: "total", total: 1100, payback: "whenever" }, [
      entry("a", "2026-01-01", "lend", 1000),
      entry("c", "2026-02-01", "charge", 50),
      entry("r", "2026-03-01", "repay", 120),
    ]);
    const st = loanState(l, "2026-03-01");
    expect(st.splits.r).toEqual({ interest: 100, fees: 20, base: 0 });
    expect(st.fees).toBe(30);
    expect(st.paidFees).toBe(20);
    expect(st.base).toBe(1000);
  });

  it("applies a charge before a repay on the same date", () => {
    const l = loan({ earn: "none", payback: "whenever" }, [
      entry("r", "2026-02-01", "repay", 100),
      entry("c", "2026-02-01", "charge", 50),
      entry("a", "2026-01-01", "lend", 1000),
    ]);
    const st = loanState(l, "2026-02-01");
    expect(st.splits.r).toEqual({ interest: 0, fees: 50, base: 50 });
    expect(st.fees).toBe(0);
  });

  it("lets a same-day repay of maxPayment pay off a charged loan", () => {
    const base = loan({ earn: "none", payback: "whenever" }, [
      entry("a", "2026-01-01", "lend", 1000),
      entry("c", "2026-03-01", "charge", 50),
    ]);
    const max = maxPayment(base, "2026-03-01");
    expect(max).toBe(1050);
    const l = loan(base.terms, [...base.entries, entry("r", "2026-03-01", "repay", max)]);
    expect(historyProblem(l)).toBe("");
    expect(loanState(l, "2026-03-01").paidOff).toBe(true);
  });
});

describe("lend more", () => {
  it("accrues from its own date", () => {
    const l = loan(rate(12), [
      entry("a", "2026-01-01", "lend", 10 * M),
      entry("b", "2026-07-02", "lend", 10 * M),
    ]);
    const st = loanState(l, "2026-12-31");
    expect(st.interest).toBe(yearInterest(10 * M, 12, 364) + yearInterest(10 * M, 12, 182));
    expect(st.lent).toBe(20 * M);
  });
});

describe("paid off", () => {
  it("is reached by repaying exactly what is owed", () => {
    const base = loan(rate(12), [entry("a", "2026-01-01", "lend", 20 * M)]);
    const owed = owedNow(loanState(base, "2026-07-01"));
    const l = loan(base.terms, [...base.entries, entry("r", "2026-07-01", "repay", owed)]);
    const st = loanState(l, "2026-07-01");
    expect(st.paidOff).toBe(true);
    expect([st.base, st.interest, st.fees]).toEqual([0, 0, 0]);
    expect(loanState(l, "2027-07-01").interest).toBe(0);
  });

  it("is not reached with nothing lent", () => {
    expect(loanState(loan(rate(12), []), "2026-07-01").paidOff).toBe(false);
  });
});

describe("maxPayment and historyProblem", () => {
  const l = loan(rate(12), [
    entry("a", "2026-01-01", "lend", 20 * M),
    entry("r", "2026-07-01", "repay", 5 * M),
  ]);

  it("is what is owed on that date", () => {
    expect(maxPayment(l, "2026-12-31")).toBe(owedNow(loanState(l, "2026-12-31")));
  });

  it("leaves out the entry being edited", () => {
    expect(maxPayment(l, "2026-07-01", "r")).toBe(20 * M + 1_190_137);
  });

  it("is empty for a history that never overpays", () => {
    expect(historyProblem(l)).toBe("");
  });

  it("names the overpay when a lend under a later repay is deleted", () => {
    const full = loan({ earn: "none", payback: "whenever" }, [
      entry("a", "2026-01-01", "lend", 10 * M),
      entry("b", "2026-03-01", "lend", 5 * M),
      entry("r", "2026-06-01", "repay", 14 * M),
    ]);
    expect(historyProblem(full)).toBe("");
    const cut = { ...full, entries: full.entries.filter((e) => e.id !== "b") };
    const msg = historyProblem(cut);
    expect(msg).toContain("2026-06-01");
    expect(msg).toContain("4,000,000");
  });
});

describe("entry order", () => {
  it("gives the same state whatever order entries are stored in", () => {
    const entries = [
      entry("a", "2026-01-01", "lend", 20 * M),
      entry("c", "2026-03-01", "charge", 100_000),
      entry("r", "2026-07-01", "repay", 5 * M),
      entry("b", "2026-09-01", "lend", 3 * M),
    ];
    const terms = rate(12, { compound: "quarter" });
    const forward = loanState(loan(terms, entries), "2027-03-01");
    expect(loanState(loan(terms, [...entries].reverse()), "2027-03-01")).toEqual(forward);
  });
});

describe("termsProblem", () => {
  const check = (terms: unknown, firstLend = 20 * M, start = "2026-01-01") =>
    termsProblem({ kind: "lent", start, terms: terms as Terms }, firstLend);

  it.each([
    ["rate 0", rate(0)],
    ["blank rate", { earn: "rate", payback: "whenever" }],
    ["negative rate", rate(-1)],
    ["due without a date", rate(10, { payback: "due" })],
    ["due before start", rate(10, { payback: "due", due: "2025-12-31" })],
    ["total below the first lend", { earn: "total", total: 19 * M, payback: "whenever" }],
    ["compound with period", rate(10, { payback: "period", period: "month", compound: "year" })],
    [
      "compound with equal",
      rate(10, { payback: "equal", period: "month", term: 12, compound: "year" }),
    ],
    ["compound without a rate", { earn: "none", payback: "whenever", compound: "year" }],
    ["fixed with whenever", { earn: "fixed", fixed: 1 * M, payback: "whenever" }],
    ["fixed with due", { earn: "fixed", fixed: 1 * M, payback: "due", due: "2026-12-01" }],
    ["fixed with equal", { earn: "fixed", fixed: 1 * M, payback: "equal", term: 12 }],
    ["total with period", { earn: "total", total: 22 * M, payback: "period", period: "month" }],
    ["term 0", rate(10, { payback: "equal", period: "month", term: 0 })],
    ["equal without a period", rate(10, { payback: "equal", term: 12 })],
    ["terms an array", []],
    ["terms null", null],
    ["unknown earn", { earn: "bonus", payback: "whenever" }],
    ["unknown payback", { earn: "none", payback: "later" }],
  ])("refuses %s", (_name, terms) => {
    expect(check(terms)).not.toBe("");
  });

  it.each([
    ["none, whenever", { earn: "none", payback: "whenever" }],
    ["none, due", { earn: "none", payback: "due", due: "2026-12-01" }],
    ["rate, period", rate(12, { payback: "period", period: "month" })],
    ["rate, equal", rate(12, { payback: "equal", period: "month", term: 12, style: "flat" })],
    ["rate, due", rate(12, { payback: "due", due: "2026-12-01" })],
    ["rate, whenever", rate(12)],
    ["rate, whenever, compound", rate(12, { compound: "month" })],
    ["rate, due, compound", rate(12, { payback: "due", due: "2027-12-01", compound: "year" })],
    ["fixed, period", { earn: "fixed", fixed: 1 * M, payback: "period", period: "month" }],
    ["total, due", { earn: "total", total: 22 * M, payback: "due", due: "2026-12-01" }],
    ["total, whenever", { earn: "total", total: 22 * M, payback: "whenever" }],
    ["total, equal", { earn: "total", total: 22 * M, payback: "equal", period: "month", term: 12 }],
    ["total equal to the first lend", { earn: "total", total: 20 * M, payback: "whenever" }],
  ])("allows %s", (_name, terms) => {
    expect(check(terms)).toBe("");
  });
});

describe("addPeriods", () => {
  it("anchors to the start day, clamped to the month's last day", () => {
    expect(addPeriods("2026-01-31", "month", 1)).toBe("2026-02-28");
    expect(addPeriods("2026-01-31", "month", 2)).toBe("2026-03-31");
    expect(addPeriods("2026-01-31", "month", 3)).toBe("2026-04-30");
    expect(addPeriods("2028-01-31", "month", 1)).toBe("2028-02-29");
  });

  it("steps by quarter, half and year", () => {
    expect(addPeriods("2026-03-15", "quarter", 1)).toBe("2026-06-15");
    expect(addPeriods("2026-11-30", "half", 1)).toBe("2027-05-30");
    expect(addPeriods("2028-02-29", "year", 1)).toBe("2029-02-28");
    expect(addPeriods("2026-01-01", "month", 0)).toBe("2026-01-01");
  });
});
