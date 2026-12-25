import { describe, expect, it } from "vitest";

import { type AssetEntry, writeAssetEntry } from "@/lib/assets";
import { type Booking, bookings } from "@/lib/bookings";
import { type EntrySide, dealsOf, writeDeal, writeEntry } from "@/lib/deals";
import { account, move, state } from "@/lib/fixtures";
import {
  NO_FILTER,
  UNCATEGORISED,
  assetTotals,
  bookingSpend,
  bookingTotals,
  dailyBookings,
  dailyMoves,
  leftOutElsewhere,
  loanTotals,
  moveMeta,
  moveMonths,
  moveOrigLine,
  moveSigned,
  moveTitle,
  moveType,
  noAccountNote,
} from "@/lib/ledger";
import type { AppState, DealType, LoanEntry, Loan, Move } from "@/lib/model";

const lend: LoanEntry = { id: "e1", date: "2026-10-01", kind: "lend", amount: 2000, notes: "" };
const repay: LoanEntry = { id: "e2", date: "2026-11-01", kind: "repay", amount: 520, notes: "" };
const bike = (type: DealType) =>
  account({
    id: "d",
    type,
    name: "Bike",
    person: "Robin",
    currency: "USD",
    start: "2026-10-01",
    terms: { earn: "rate", rate: 12, payback: "period", period: "month" },
  });

function full(type: DealType = "loan"): AppState {
  const s = state({
    accounts: [
      account({ id: "bank" }),
      account({ id: "fund", type: "fund" }),
      bike(type),
      account({ id: "other", type: "loan", person: "Kim" }),
    ],
  });
  writeEntry(s, "d", lend, { account: "bank", amount: 1600 });
  writeEntry(s, "d", repay, { account: "bank", amount: 416 });
  s.moves.push(
    move({ id: "g", from: "bank", amount: 40, category: "Groceries", name: "Market" }),
    move({ id: "o", from: "bank", amount: 5, name: "Bus", date: "2026-12-02" }),
    move({ id: "f", kind: "move", from: "bank", to: "fund", amount: 200, date: "2026-12-03" }),
    move({ id: "x", kind: "charge", to: "other", amount: 3, date: "2025-01-01" }),
  );
  return s;
}

/* A USD loan repaid with no account: its interest has no rate to EUR. */
function noAccount(): AppState {
  const s = state({ accounts: [bike("loan")] });
  writeEntry(s, "d", lend, { account: "", amount: 0 });
  writeEntry(s, "d", repay, { account: "", amount: 0 });
  return s;
}

const byId = (s: AppState, id: string): Move => s.moves.find((m) => m.id === id) ?? move({ id });
const ids = (list: Move[]) => list.map((m) => m.id);

