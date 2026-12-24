import { describe, expect, it } from "vitest";

import { writeAssetEntry } from "@/lib/assets";
import { writeDeal, writeEntry } from "@/lib/deals";
import { account, move, state } from "@/lib/fixtures";
import type { AppState, Loan, Terms } from "@/lib/model";
import type { Cur, Rates } from "@/lib/money";
import { debtWarning, personWarnings, undatedDebts } from "@/lib/warnings";

const DAY = "2026-12-24";
const NONE = { account: "", amount: 0 };
type Add = (s: AppState) => void;

const build = (...adds: Add[]): AppState => {
  const s = state();
  for (const add of adds) add(s);
  return s;
};
const held =
  (cur: Cur, amount: number, type: "wallet" | "fund" = "wallet"): Add =>
  (s) => {
    const id = `${type}${s.accounts.length}`;
    s.accounts.push(account({ id, type, currency: cur }));
    s.moves.push(move({ id: `m-${id}`, kind: "adjust", to: id, amount, date: "2026-01-01" }));
  };
const deal =
  (over: Partial<Loan> & { id: string }, amount: number): Add =>
  (s) => {
    const loan: Loan = {
      kind: "borrowed",
      person: over.id,
      currency: "EUR",
      start: "2026-01-01",
      notes: "",
      updated: "",
      terms: { earn: "none", payback: "whenever" },
      entries: [],
      ...over,
    };
    writeDeal(s, loan);
    const lend = { id: `${loan.id}-1`, date: loan.start, kind: "lend" as const, amount, notes: "" };
    writeEntry(s, loan.id, lend, NONE);
  };
const termsTo = (due?: string): Terms =>
  due ? { earn: "none", payback: "due", due } : { earn: "none", payback: "whenever" };
const debt = (id: string, currency: Cur, amount: number, due?: string): Add =>
  deal({ id, currency, terms: termsTo(due) }, amount);
const loan = (id: string, person: string, currency: Cur, amount: number, due?: string): Add =>
  deal({ id, kind: "lent", person, currency, terms: termsTo(due) }, amount);
const repay =
  (id: string, amount: number, date: string): Add =>
  (s) =>
    writeEntry(s, id, { id: `${id}-2`, date, kind: "repay", amount, notes: "" }, NONE);

describe("debtWarning", () => {
  const over = debt("a", "EUR", 200, "2026-12-01");

  it("compares what is due with wallets, not funds or money owed to you", () => {
    const s = build(
      held("EUR", 300),
      held("EUR", 9000, "fund"),
      loan("l", "Lan", "EUR", 9000, "2026-12-25"),
      debt("a", "EUR", 500, "2027-01-23"),
    );
    expect(debtWarning(s, null, DAY)).toEqual({
      text: "€500.00 due in the next 30 days, €300.00 in your wallets.",
      warn: true,
    });
  });

  it("is plain while there is enough, and null when nothing is due in time", () => {
    const enough = build(held("EUR", 500), debt("a", "EUR", 500, "2027-01-23"));
    const later = build(held("EUR", 500), debt("a", "EUR", 500, "2027-01-24"));
    expect(debtWarning(enough, null, DAY)?.warn).toBe(false);
    expect(debtWarning(later, null, DAY)).toBeNull();
  });

  it("says what is overdue", () => {
    const both = build(held("EUR", 300), over, debt("b", "EUR", 500, "2027-01-10"));
    expect(debtWarning(build(held("EUR", 300), over), null, DAY)?.text).toBe(
      "€200.00 overdue, €300.00 in your wallets.",
    );
    expect(debtWarning(both, null, DAY)?.text).toBe(
      "€700.00 overdue or due in the next 30 days, €300.00 in your wallets.",
    );
  });

  it("counts every payment that falls due in the 30 days", () => {
    const terms: Terms = { earn: "rate", rate: 12, payback: "period", period: "month" };
    const monthly = build(deal({ id: "a", start: "2026-01-31", terms }, 800));
    expect(debtWarning(monthly, null, "2026-01-31")?.text).toContain("€8.00 due");
    expect(debtWarning(monthly, null, "2026-03-01")?.text).toContain("€16.00 overdue or due");
  });

  it("needs no rate when everything is in one currency", () => {
    const dong = build(
      held("VND", 3_000_000),
      held("EUR", 0),
      debt("a", "VND", 5_000_000, "2027-01-10"),
    );
    expect(debtWarning(dong, null, DAY)).toEqual({
      text: "₫5,000,000 due in the next 30 days, ₫3,000,000 in your wallets.",
      warn: true,
    });
  });

  const debts = [debt("a", "VND", 5_000_000, "2027-01-10"), debt("b", "JPY", 20_000, "2027-01-11")];

  it("shows each currency and does not compare without a rate", () => {
    const mixed = build(held("EUR", 300), ...debts);
    expect(debtWarning(mixed, null, DAY)).toEqual({
      text:
        "₫5,000,000 and ¥20,000 due in the next 30 days, €300.00 in your wallets. " +
        "There is no exchange rate to compare them yet.",
      warn: false,
    });
    expect(debtWarning(mixed, { VND: 25000, JPY: 160 }, DAY)).toEqual({
      text: "€325.00 due in the next 30 days, €300.00 in your wallets.",
      warn: true,
    });
  });

  it("needs no rate when each currency is covered by wallets in it", () => {
    const covered = [held("EUR", 300), held("VND", 5_000_000), held("JPY", 25_000), ...debts];
    expect(debtWarning(build(...covered), null, DAY)).toEqual({
      text:
        "₫5,000,000 and ¥20,000 due in the next 30 days, " +
        "€300.00, ₫5,000,000 and ¥25,000 in your wallets.",
      warn: false,
    });
    const note = "There is no exchange rate to compare them yet.";
    const short = [held("VND", 5_000_000), held("JPY", 19_999), ...debts];
    for (const adds of [short, [...covered, held("EUR", -1)]]) {
      const w = debtWarning(build(...adds), null, DAY);
      expect([w?.text.endsWith(note), w?.warn]).toEqual([true, false]);
    }
  });

  it("warns without a rate when the wallets are empty or overspent", () => {
    expect(debtWarning(build(...debts), null, DAY)).toEqual({
      text: "₫5,000,000 and ¥20,000 due in the next 30 days, nothing in your wallets.",
      warn: true,
    });
    expect(debtWarning(build(held("EUR", -50), ...debts), null, DAY)).toEqual({
      text: "₫5,000,000 and ¥20,000 due in the next 30 days, −€50.00 in your wallets.",
      warn: true,
    });
  });

  it("leaves out archived, paid-off and closed debts, and archived wallets", () => {
    const quiet = build(
      deal({ id: "a", archived: DAY, terms: termsTo("2026-12-01") }, 500),
      debt("b", "EUR", 500, "2026-12-30"),
      repay("b", 500, "2026-12-02"),
      deal({ id: "c", pawnOf: "x", terms: termsTo("2026-12-01") }, 500),
      (s) => {
        s.accounts.push(account({ id: "x", type: "asset" }));
        const loss = { kind: "lose" as const, date: "2026-12-10", amount: 0, side: NONE };
        writeAssetEntry(s, "x", { ...loss, notes: "" });
      },
    );
    expect(debtWarning(quiet, null, DAY)).toBeNull();
    const s = build(held("EUR", 300), over);
    s.accounts[0]!.archived = DAY;
    expect(debtWarning(s, null, DAY)?.text).toBe("€200.00 overdue, nothing in your wallets.");
  });

  it("still counts what a payment dated ahead has not paid yet", () => {
    const s = build(held("EUR", 300), over, repay("a", 200, "2026-12-28"));
    expect(debtWarning(s, null, DAY)?.text).toBe("€200.00 overdue, €300.00 in your wallets.");
  });
});

