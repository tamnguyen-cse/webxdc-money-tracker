import { describe, expect, it } from "vitest";

import {
  addPeriods,
  dueSoon,
  historyProblem,
  loanSplits,
  loanState,
  maxPayment,
  owedNow,
  reminderText,
  termsProblem,
  yearInterest,
} from "@/lib/loans";
import { loanTotals } from "@/lib/ledger";
import type { AppState, Loan, LoanEntry, LoanEntryKind, Terms } from "@/lib/model";
import { moneyMinor } from "@/lib/money";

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

describe("compounding, then repaid", () => {
  const eur = { currency: "EUR" } as const;
  const l = loan(
    rate(12, { compound: "month" }),
    [entry("a", "2026-01-01", "lend", 1000), entry("r", "2026-03-01", "repay", 100)],
    eur,
  );

  it("books interest that joined the base as interest when repaid", () => {
    const st = loanState(l, "2026-03-01");
    expect(st.splits.r).toEqual({ interest: 1019 + 930, fees: 0, base: 10_000 - 1019 - 930 });
    expect(st.paidInterest).toBe(1949);
    expect(st.paidBase).toBe(8051);
  });

  it("still shows the base with the interest that joined it", () => {
    const before = loanState(loan(l.terms, l.entries.slice(0, 1), eur), "2026-03-01");
    expect(before.base).toBe(100_000 + 1019 + 930);
    expect(loanState(l, "2026-03-01").base).toBe(100_000 - 8051);
  });

  it("pays base only once the interest that joined it is paid", () => {
    const st = loanState(
      loan(l.terms, [l.entries[0]!, entry("r", "2026-03-01", "repay", 10)], eur),
      "2026-03-01",
    );
    expect(st.splits.r).toEqual({ interest: 1000, fees: 0, base: 0 });
  });
});