describe("daily list", () => {
  it("holds the moves of wallets and funds, newest first", () => {
    expect(ids(dailyMoves(full(), NO_FILTER))).toEqual(["f", "o", "g", "e2", "e1"]);
    expect(dailyMoves(noAccount(), NO_FILTER)).toEqual([]);
  });

  it("reads one account's spending by category", () => {
    const list = dailyBookings(full(), { ...NO_FILTER, account: "bank" });
    expect(bookingSpend(list, "EUR", null)).toEqual([
      ["Groceries", 4000],
      ["Uncategorised", 500],
    ]);
  });

  it("filters spending and income without a category under its label", () => {
    const s = full();
    s.moves.push(move({ id: "i", kind: "income", to: "bank", amount: 10 }));
    const f = { ...NO_FILTER, cat: UNCATEGORISED };
    expect(ids(dailyMoves(s, f))).toEqual(["o", "i"]);
    expect(bookingTotals(dailyBookings(s, f), "EUR", null)).toEqual({
      income: 1000,
      expense: 500,
      missing: 0,
    });
  });

  it("finds a repayment under Interest and under the deal's name", () => {
    const s = full();
    expect(ids(dailyMoves(s, { ...NO_FILTER, cat: "Interest" }))).toEqual(["e2"]);
    expect(ids(dailyMoves(s, { ...NO_FILTER, q: " robin " }))).toEqual(["e2", "e1"]);
  });

  it("filters by month, account and text", () => {
    const s = full();
    expect(ids(dailyMoves(s, { ...NO_FILTER, month: "2026-12" }))).toEqual(["f", "o", "g"]);
    expect(ids(dailyMoves(s, { ...NO_FILTER, account: "fund" }))).toEqual(["f"]);
    expect(ids(dailyMoves(s, { ...NO_FILTER, q: "groceries" }))).toEqual(["g"]);
  });

  it("types a repayment by what it books, and keeps list and totals in step", () => {
    const s = full();
    expect(ids(dailyMoves(s, { ...NO_FILTER, type: "income" }))).toEqual(["e2"]);
    expect(ids(dailyMoves(s, { ...NO_FILTER, type: "expense" }))).toEqual(["o", "g"]);
    expect(ids(dailyMoves(s, { ...NO_FILTER, type: "move" }))).toEqual(["f", "e1"]);
    const income = dailyBookings(s, { ...NO_FILTER, type: "income" });
    expect(bookingTotals(income, "EUR", null)).toEqual({ income: 1600, expense: 0, missing: 0 });
    expect(moveType(s, byId(s, "e2"))).toBe("income");
    expect(moveType(full("debt"), byId(full("debt"), "e2"))).toBe("expense");
  });

  it("narrows a move's lines to the category asked for", () => {
    const s = full();
    writeEntry(s, "d", { ...lend, id: "c", kind: "charge", amount: 1 }, { account: "", amount: 0 });
    expect(dailyBookings(s, { ...NO_FILTER, cat: "Fees" }).map((b) => b.category)).toEqual([
      "Fees",
    ]);
  });

  it("lists the months with moves, newest first", () => {
    expect(moveMonths(full())).toEqual(["2026-12", "2026-11", "2026-10", "2025-01"]);
  });
});

describe("move words", () => {
  it("titles a move by its name, its deal or its two accounts", () => {
    const loan = full();
    const debt = full("debt");
    const invested = full("investment");
    const titles = (s: AppState) => ["e1", "e2"].map((id) => moveTitle(s, byId(s, id)));
    expect(titles(loan)).toEqual(["Lent to Robin", "Robin paid you back"]);
    expect(titles(debt)).toEqual(["Borrowed from Robin", "Paid Robin back"]);
    expect(titles(invested)).toEqual(["Invested with Robin", "Return from Robin"]);
    expect(moveTitle(loan, byId(loan, "f"))).toBe("bank to fund");
    expect(moveTitle(loan, byId(loan, "g"))).toBe("Market");
    expect(moveTitle(loan, move({ id: "n", kind: "move", from: "gone", to: "bank" }))).toBe(
      "Removed account to bank",
    );
  });

  it("signs a move by the account it is seen from", () => {
    const s = full();
    const m = move({ id: "m", kind: "move", from: "bank", to: "fund", amount: 200 });
    expect([moveSigned(s, m), moveSigned(s, m, "bank"), moveSigned(s, m, "fund")]).toEqual([
      "€200.00",
      "−€200.00",
      "+€200.00",
    ]);
  });

  it("signs money leaving and arriving in the everyday side's currency", () => {
    const s = full();
    expect(moveSigned(s, byId(s, "g"))).toBe("−€40.00");
    expect(moveSigned(s, byId(s, "e1"))).toBe("−€1,600.00");
    expect(moveSigned(s, byId(s, "e2"))).toBe("+€416.00");
    expect(moveSigned(s, byId(s, "e2"), "d")).toBe("−$520.00");
  });

  it("shows an amount of an unknown account without a currency", () => {
    const s = full();
    const m = move({ id: "m", kind: "move", from: "gone", to: "lost", amount: 1234.5 });
    expect([moveSigned(s, m), moveSigned(s, m, "gone")]).toEqual(["1,234.5", "−1,234.5"]);
    expect(moveSigned(s, { ...m, toAmount: 7 }, "lost")).toBe("+7");
  });

  it("reads a missing amount of an unknown account as zero", () => {
    const s = full();
    const synced = move({ id: "m", kind: "move", from: "gone", to: "lost" });
    const m = { ...synced, amount: undefined as unknown as number };
    expect([moveSigned(s, m), moveSigned(s, m, "gone")]).toEqual(["0", "−0"]);
  });

  it("shows the date, the accounts and the amount as entered", () => {
    const s = full();
    const orig = { cur: "USD" as const, amount: 50, rate: 0.8 };
    expect(moveMeta(s, byId(s, "f"))).toBe("2026-12-03 · bank to fund");
    expect(moveMeta(s, move({ id: "s", from: "bank", orig }))).toBe(
      "2026-12-01 · bank · paid $50.00 at 1 USD = 0.8 EUR",
    );
    expect(moveMeta(s, move({ id: "s", from: "gone", date: "" }))).toBe(
      "no date · Removed account",
    );
  });
});