it("does not call a debt undated because a payment dated ahead will clear it", () => {
  const s = build(debt("Shop", "EUR", 800, "2026-12-31"), repay("Shop", 800, "2026-12-30"));
  expect(debtWarning(s, null, DAY)?.text).toContain("€800.00 due");
  expect(undatedDebts(s, DAY)).toBe("");
});

it("names debts with no due date", () => {
  const s = build(
    debt("Alex", "EUR", 100),
    deal({ id: "b", name: "Car repair", person: "Bo" }, 100),
    debt("Dated", "EUR", 100, "2027-06-01"),
    debt("Late", "EUR", 100, "2026-06-01"),
    debt("Paid", "EUR", 100),
    repay("Paid", 100, "2026-02-01"),
    loan("l", "Lan", "EUR", 100),
  );
  expect(undatedDebts(s, DAY)).toBe("No due date: Alex, Car repair.");
  expect(undatedDebts(state(), DAY)).toBe("");
});

const texts = (x: AppState, rates: Rates | null = null) =>
  personWarnings(x, rates, DAY).map((w) => w.text);

describe("personWarnings", () => {
  const late = "2026-12-01";

  it("adds up one person over loans and investments, ignoring case", () => {
    const two = build(
      loan("a", "minh ", "EUR", 600),
      loan("b", "Minh", "EUR", 1000, late),
      deal({ id: "c", kind: "invested", person: "MINH" }, 500),
      loan("d", "Lan", "EUR", 900),
    );
    expect(texts(two)).toEqual([
      "Minh owes you €2,100.00 over 3 deals, 1 overdue. 70% of what you’re owed.",
    ]);
  });

  it("says nothing of a single person, unless overdue", () => {
    const one = build(loan("a", "Minh", "EUR", 1000));
    const oneOverdue = build(loan("a", "Minh", "EUR", 1000, late));
    expect([texts(one), texts(oneOverdue)]).toEqual([
      [],
      ["Minh owes you €1,000.00 over 1 deal, 1 overdue."],
    ]);
  });

  it("warns at exactly half, not below", () => {
    const people = [loan("a", "Minh", "EUR", 500), loan("b", "Lan", "EUR", 500)];
    const half = build(...people);
    const thirds = build(...people, loan("c", "An", "EUR", 500));
    expect([texts(half).length, texts(thirds)]).toEqual([2, []]);
  });

  it("still names an overdue person when nothing can be compared", () => {
    const apart = build(loan("a", "Minh", "VND", 2_000_000, late), loan("b", "Lan", "EUR", 900));
    expect(texts(apart)).toEqual(["Minh owes you ₫2,000,000 over 1 deal, 1 overdue."]);
  });

  it("compares across currencies with a rate, the largest first", () => {
    const s = build(
      loan("a", "An", "EUR", 50, late),
      loan("b", "Lan", "VND", 5_000_000),
      loan("c", "An", "JPY", 8000),
    );
    expect(texts(s, { VND: 25000, JPY: 160 })).toEqual([
      "Lan owes you ₫5,000,000 over 1 deal. 66% of what you’re owed.",
      "An owes you €100.00 over 2 deals, 1 overdue.",
    ]);
    expect(texts(s)).toEqual(["An owes you €50.00 and ¥8,000 over 2 deals, 1 overdue."]);
  });

  it("leaves out a person who paid everything back", () => {
    const s = build(
      loan("a", "Minh", "EUR", 500),
      loan("b", "Lan", "EUR", 500),
      repay("b", 500, "2026-02-01"),
    );
    expect(texts(s)).toEqual([]);
  });
});
