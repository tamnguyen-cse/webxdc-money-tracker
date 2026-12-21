import { describe, expect, it } from "vitest";

import { loanTxns, removeLoan, syncLoanTxns } from "@/lib/loan-txns";
import type { AppState, Loan, LoanEntry, LoanEntryKind, LoanKind, Terms } from "@/lib/model";
import { upgrade } from "@/lib/model";

const M = 1_000_000;

const entry = (id: string, date: string, kind: LoanEntryKind, amount: number): LoanEntry => ({
  id,
  date,
  kind,
  amount,
  notes: "",
});

const whenever: Terms = { earn: "rate", rate: 12, payback: "whenever" };

const loan = (kind: LoanKind, entries: LoanEntry[], over: Partial<Loan> = {}): Loan => ({
  id: "l",
  kind,
  person: "Minh",
  currency: "VND",
  account: "Cash",
  start: "2026-01-01",
  notes: "",
  updated: "2026-01-01",
  terms: whenever,
  entries,
  ...over,
});

const example1 = (kind: LoanKind = "lent") =>
  loan(kind, [entry("a", "2026-01-01", "lend", 20 * M), entry("r", "2026-07-01", "repay", 5 * M)]);

const fresh = (l: Loan): AppState => {
  const s = upgrade({ transactions: [] });
  s.loans = [l];
  return s;
};

const sync = (l: Loan, s = fresh(l), rates: Record<string, number> | null = null) => {
  syncLoanTxns(s, rates, l);
  return s;
};

describe("a lend", () => {
  it.each([
    ["lent", "Lent to Minh"],
    ["borrowed", "Borrowed from Minh"],
    ["invested", "Invested with Minh"],
  ] as const)("writes one base transfer on %s", (kind, name) => {
    const l = loan(kind, [entry("a", "2026-01-01", "lend", 20 * M)]);
    const txns = loanTxns(sync(l), l);
    expect(txns).toHaveLength(1);
    expect(txns[0]).toMatchObject({
      name,
      kind: "transfer",
      amount: 20 * M,
      cur: "VND",
      date: "2026-01-01",
      account: "Cash",
      notes: "Loan “Minh”",
      loan: { loan: "l", entry: "a", part: "base" },
    });
  });

  it("names the note after the loan's name when it has one", () => {
    const l = loan("lent", [entry("a", "2026-01-01", "lend", M)], { name: "Car" });
    expect(loanTxns(sync(l), l)[0]?.notes).toBe("Loan “Car”");
  });
});

const part = (s: AppState, p: string) => s.transactions.find((t) => t.loan?.part === p);

describe("a repay", () => {
  it("writes the base as a transfer and the interest as income", () => {
    const s = sync(example1());
    expect(part(s, "base")?.loan?.entry).toBe("a");
    const base = s.transactions.find((t) => t.loan?.entry === "r" && t.loan.part === "base");
    expect(base).toMatchObject({
      kind: "transfer",
      amount: 3_809_863,
      name: "Minh paid you back",
    });
    expect(part(s, "interest")).toMatchObject({
      kind: "income",
      amount: 1_190_137,
      category: "Interest",
      name: "Interest from Minh",
    });
  });

  it("makes the interest an expense when borrowed", () => {
    const s = sync(example1("borrowed"));
    expect(part(s, "interest")).toMatchObject({
      kind: "expense",
      name: "Interest to Minh",
      category: "Interest",
    });
    const base = s.transactions.find((t) => t.loan?.entry === "r" && t.loan.part === "base");
    expect(base?.name).toBe("Paid Minh back");
  });

  it("names the return of an investment", () => {
    const s = sync(example1("invested"));
    const base = s.transactions.find((t) => t.loan?.entry === "r" && t.loan.part === "base");
    expect(base?.name).toBe("Return from Minh");
    expect(part(s, "interest")?.kind).toBe("income");
  });

  it("writes a third transaction for fees", () => {
    const l = loan(
      "lent",
      [
        entry("a", "2026-01-01", "lend", 1000),
        entry("c", "2026-01-01", "charge", 20),
        entry("r", "2026-01-01", "repay", 120),
      ],
      { terms: { earn: "none", payback: "whenever" } },
    );
    const s = sync(l);
    expect(part(s, "fees")).toMatchObject({
      kind: "income",
      amount: 20,
      category: "Fees",
      name: "Fees from Minh",
    });
    expect(loanTxns(s, l)).toHaveLength(3);
  });

  it("writes no base transfer for an all-interest repay", () => {
    const l = loan("lent", [
      entry("a", "2026-01-01", "lend", 20 * M),
      entry("r", "2026-07-01", "repay", M),
    ]);
    const s = sync(l);
    const forR = s.transactions.filter((t) => t.loan?.entry === "r");
    expect(forR.map((t) => t.loan?.part)).toEqual(["interest"]);
  });
});