describe("within a day", () => {
  it("puts the last entered first", () => {
    const s = state({ accounts: [account({ id: "bank" })] });
    s.moves.push(
      move({ id: "a", kind: "adjust", to: "bank", name: "Balance set" }),
      move({ id: "b", from: "bank", name: "Market" }),
      move({ id: "c", from: "bank", name: "Bus" }),
      move({ id: "old", from: "bank", date: "2026-11-30" }),
    );
    expect(ids(dailyMoves(s, NO_FILTER))).toEqual(["c", "b", "a", "old"]);
    expect(ids(s.moves)).toEqual(["a", "b", "c", "old"]);
  });
});

describe("booking totals", () => {
  it("counts a move with interest and fees once when neither has a rate", () => {
    const s = noAccount();
    writeEntry(s, "d", { ...lend, id: "c", kind: "charge", amount: 5 }, { account: "", amount: 0 });
    const lines = bookings(s);
    expect(lines.map((b) => b.category)).toEqual(["Interest", "Fees"]);
    expect(bookingTotals(lines, "EUR", null).missing).toBe(1);
  });

  it("counts what has no rate instead of guessing", () => {
    expect(bookingTotals(bookings(noAccount()), "EUR", null)).toEqual({
      income: 0,
      expense: 0,
      missing: 1,
    });
  });

  it("converts what has a rate", () => {
    expect(bookingTotals(bookings(noAccount()), "EUR", { USD: 2 }).income).toBe(1000);
  });
});

describe("noAccountNote", () => {
  const line = { move: "m", date: "2026-12-01", category: "Interest", cur: "EUR" as const };
  const income = { ...line, kind: "income" as const, account: "", minor: 500 };
  const expense = { ...line, kind: "expense" as const, account: "", minor: 300 };
  const used = { ...income, account: "bank", minor: 9000 };
  const note = (list: (typeof income | typeof expense)[]) => noAccountNote(list, "EUR", null);

  it("sums only the lines of no account", () => {
    expect(note([income, income, used])).toBe("Includes €10.00 that is on no account.");
    expect(note([expense])).toBe("Includes €3.00 that is on no account.");
  });

  it("names income and spending when both exist", () => {
    expect(note([income, expense])).toBe(
      "Includes €5.00 of income and €3.00 of spending that is on no account.",
    );
  });

  it("is empty without such lines, or without a rate for them", () => {
    expect(note([used])).toBe("");
    expect(note([{ ...income, cur: "USD" as never }])).toBe("");
  });
});

describe("an amount entered in another currency, on an account that is unknown", () => {
  const orig = { cur: "USD" as const, amount: 100, rate: 0.9 };
  const s = state({ accounts: [account({ id: "bank" })] });

  it("leaves the rate out", () => {
    expect(moveMeta(s, move({ id: "m", from: "gone", orig }))).toBe(
      "2026-12-01 · Removed account · paid $100.00",
    );
  });

  it("leaves it out for an entry whose deal is gone, whatever account it used", () => {
    const m = move({ id: "m", kind: "lend", from: "bank", to: "gone", orig });
    expect(moveMeta(s, m)).toBe("2026-12-01 · bank to Removed account · paid $100.00");
  });
});

