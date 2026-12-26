import { describe, expect, it } from "vitest";

import { assetActions, deleteDetail, historyOf } from "@/components/asset-view";
import { assetById, writeAssetEntry } from "@/lib/assets";
import { writeDeal, writeEntry } from "@/lib/deals";
import { account, move, repeat, state } from "@/lib/fixtures";
import type { AppState } from "@/lib/model";

const DAY = "2026-12-24";
const NONE = { account: "", amount: 0 };
const bank = (amount: number) => ({ account: "bank", amount });

function owned(): AppState {
  const s = state({
    accounts: [
      account({ id: "bank", name: "Bank" }),
      account({ id: "x", type: "asset", name: "Bike" }),
    ],
  });
  const buy = { kind: "buy" as const, date: "2026-02-01", amount: 2000, notes: "" };
  writeAssetEntry(s, "x", { ...buy, side: bank(2000) });
  return s;
}
function pawn(s: AppState, withMoney = true) {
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
  if (!withMoney) return;
  const lend = { id: "d1", date: "2026-04-01", kind: "lend" as const, amount: 800, notes: "" };
  writeEntry(s, "d", lend, bank(800));
}
const lose = (s: AppState) =>
  writeAssetEntry(s, "x", { kind: "lose", date: "2026-06-01", amount: 0, side: NONE, notes: "" });
const detail = (s: AppState) => deleteDetail(s, assetById(s, "x")!);
const rows = (s: AppState) =>
  historyOf(s, assetById(s, "x")!, DAY).map((r) => [r.title, r.detail, r.amount]);

it("offers what each status allows", () => {
  expect(assetActions("owning", false)).toEqual([
    "Sell",
    "Pawn",
    "Mark as lost",
    "Set market price",
  ]);
  expect(assetActions("pawned", false)).toEqual(["Not redeemed", "Add upkeep", "Set market price"]);
  expect(assetActions("sold", false)).toEqual(["Add upkeep"]);
  expect(assetActions("lost", true)).toEqual([]);
});

describe("deleteDetail", () => {
  it("says that a repeating cost goes on, until it has ended", () => {
    const s = owned();
    const goesOn = "Its repeating costs go on as plain spending.";
    s.repeats.push(repeat({ id: "r", asset: "x" }));
    expect(detail(s)).toContain(goesOn);
    s.repeats[0]!.end = "2026-12-05";
    expect(detail(s)).not.toContain(goesOn);
  });

  it("names what goes, the balances that change, and the upkeep that stays", () => {
    const s = owned();
    expect(detail(s)).toBe("Its buy goes with it, and the balance of Bank changes.");
    writeAssetEntry(s, "x", {
      kind: "sell",
      date: "2026-06-01",
      amount: 1700,
      side: bank(1700),
      notes: "",
    });
    s.moves.push(move({ id: "fix", from: "bank", amount: 200, asset: "x" }));
    expect(detail(s)).toBe(
      "Its buy and sale go with it, and the balance of Bank changes. " +
        "Its upkeep stays as spending.",
    );
  });
  it("says that an unredeemed pawn debt goes too", () => {
    const s = owned();
    pawn(s);
    lose(s);
    expect(detail(s)).toBe(
      "Its buy and loss go with it, and the balance of Bank changes. " +
        "Its unredeemed pawn debt goes too.",
    );
  });
  it("counts two unredeemed pawn debts", () => {
    const s = owned();
    pawn(s);
    s.accounts.push({ ...s.accounts.find((a) => a.id === "d")!, id: "e" });
    lose(s);
    expect(detail(s)).toMatch(/Its unredeemed pawn debts go too\.$/);
  });
  it("is empty when the asset has no records here", () => {
    const s = owned();
    s.moves = [];
    expect(detail(s)).toBe("");
  });
});

describe("historyOf", () => {
  it("lists its buy, pawns and end, newest first", () => {
    const s = owned();
    pawn(s);
    expect(rows(s)).toEqual([
      ["Pawned to Shop", "01 Apr · Open", "€800.00"],
      ["Bought", "01 Feb · from Bank", "€2,000.00"],
    ]);
    lose(s);
    expect(rows(s)).toEqual([
      ["Lost", "01 Jun", "−€1,200.00"],
      ["Pawned to Shop", "01 Apr · Not redeemed", "€800.00"],
      ["Bought", "01 Feb · from Bank", "€2,000.00"],
    ]);
  });
  it("shows what is here when the buy or a pawn's money has not arrived", () => {
    const s = owned();
    pawn(s, false);
    s.moves = [];
    expect(rows(s)).toEqual([["Pawned to Shop", "01 Apr · Open", "—"]]);
    lose(s);
    expect(rows(s)[0]).toEqual(["Lost", "01 Jun", "—"]);
  });
});
