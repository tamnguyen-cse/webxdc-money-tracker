import { describe, expect, it, vi } from "vitest";

import {
  closingLine,
  entryDeleteDetail,
  entryDraft,
  makeEntry,
  outcomeLine,
} from "@/components/asset-entry-sheet";
import { type AssetEntry, endOf, writeAssetEntry } from "@/lib/assets";
import { writeDeal, writeEntry } from "@/lib/deals";
import { account, move, state } from "@/lib/fixtures";
import type { AppState } from "@/lib/model";
import type { Ctx } from "@/lib/nav";

const DAY = "2026-12-24";
const NONE = { account: "", amount: 0 };
const at = (amount: number) => ({ account: "bank", amount });
const entry = (kind: AssetEntry["kind"], date: string, amount: number, side = at(amount)) => ({
  kind,
  date,
  amount,
  side,
  notes: "",
});
function owned(): AppState {
  const s = state({
    accounts: [
      account({ id: "bank", name: "Bank" }),
      account({ id: "x", type: "asset", name: "Bike" }),
    ],
    moves: [move({ id: "fix", from: "bank", amount: 200, date: "2026-03-01", asset: "x" })],
  });
  writeAssetEntry(s, "x", entry("buy", "2026-02-01", 2000));
  return s;
}
function pawn(s: AppState) {
  writeDeal(s, {
    id: "d",
    kind: "borrowed",
    person: "Shop",
    currency: "EUR",
    start: "2026-04-01",
    notes: "",
    updated: "",
    terms: { earn: "none", payback: "whenever" },
    entries: [],
    pawnOf: "x",
  });
  writeEntry(
    s,
    "d",
    { id: "d1", date: "2026-04-01", kind: "lend", amount: 800, notes: "" },
    at(800),
  );
}

describe("outcomeLine", () => {
  it("says what a sale or a loss will count as", () => {
    const s = owned();
    const line = (e: AssetEntry) => outcomeLine(s, "x", e);
    expect(line(entry("sell", "2026-06-01", 1700))).toBe("€300.00 counts as Asset loss.");
    expect(line(entry("sell", "2026-06-01", 2100))).toBe("€100.00 counts as Asset gain.");
    expect(line(entry("sell", "2026-06-01", 2000))).toBe("You got back what you paid.");
    pawn(s);
    expect(line(entry("lose", "2026-06-01", 0, NONE))).toBe("€1,200.00 counts as Asset loss.");
    expect(closingLine(s, "x", entry("lose", "2026-06-01", 0, NONE))).toBe(
      "Its debt is closed with nothing more owed.",
    );
    expect(closingLine(s, "x", entry("sell", "2026-06-01", 1700))).toBe("");
    expect(line(entry("buy", "2026-02-01", 2000))).toBe("");
  });
  it("leaves the state alone, and says nothing without the buy", () => {
    const s = owned();
    const before = structuredClone(s);
    outcomeLine(s, "x", entry("sell", "2026-06-01", 1700));
    expect(s).toEqual(before);
    s.moves = [];
    expect(outcomeLine(s, "x", entry("sell", "2026-06-01", 1700))).toBe("");
  });
});

describe("entryDeleteDetail", () => {
  it("names the balance and the status it goes back to", () => {
    const s = owned();
    writeAssetEntry(s, "x", entry("sell", "2026-06-01", 1700));
    expect(entryDeleteDetail(s, "x", DAY)).toBe(
      "The balance of Bank changes. It goes back to Owning.",
    );
    // pawned on another device: that debt was owed all along
    pawn(s);
    expect(entryDeleteDetail(s, "x", DAY)).toMatch(/It goes back to Pawned\.$/);
  });
  it("says that a debt closed by the loss is owed again", () => {
    const s = owned();
    pawn(s);
    writeAssetEntry(s, "x", entry("lose", "2026-06-01", 0, NONE));
    expect(entryDeleteDetail(s, "x", DAY)).toBe(
      "It goes back to Pawned, and its debt is owed again.",
    );
  });
  it("goes back to Owning when the debt was paid off after the loss", () => {
    const s = owned();
    pawn(s);
    writeAssetEntry(s, "x", entry("lose", "2026-06-01", 0, NONE));
    const paid = { id: "d2", date: "2026-06-05", kind: "repay" as const, amount: 800, notes: "" };
    writeEntry(s, "d", paid, at(800));
    expect(entryDeleteDetail(s, "x", DAY)).toMatch(/It goes back to Owning\.$/);
  });
  it("words two debts closed by one loss", () => {
    const s = owned();
    pawn(s);
    s.accounts.push({ ...s.accounts.find((a) => a.id === "d")!, id: "e" });
    const loss = entry("lose", "2026-06-01", 0, NONE);
    expect(closingLine(s, "x", loss)).toBe("Its debts are closed with nothing more owed.");
    writeAssetEntry(s, "x", loss);
    expect(entryDeleteDetail(s, "x", DAY)).toMatch(/ Pawned, and its debts are owed again\.$/);
  });
});

const ctxOf = (data: AppState): Ctx => ({
  data,
  change: vi.fn(),
  rates: null,
  go: vi.fn(),
  notify: vi.fn(),
  home: "Assets",
  added: [],
  dismissAdded: vi.fn(),
});

it("keeps a saved sale's own rate when there is no exchange rate", () => {
  const s = owned();
  const yen = account({ id: "y", type: "asset", currency: "JPY" });
  s.accounts.push(yen);
  writeAssetEntry(s, "y", { ...entry("sell", "2026-06-01", 250000), side: at(1500) });
  const ctx = ctxOf(s);
  const sale = endOf(s, "y");
  const draft = entryDraft(ctx, sale);
  const edited = { ...draft, amount: "200000" };
  expect(makeEntry(ctx, yen, "sell", edited, sale)).toMatchObject({
    entry: { amount: 200000, side: { account: "bank", amount: 1200 } },
    problem: "",
  });
});

it("says which field stops a sale", () => {
  const s = owned();
  const bike = s.accounts.find((a) => a.id === "x")!;
  const ctx = ctxOf(s);
  const draft = { ...entryDraft(ctx, undefined), date: "2026-06-01" };
  const made = (over: object) => makeEntry(ctx, bike, "sell", { ...draft, ...over }, undefined);
  const amount = "1700";
  const side = { account: "bank", typed: null };
  expect(made({ side })).toMatchObject({ entry: null, field: "amount" });
  expect(made({ amount, side: { account: "", typed: null } })).toMatchObject({ field: "side" });
  expect(made({ amount, side, date: "2026-01-01" })).toMatchObject({ field: "date" });
  expect(made({ amount, side })).toMatchObject({ problem: "" });
});

it("keeps what a buy was entered as, on the asset's side, while its price stays", () => {
  const s = owned();
  const buy = s.moves.find((m) => m.kind === "buy")!;
  buy.orig = { cur: "USD", amount: 2200, rate: 0.9090909 };
  const bike = s.accounts.find((a) => a.id === "x")!;
  const d = entryDraft(ctxOf(s), buy);
  expect(d.amount).toBe("2000");
  const save = (amount: string) =>
    makeEntry(ctxOf(s), bike, "buy", { ...d, amount, notes: "x" }, buy).entry;
  expect(save("2000")).toMatchObject({ amount: 2000, orig: buy.orig });
  expect(save("1900")).not.toHaveProperty("orig");
});