describe("loanSplits", () => {
  const far = "2100-12-31";
  const deals = {
    period: loan(monthly(), [
      entry("a", "2026-01-01", "lend", 20 * M),
      entry("r", "2026-03-10", "repay", 5 * M),
    ]),
    compounding: loan(rate(12, { compound: "month" }), [
      entry("a", "2026-01-01", "lend", 20 * M),
      entry("r", "2026-05-01", "repay", 5 * M),
    ]),
  };

  it.each(Object.entries(deals))("matches a far-off walk on a %s deal", (_, l) => {
    expect(loanSplits(l)).toEqual(loanState(l, far).splits);
  });

  it.each(Object.entries(deals))("is fast and finite on a %s deal", (_, l) => {
    const t0 = performance.now();
    const splits = loanSplits(l);
    expect(performance.now() - t0).toBeLessThan(50);
    for (const s of Object.values(splits)) {
      for (const v of Object.values(s)) expect(Number.isFinite(v)).toBe(true);
    }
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

const monthly = (more: Partial<Terms> = {}): Terms =>
  rate(12, { payback: "period", period: "month", ...more });
const equal = (more: Partial<Terms> = {}): Terms =>
  rate(12, { payback: "equal", period: "month", term: 12, ...more });
const unpaid = (i: { interest: number; base: number; paid: number }): number =>
  i.interest + i.base - i.paid;
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

describe("example 3: interest each month", () => {
  const l = loan(monthly(), [entry("a", "2026-01-01", "lend", 20 * M)]);

  it("falls due by period, not by days, February too", () => {
    const st = loanState(l, "2026-06-01");
    expect(st.schedule.slice(0, 3)).toEqual([
      { date: "2026-02-01", interest: 200_000, base: 0, paid: 0 },
      { date: "2026-03-01", interest: 200_000, base: 0, paid: 0 },
      { date: "2026-04-01", interest: 200_000, base: 0, paid: 0 },
    ]);
  });

  it("counts unpaid instalments as overdue and shows the next one", () => {
    const st = loanState(l, "2026-03-15");
    expect(st.overdueCount).toBe(2);
    expect(st.overdue).toBe(400_000);
    expect(st.interest).toBe(400_000);
    expect(st.base).toBe(20 * M);
    expect(st.next?.date).toBe("2026-04-01");
    expect(st.next?.interest).toBe(200_000);
  });

  it("is due, not overdue, on the instalment's own date", () => {
    const st = loanState(l, "2026-02-01");
    expect(st.overdueCount).toBe(0);
    expect(st.next?.date).toBe("2026-02-01");
    expect(st.interest).toBe(200_000);
  });

  it("pays due interest oldest first, then base", () => {
    const paid = loan(l.terms, [...l.entries, entry("r", "2026-03-15", "repay", 1 * M)]);
    const st = loanState(paid, "2026-03-15");
    expect(st.splits.r).toEqual({ interest: 400_000, fees: 0, base: 600_000 });
    expect(st.overdueCount).toBe(0);
    expect(st.base).toBe(19_400_000);
  });

  it("charges less interest after base is repaid mid-period", () => {
    const paid = loan(l.terms, [...l.entries, entry("r", "2026-02-15", "repay", 10_200_000)]);
    const march = loanState(paid, "2026-04-01").schedule.find((i) => i.date === "2026-03-01");
    expect(march?.interest).toBe(Math.round(((20 * M * 14 + 10 * M * 14) * 0.01) / 28));
  });

  it("is paid off once base and due interest are repaid", () => {
    const paid = loan(l.terms, [...l.entries, entry("r", "2026-02-01", "repay", 20_200_000)]);
    const st = loanState(paid, "2026-02-01");
    expect(st.paidOff).toBe(true);
    expect(st.next).toBeNull();
    expect(maxPayment(l, "2026-02-01")).toBe(20_200_000);
    expect(historyProblem(paid)).toBe("");
  });

  it("returns the base on the last instalment when a term is given", () => {
    const st = loanState(loan(monthly({ term: 3 }), l.entries), "2026-04-02");
    expect(st.schedule).toEqual([
      { date: "2026-02-01", interest: 200_000, base: 0, paid: 0 },
      { date: "2026-03-01", interest: 200_000, base: 0, paid: 0 },
      { date: "2026-04-01", interest: 200_000, base: 20 * M, paid: 0 },
    ]);
    expect(st.overdue).toBe(20_600_000);
    expect(st.overdueCount).toBe(3);
    expect(st.next).toBeNull();
  });

  it("gives the same state whatever order entries are stored in", () => {
    const entries = [
      entry("a", "2026-01-01", "lend", 20 * M),
      entry("c", "2026-02-10", "charge", 50_000),
      entry("r", "2026-03-01", "repay", 1 * M),
      entry("b", "2026-03-20", "lend", 5 * M),
    ];
    const forward = loanState(loan(monthly(), entries), "2026-06-01");
    expect(loanState(loan(monthly(), [...entries].reverse()), "2026-06-01")).toEqual(forward);
  });
});

describe("period, lend more mid-period", () => {
  it("prorates the instalment by days within the period", () => {
    const l = loan(monthly(), [
      entry("a", "2026-01-01", "lend", 10 * M),
      entry("b", "2026-01-16", "lend", 10 * M),
    ]);
    const st = loanState(l, "2026-03-01");
    expect(st.schedule[0]).toEqual({
      date: "2026-02-01",
      interest: Math.round(100_000 + (100_000 * 16) / 31),
      base: 0,
      paid: 0,
    });
    expect(st.schedule[1]?.interest).toBe(200_000);
  });
});

describe("fixed per period", () => {
  const terms: Terms = { earn: "fixed", fixed: 1 * M, payback: "period", period: "month" };
  const invested = { kind: "invested" as const };

  it("earns the fixed amount every period", () => {
    const l = loan(terms, [entry("a", "2026-01-01", "lend", 50 * M)], invested);
    const st = loanState(l, "2026-05-01");
    expect(st.schedule.map((i) => i.interest)).toEqual([1 * M, 1 * M, 1 * M, 1 * M, 1 * M]);
  });

  it("keeps the fixed amount when more is put in", () => {
    const l = loan(
      terms,
      [entry("a", "2026-01-01", "lend", 50 * M), entry("b", "2026-02-10", "lend", 20 * M)],
      invested,
    );
    const st = loanState(l, "2026-05-01");
    expect(st.schedule.map((i) => i.interest)).toEqual([1 * M, 1 * M, 1 * M, 1 * M, 1 * M]);
  });
});

describe("equal flat", () => {
  const l = loan(equal(), [entry("a", "2026-01-01", "lend", 20 * M)]);

  it("splits interest on the starting base and the base equally", () => {
    const { schedule } = loanState(l, "2026-01-01");
    expect(schedule).toHaveLength(12);
    expect(schedule[0]).toEqual({
      date: "2026-02-01",
      interest: 200_000,
      base: 1_666_667,
      paid: 0,
    });
    for (const i of schedule.slice(0, 11)) expect(i.interest + i.base).toBe(1_866_667);
    expect(schedule[11]?.date).toBe("2027-01-01");
    expect(sum(schedule.map((i) => i.interest + i.base))).toBe(22_400_000);
    expect(sum(schedule.map((i) => i.base))).toBe(20 * M);
  });

  it("is flat when no style is given", () => {
    expect(loanState(loan(equal({ style: "flat" }), l.entries), "2026-01-01")).toEqual(
      loanState(l, "2026-01-01"),
    );
  });

  it("counts extra money as paid ahead", () => {
    const ahead = loan(l.terms, [...l.entries, entry("r", "2026-02-01", "repay", 3_733_334)]);
    const st = loanState(ahead, "2026-03-02");
    expect(st.splits.r).toEqual({ interest: 400_000, fees: 0, base: 3_333_334 });
    expect(st.overdueCount).toBe(0);
    expect(st.overdue).toBe(0);
    expect(st.next?.date).toBe("2026-04-01");
  });

  it("leaves the rest of a short payment overdue", () => {
    const short = loan(l.terms, [...l.entries, entry("r", "2026-02-01", "repay", 1 * M)]);
    const st = loanState(short, "2026-02-02");
    expect(st.splits.r).toEqual({ interest: 200_000, fees: 0, base: 800_000 });
    expect(st.overdue).toBe(866_667);
    expect(st.overdueCount).toBe(1);
    expect(st.schedule[0]?.paid).toBe(1 * M);
  });

  it("pays a charge after the instalment's interest, before its base", () => {
    const charged = loan(l.terms, [
      ...l.entries,
      entry("c", "2026-01-20", "charge", 50_000),
      entry("r", "2026-02-01", "repay", 300_000),
    ]);
    const st = loanState(charged, "2026-02-01");
    expect(st.splits.r).toEqual({ interest: 200_000, fees: 50_000, base: 50_000 });
    expect(st.fees).toBe(0);
  });

  it("lets the whole remaining schedule be paid, and no more", () => {
    expect(maxPayment(l, "2026-02-01")).toBe(22_400_000);
    const all = loan(l.terms, [...l.entries, entry("r", "2026-02-01", "repay", 22_400_000)]);
    expect(historyProblem(all)).toBe("");
    const st = loanState(all, "2026-02-01");
    expect(st.paidOff).toBe(true);
    expect(st.next).toBeNull();
    const over = loan(l.terms, [...l.entries, entry("r", "2026-02-01", "repay", 22_400_001)]);
    expect(historyProblem(over)).toContain("2026-02-01");
  });
});

describe("equal declining", () => {
  const l = loan(equal({ style: "declining" }), [entry("a", "2026-01-01", "lend", 20 * M)]);

  it("keeps the payment equal with interest on what is still owed", () => {
    const { schedule } = loanState(l, "2026-01-01");
    expect(schedule).toHaveLength(12);
    expect(schedule[0]).toEqual({
      date: "2026-02-01",
      interest: 200_000,
      base: 1_576_976,
      paid: 0,
    });
    for (const i of schedule.slice(0, 11)) expect(i.interest + i.base).toBe(1_776_976);
    expect(schedule[1]?.interest).toBe(Math.round((20 * M - 1_576_976) * 0.01));
    expect(Math.abs(sum(schedule.map((i) => i.interest + i.base)) - 21_323_709)).toBeLessThan(12);
    expect(sum(schedule.map((i) => i.base))).toBe(20 * M);
  });
});

describe("equal with earn total", () => {
  it("spreads the total evenly", () => {
    const terms: Terms = {
      earn: "total",
      total: 22_800_000,
      payback: "equal",
      period: "month",
      term: 12,
    };
    const st = loanState(loan(terms, [entry("a", "2026-01-01", "lend", 20 * M)]), "2026-01-01");
    for (const i of st.schedule) expect(i.interest + i.base).toBe(1_900_000);
    expect(st.interest).toBe(0);
  });
});

const scheduleTotal = (terms: Terms, start: string) => {
  const l = loan(terms, [entry("a", "2026-01-15", "lend", 1000)], { start });
  return sum(loanState(l, "2026-01-15").schedule.map((i) => i.interest + i.base));
};

describe("equal, first lend after start", () => {
  const total: Terms = { earn: "total", total: 1200, payback: "equal", period: "month", term: 12 };

  it.each([
    ["a fixed total", total, 1200],
    ["a rate", equal(), 1120],
  ] as const)("opens the schedule with %s whatever its date", (_, terms, expected) => {
    expect(scheduleTotal(terms, "2026-01-15")).toBe(expected);
    expect(scheduleTotal(terms, "2026-01-01")).toBe(expected);
  });
});

describe("equal, lend more", () => {
  const first = entry("a", "2026-01-01", "lend", 20 * M);
  const plain = loanState(loan(equal(), [first]), "2026-04-15").schedule;

  it("adds the amount to the last instalment's base without spread", () => {
    const l = loan(equal(), [first, entry("b", "2026-04-15", "lend", 6 * M)]);
    const { schedule } = loanState(l, "2026-04-15");
    expect(schedule.slice(0, 11)).toEqual(plain.slice(0, 11));
    expect(schedule[11]?.base).toBe((plain[11]?.base ?? 0) + 6 * M);
    expect(schedule[11]?.interest).toBe(plain[11]?.interest);
  });

  it("divides the amount and its flat interest over later instalments with spread", () => {
    const more = { ...entry("b", "2026-04-15", "lend", 6 * M), spread: true };
    const { schedule } = loanState(loan(equal(), [first, more]), "2026-04-15");
    expect(schedule.slice(0, 3)).toEqual(plain.slice(0, 3));
    const later = schedule.slice(3);
    expect(later).toHaveLength(9);
    for (const i of later) expect(i.interest).toBe(260_000);
    expect(later[0]?.base).toBe(1_666_667 + 666_667);
    expect(sum(schedule.map((i) => i.base))).toBe(26 * M);
  });
});

describe("month-end start", () => {
  it("falls on the month's last day in shorter months", () => {
    const l = loan(monthly(), [entry("a", "2026-01-31", "lend", 20 * M)], { start: "2026-01-31" });
    const dates = loanState(l, "2026-03-31").schedule.map((i) => i.date);
    expect(dates.slice(0, 2)).toEqual(["2026-02-28", "2026-03-31"]);
    const e = loan(equal({ term: 3 }), l.entries, { start: "2026-01-31" });
    expect(loanState(e, "2026-01-31").schedule.map((i) => i.date)).toEqual([
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ]);
  });
});

describe("next on a schedule", () => {
  it("is the first instalment not fully paid from asOf on", () => {
    const l = loan(equal(), [
      entry("a", "2026-01-01", "lend", 20 * M),
      entry("r", "2026-01-10", "repay", 1_000_000),
    ]);
    const next = loanState(l, "2026-01-10").next;
    expect(next?.date).toBe("2026-02-01");
    expect(next && unpaid(next)).toBe(866_667);
  });
});

const state = (loans: Loan[]) => ({ loans }) as unknown as AppState;

describe("loanTotals", () => {
  const none: Terms = { earn: "none", payback: "whenever" };
  const lent = loan(none, [entry("a", "2026-01-01", "lend", M)], { id: "1" });
  const borrowed = loan(none, [entry("a", "2026-01-01", "lend", 500_000)], {
    id: "2",
    kind: "borrowed",
  });
  const invested = loan(
    rate(12),
    [entry("a", "2026-01-01", "lend", 50 * M), entry("r", "2026-07-01", "repay", 5 * M)],
    { id: "3", kind: "invested" },
  );

  it("sums owed to you, you owe, and what an investment put in and returned", () => {
    const t = loanTotals(state([lent, borrowed, invested]), null, "VND", "2026-07-01");
    expect(t.owedToYou).toBe(M);
    expect(t.youOwe).toBe(500_000);
    expect(t.putIn).toBe(50 * M);
    expect(t.returns).toBe(yearInterest(50 * M, 12, 181));
    expect(t.worth).toBe(45 * M + yearInterest(50 * M, 12, 181));
    expect(t.overdue).toBe(0);
    expect(t.missing).toBe(0);
  });

  it("leaves archived loans out", () => {
    const t = loanTotals(
      state([{ ...lent, archived: "2026-02-01" }, borrowed]),
      null,
      "VND",
      "2026-07-01",
    );
    expect(t.owedToYou).toBe(0);
    expect(t.youOwe).toBe(500_000);
  });

  it("counts loans overdue on their due date", () => {
    const due = loan({ earn: "none", payback: "due", due: "2026-03-01" }, [
      entry("a", "2026-01-01", "lend", M),
    ]);
    expect(loanTotals(state([due]), null, "VND", "2026-03-02").overdue).toBe(1);
    expect(loanTotals(state([due]), null, "VND", "2026-02-01").overdue).toBe(0);
  });

  it("does not count an overdue investment as an overdue loan", () => {
    const due = loan(
      { earn: "none", payback: "due", due: "2026-03-01" },
      [entry("a", "2026-01-01", "lend", M)],
      { kind: "invested" },
    );
    expect(loanTotals(state([due]), null, "VND", "2026-03-02").overdue).toBe(0);
  });

  it("counts a loan with no rate to the main currency as missing", () => {
    const t = loanTotals(state([lent]), null, "EUR", "2026-07-01");
    expect(t.missing).toBe(1);
    expect(t.owedToYou).toBe(0);
  });
});

const vnd = (c: number) => moneyMinor(c, "VND");

describe("reminderText", () => {
  it("names the overdue amount, the oldest due date and the amount lent", () => {
    const l = loan(monthly(), [entry("a", "2026-01-01", "lend", 20 * M)]);
    const st = loanState(l, "2026-03-15");
    expect(reminderText(l, st, "2026-03-15")).toBe(
      `Hi Minh, ${vnd(400_000)} was due on 01 Feb for the loan of ${vnd(20 * M)}.`,
    );
  });

  it("skips instalments already paid when picking the oldest date", () => {
    const l = loan(monthly(), [
      entry("a", "2026-01-01", "lend", 20 * M),
      entry("r", "2026-02-05", "repay", 200_000),
    ]);
    const st = loanState(l, "2026-04-15");
    expect(reminderText(l, st, "2026-04-15")).toBe(
      `Hi Minh, ${vnd(400_000)} was due on 01 Mar for the loan of ${vnd(20 * M)}.`,
    );
  });

  it("uses the due date of a due-date deal", () => {
    const l = loan(rate(10, { payback: "due", due: "2026-07-01" }), [
      entry("a", "2026-01-01", "lend", 10 * M),
    ]);
    const st = loanState(l, "2026-07-02");
    expect(reminderText(l, st, "2026-07-02")).toBe(
      `Hi Minh, ${vnd(10_495_890)} was due on 01 Jul for the loan of ${vnd(10 * M)}.`,
    );
  });

  it("adds the year to a due date from another year", () => {
    const l = loan(monthly(), [entry("a", "2025-11-01", "lend", 20 * M)], { start: "2025-11-01" });
    const st = loanState(l, "2026-01-15");
    expect(reminderText(l, st, "2026-01-15")).toBe(
      `Hi Minh, ${vnd(400_000)} was due on 01 Dec 2025 for the loan of ${vnd(20 * M)}.`,
    );
  });

  it("calls an investment an investment", () => {
    const l = loan(monthly(), [entry("a", "2026-01-01", "lend", 20 * M)], { kind: "invested" });
    expect(reminderText(l, loanState(l, "2026-02-02"), "2026-02-02")).toBe(
      `Hi Minh, ${vnd(200_000)} was due on 01 Feb for the investment of ${vnd(20 * M)}.`,
    );
  });
});

describe("dueSoon", () => {
  const asOf = "2026-03-20";
  const lend = [entry("a", "2026-01-01", "lend", M)];
  const dueOn = (id: string, due: string, over: Partial<Loan> = {}): Loan =>
    loan({ earn: "none", payback: "due", due }, lend, { id, ...over });
  const monthlyLoan = loan(
    { earn: "rate", rate: 12, payback: "period", period: "month" },
    [entry("a", "2026-01-01", "lend", 20 * M)],
    { id: "monthly" },
  );
  const rows = (...loans: Loan[]) =>
    dueSoon({ loans } as AppState, asOf).map((r) => [r.loan.id, r.date, r.amount, r.overdue]);

  it("lists overdue money oldest first, then what falls due next by date", () => {
    const soon = dueOn("soon", "2026-03-30", { kind: "borrowed" });
    const late = dueOn("late", "2026-03-01");
    expect(rows(soon, monthlyLoan, late)).toEqual([
      ["monthly", "2026-02-01", 400_000, true],
      ["late", "2026-03-01", M, true],
      ["soon", "2026-03-30", M, false],
      ["monthly", "2026-04-01", 200_000, false],
    ]);
  });

  it("looks 14 days ahead, today and the last day included", () => {
    const loans = [dueOn("today", asOf), dueOn("last", "2026-04-03"), dueOn("after", "2026-04-04")];
    expect(rows(...loans).map((r) => r[0])).toEqual(["today", "last"]);
  });

  it("leaves out archived loans and deals paid back whenever", () => {
    const archived = dueOn("archived", "2026-03-01", { archived: "2026-03-02" });
    const whenever = loan(rate(12), lend, { id: "whenever" });
    expect(rows(archived, whenever)).toEqual([]);
  });
});