describe("a completed split's transaction", () => {
  const parts = [
    { category: "Food", amount: 120 },
    { category: "", amount: 80 },
  ];
  const s = state({
    accounts: [account({ id: "bank" })],
    moves: [move({ id: "m", from: "bank", amount: 200, split: "g", parts })],
  });

  it("finds uncategorised spending by its label, and counts only the part filtered", () => {
    expect(ids(dailyMoves(s, { ...NO_FILTER, q: "uncategorised" }))).toEqual(["m"]);
    const food = dailyBookings(s, { ...NO_FILTER, cat: "Food" });
    expect(bookingTotals(food, "EUR", null).expense).toBe(12000);
  });
});

const elsewhereLine = (id: string, date: string, cur: "EUR" | "USD" = "USD"): Booking => ({
  move: id,
  date,
  kind: "expense",
  category: "",
  account: "a",
  minor: 100,
  cur,
});

describe("leftOutElsewhere", () => {
  const span = ["2026-10", "2026-11", "2026-12"];
  const count = (list: Booking[]) => leftOutElsewhere(list, span, "2026-12", "EUR", null);

  it("counts each transaction of the other months once", () => {
    const two = [
      elsewhereLine("a", "2026-10-01"),
      elsewhereLine("a", "2026-10-01"),
      elsewhereLine("b", "2026-11-05"),
    ];
    expect(count(two)).toBe(2);
  });

  it("leaves out the month shown, months outside the span and lines that convert", () => {
    const list = [
      elsewhereLine("a", "2026-12-01"),
      elsewhereLine("b", "2025-12-01"),
      elsewhereLine("c", "2026-11-01", "EUR"),
    ];
    expect(count(list)).toBe(0);
  });
});

const DAY = "2026-12-24";
const NONE: EntrySide = { account: "", amount: 0 };
const at = (amount: number): EntrySide => ({ account: "bank", amount });
const entry = (kind: AssetEntry["kind"], amount: number, side = at(amount)): AssetEntry => ({
  kind,
  date: kind === "buy" ? "2026-02-01" : "2026-06-01",
  amount,
  side,
  notes: "",
});
const pawn = (id: string, pawnOf: string): Loan => ({
  id,
  kind: "borrowed",
  person: "Shop",
  currency: "EUR",
  start: "2026-04-01",
  notes: "",
  updated: "",
  terms: { earn: "none", payback: "due", due: "2026-05-01" },
  entries: [],
  pawnOf,
});

/* Bike bought for €2,000 and repaired. */
function bought(): AppState {
  const s = state({
    accounts: [
      account({ id: "bank" }),
      account({ id: "x", type: "asset", name: "Bike" }),
      account({ id: "yen", type: "asset", name: "Camera", currency: "JPY" }),
    ],
    moves: [move({ id: "fix", from: "bank", amount: 200, asset: "x", name: "Repair" })],
  });
  writeAssetEntry(s, "x", entry("buy", 2000));
  return s;
}
function sold(): AppState {
  const s = bought();
  writeAssetEntry(s, "x", entry("sell", 1700));
  return s;
}
/* Pawned for €800 and not redeemed. */
function lost(): AppState {
  const s = bought();
  writeDeal(s, pawn("d", "x"));
  writeEntry(s, "d", { ...lend, date: "2026-04-01", amount: 800 }, at(800));
  writeAssetEntry(s, "x", entry("lose", 0, NONE));
  return s;
}