describe("syncing again", () => {
  it("re-splits later repays in place after an earlier entry is edited", () => {
    const l = example1();
    const s = sync(l);
    const ids = s.transactions.map((t) => t.id).sort();
    l.entries[1] = entry("r", "2026-07-01", "repay", 6 * M);
    sync(l, s);
    expect(s.transactions.map((t) => t.id).sort()).toEqual(ids);
    const base = s.transactions.find((t) => t.loan?.entry === "r" && t.loan.part === "base");
    expect(base?.amount).toBe(6 * M - 1_190_137);
  });

  it("removes transactions of parts and entries that no longer exist", () => {
    const l = example1();
    const s = sync(l);
    l.entries[1] = entry("r", "2026-07-01", "repay", M);
    sync(l, s);
    expect(s.transactions.some((t) => t.loan?.entry === "r" && t.loan.part === "base")).toBe(false);
    l.entries.pop();
    sync(l, s);
    expect(s.transactions.map((t) => t.loan?.entry)).toEqual(["a"]);
  });
});

const eur = (l: Loan) => {
  const s = fresh(l);
  s.settings.accounts = [{ name: "Cash", color: "blue", currency: "EUR" }] as never;
  return s;
};

describe("a long-running deal", () => {
  it.each([
    ["interest each month", { earn: "rate", rate: 12, payback: "period", period: "month" }],
    ["compounding monthly", { ...whenever, compound: "month" }],
  ] as const)("syncs fast with finite amounts on %s", (_, terms: Terms) => {
    const l = loan("lent", [
      entry("a", "2026-01-01", "lend", 20 * M),
      entry("r", "2026-05-01", "repay", 5 * M),
    ]);
    const t0 = performance.now();
    const txns = loanTxns(sync({ ...l, terms }), l);
    expect(performance.now() - t0).toBeLessThan(100);
    expect(txns.length).toBeGreaterThan(1);
    for (const t of txns) expect(Number.isFinite(t.amount)).toBe(true);
  });
});

describe("an account in another currency", () => {
  const l = loan("lent", [entry("a", "2026-01-01", "lend", 20 * M)]);

  it("keeps the loan's currency with no rate", () => {
    const t = loanTxns(sync(l, eur(l), null), l)[0];
    expect(t).toMatchObject({ cur: "VND", amount: 20 * M });
    expect(t?.orig).toBeUndefined();
  });

  it("converts with a rate and keeps the original", () => {
    const t = loanTxns(sync(l, eur(l), { VND: 25000 }), l)[0];
    expect(t?.cur).toBe("EUR");
    expect(t?.orig).toMatchObject({ cur: "VND", amount: 20 * M });
    expect(t?.amount).toBe(800);
  });
});

describe("removeLoan", () => {
  it("removes the loan and its transactions only", () => {
    const l = example1();
    const s = sync(l);
    s.transactions.push({ id: "other", name: "x", kind: "expense", amount: 1 } as never);
    removeLoan(s, "l");
    expect(s.loans).toEqual([]);
    expect(s.transactions.map((t) => t.id)).toEqual(["other"]);
  });
});