describe("an asset's moves", () => {
  it("names an asset's moves", () => {
    const s = sold();
    const titles = [
      moveTitle(s, byId(s, "buy-x")),
      moveTitle(s, byId(s, "end-x")),
      moveTitle(lost(), byId(lost(), "end-x")),
    ];
    expect(titles).toEqual(["Bought Bike", "Sold Bike", "Lost Bike"]);
    expect(moveTitle(s, move({ id: "m", kind: "sell", from: "gone", to: "bank" }))).toBe(
      "Sold an asset",
    );
  });

  it("shows what moved, and for a loss what was lost", () => {
    const s = sold();
    const gone = lost();
    const loss = byId(gone, "end-x");
    expect([
      moveSigned(s, byId(s, "buy-x")),
      moveSigned(s, byId(s, "end-x")),
      moveSigned(gone, loss),
    ]).toEqual(["−€2,000.00", "+€1,700.00", "−€1,200.00"]);
    gone.moves = gone.moves.filter((m) => m.kind !== "buy");
    expect(moveSigned(gone, loss)).toBe("—");
  });

  it("reads a buy entered in another currency on the asset's side", () => {
    const orig = { cur: "USD" as const, amount: 100, rate: 0.9 };
    const s = bought();
    expect(moveOrigLine(s, move({ id: "m", kind: "buy", from: "bank", to: "yen", orig }))).toBe(
      "paid $100.00 at 1 USD = 0.9 JPY",
    );
  });

  it("finds upkeep by its asset, and leaves a loss out of Daily", () => {
    expect(ids(dailyMoves(sold(), { ...NO_FILTER, q: "bike" }))).toContain("fix");
    expect(ids(dailyMoves(lost(), NO_FILTER))).not.toContain("end-x");
  });
});

describe("the Finances band", () => {
  it("counts assets in use, and leaves out a price with no rate", () => {
    const s = bought();
    s.accounts = s.accounts.filter((a) => a.id !== "yen");
    s.accounts.push(
      account({ id: "ring", type: "asset" }),
      account({ id: "land", type: "asset", currency: "VND" }),
      account({ id: "phone", type: "asset" }),
      account({ id: "old", type: "asset", archived: DAY }),
    );
    writeAssetEntry(s, "ring", entry("buy", 500, NONE));
    writeAssetEntry(s, "land", entry("buy", 40_000_000, NONE));
    writeAssetEntry(s, "phone", entry("buy", 900, NONE));
    writeAssetEntry(s, "phone", entry("sell", 300));
    writeAssetEntry(s, "old", entry("buy", 70, NONE));
    writeDeal(s, pawn("d", "ring"));
    writeEntry(s, "d", { ...lend, amount: 100 }, at(100));
    expect(assetTotals(s, null, "EUR", DAY)).toEqual({
      owned: 3,
      pawned: 1,
      paid: 250000,
      missing: 1,
    });
  });

  it("leaves a closed pawn debt out of the band", () => {
    expect(loanTotals(dealsOf(lost()), null, "EUR", DAY)).toMatchObject({
      youOwe: 0,
      overdue: 0,
      missing: 0,
    });
  });
});

it("counts an overdue investment apart from overdue loans", () => {
  const s = full();
  s.accounts.push({ ...bike("investment"), id: "inv", currency: "EUR" });
  writeEntry(s, "inv", { ...lend, id: "i1" }, { account: "bank", amount: 2000 });
  const before = loanTotals(dealsOf(full()), { USD: 1.25 }, "EUR", "2026-12-26");
  const t = loanTotals(dealsOf(s), { USD: 1.25 }, "EUR", "2026-12-26");
  expect(before).toMatchObject({ overdueInvested: 0 });
  expect(t).toMatchObject({ overdue: before.overdue, overdueInvested: 1 });
});

it("finds a shared cost by its group's name", () => {
  const s = state({
    accounts: [
      account({ id: "bank" }),
      account({ id: "cam", name: "Cameras", type: "collection" }),
    ],
    moves: [
      move({ id: "film", from: "bank", asset: "cam", name: "Film" }),
      move({ id: "bus", from: "bank", name: "Bus" }),
    ],
  });
  expect(dailyMoves(s, { ...NO_FILTER, q: "cameras" }).map((m) => m.id)).toEqual(["film"]);
});

it("counts an overdue deal that has no exchange rate, though its money is left out", () => {
  const t = loanTotals(dealsOf(full()), null, "EUR", "2026-12-26");
  expect(t).toMatchObject({ overdue: 1, missing: 1, owedToYou: 300 });
});
