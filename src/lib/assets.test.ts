import { expect, it } from "vitest";

import { balanceOf } from "@/lib/accounts";
import {
  type AssetEntry,
  assetById,
  assetEntryProblem,
  assetGain,
  assetSide,
  assetState,
  buyOf,
  endOf,
  openPawns,
  pawnProblem,
  removeAsset,
  removeEnd,
  upkeepOf,
  writeAssetEntry,
} from "@/lib/assets";
import {
  dealById,
  dealDeleteProblem,
  dealState,
  openDeals,
  writeDeal,
  writeEntry,
} from "@/lib/deals";
import { account, move, state } from "@/lib/fixtures";
import { owedNow } from "@/lib/loans";
import type { AppState, Terms } from "@/lib/model";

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
/* Bank holds €5,000; the bike costs €2,000 and takes €200 of upkeep. */
function owned(): AppState {
  const s = state({
    accounts: [account({ id: "bank" }), account({ id: "x", type: "asset", name: "Bike" })],
    moves: [
      move({ id: "start", kind: "adjust", to: "bank", amount: 5000, date: "2026-01-01" }),
      move({ id: "fix", from: "bank", amount: 200, date: "2026-03-01", asset: "x" }),
    ],
  });
  writeAssetEntry(s, "x", entry("buy", "2026-02-01", 2000));
  return s;
}
function pawn(s: AppState, amount = 800, terms: Terms = { earn: "none", payback: "whenever" }) {
  writeDeal(s, {
    id: "d",
    kind: "borrowed",
    person: "Shop",
    currency: "EUR",
    start: "2026-04-01",
    notes: "",
    updated: "",
    terms,
    entries: [],
    pawnOf: "x",
  });
  writeEntry(s, "d", { id: "d1", date: "2026-04-01", kind: "lend", amount, notes: "" }, at(amount));
}
const repay = (s: AppState, amount: number, date = "2026-05-01") =>
  writeEntry(s, "d", { id: "d2", date, kind: "repay", amount, notes: "" }, at(amount));
const lose = (s: AppState) => writeAssetEntry(s, "x", entry("lose", "2026-06-01", 0, NONE));
const get = (s: AppState) => assetState(s, assetById(s, "x")!, DAY);
const bank = (s: AppState) => balanceOf(s, "bank", DAY);

it("follows the spec's motorbike to its sale", () => {
  const s = owned();
  expect(bank(s)).toBe(280000);
  expect(get(s)).toMatchObject({ status: "owning", buy: 200000, upkeep: 20000, ifSold: null });
  assetById(s, "x")!.market = { price: 1900, date: "2026-02-15" };
  expect(get(s)).toMatchObject({ ifSold: -30000, cashLeft: null, result: null });
  writeAssetEntry(s, "x", entry("sell", "2026-06-01", 1700));
  expect(get(s)).toMatchObject({ status: "sold", sell: 170000, result: -50000, ifSold: null });
  expect([bank(s), assetGain(s, "x")]).toEqual([450000, -30000]);
});
it("follows it pawned and never redeemed, and back when the loss is removed", () => {
  const s = owned();
  assetById(s, "x")!.market = { price: 1900, date: "2026-02-15" };
  pawn(s);
  expect(get(s)).toMatchObject({ status: "pawned", owed: 80000, ifSold: -30000, cashLeft: 110000 });
  expect(pawnProblem(s, "x", DAY)).toBe("It has an open pawn debt. Pay that off first.");
  lose(s);
  expect(get(s)).toMatchObject({ status: "lost", owed: 0, result: -140000 });
  expect([bank(s), assetGain(s, "x")]).toEqual([360000, -120000]);
  const debt = dealById(s, "d")!;
  expect(debt.closed).toBe("2026-06-01");
  expect(owedNow(dealState(debt, DAY))).toBe(0);
  expect(openDeals(s)).toEqual([]);
  removeEnd(s, "x");
  expect([get(s).status, openDeals(s).length]).toEqual(["pawned", 1]);
});
it("returns to owning when the pawn is paid off", () => {
  const s = owned();
  pawn(s);
  repay(s, 800);
  expect([get(s).status, pawnProblem(s, "x", DAY)]).toEqual(["owning", ""]);
});
it("loses the full price when it was not pawned, or its pawn was paid off", () => {
  const plain = owned();
  lose(plain);
  const paid = owned();
  pawn(paid);
  repay(paid, 800);
  lose(paid);
  expect([assetGain(plain, "x"), assetGain(paid, "x")]).toEqual([-200000, -200000]);
  expect(dealById(paid, "d")).not.toHaveProperty("closed");
});
it("leaves interest out of the loss, compounded or paid", () => {
  const s = owned();
  pawn(s, 800, { earn: "rate", rate: 120, payback: "whenever", compound: "month" });
  lose(s);
  expect(assetGain(s, "x")).toBe(-120000);
  // €100 paid after 30 days: €78.90 of interest, €21.10 of the €800
  repay(s, 100);
  expect(assetGain(s, "x")).toBe(-122110);
});
it("gains when it was pawned for more than it cost", () => {
  const s = owned();
  pawn(s, 2500);
  lose(s);
  expect(assetGain(s, "x")).toBe(50000);
});
it("keeps one end when two devices close it differently", () => {
  const s = owned();
  writeAssetEntry(s, "x", entry("sell", "2026-06-01", 1700));
  lose(s);
  const ends = s.moves.filter((m) => m.kind === "sell" || m.kind === "lose");
  expect(ends).toEqual([
    expect.objectContaining({ id: "end-x", kind: "lose", from: "x", amount: 0 }),
  ]);
  expect(ends[0]).not.toHaveProperty("to");
});
it("reads records that arrived one without the other", () => {
  const s = owned();
  writeAssetEntry(s, "x", entry("sell", "2026-06-01", 1700));
  const noBuy = { ...s, moves: s.moves.filter((m) => m.kind !== "buy") };
  expect(get(noBuy)).toMatchObject({ status: "sold", buy: null, result: null });
  expect(assetGain(noBuy, "x")).toBeNull();
  const noAsset = { ...s, accounts: s.accounts.filter((a) => a.id !== "x") };
  expect([assetGain(noAsset, "x"), bank(noAsset)]).toEqual([null, 450000]);
  pawn(s);
  expect([get(s).status, openPawns(s, "x", DAY).length]).toEqual(["sold", 1]);
  const early = owned();
  pawn(early);
  lose(early);
  early.accounts = early.accounts.filter((a) => a.id !== "x");
  expect(dealById(early, "d")?.closed).toBe("2026-06-01");
});
it("says why an entry cannot be saved", () => {
  const s = owned();
  const why = (kind: AssetEntry["kind"], date: string, side = at(1)) =>
    assetEntryProblem(s, "x", { kind, date, side }, DAY);
  expect(why("sell", "")).toBe("Pick a date.");
  expect(why("sell", "2026-01-31")).toBe("Pick a date on or after 2026-02-01, when you got it.");
  expect(why("sell", "2026-06-01", NONE)).toBe("Choose the account that received it.");
  expect([why("sell", "2026-06-01"), why("buy", "2026-02-01", NONE)]).toEqual(["", ""]);
  lose(s);
  expect(why("buy", "2026-06-02")).toBe("Pick a date on or before 2026-06-01, when it was lost.");
  removeEnd(s, "x");
  pawn(s);
  expect(why("sell", "2026-06-01")).toBe("It has an open pawn debt. Pay that off first.");
  expect(why("lose", "2026-06-01", NONE)).toBe("");
});
it("goes with its unredeemed debt when deleted, and leaves its upkeep", () => {
  const s = owned();
  pawn(s);
  lose(s);
  expect(dealDeleteProblem(s, "d")).toBe(
    "“Bike” was not redeemed, and its loss is worked out from this debt. Delete the asset instead.",
  );
  removeAsset(s, "x");
  expect(s.accounts.map((a) => a.id)).toEqual(["bank"]);
  expect(s.moves.map((m) => m.id)).toEqual(["start", "fix"]);
  expect(s.moves[1]).not.toHaveProperty("asset");
});
it("leaves a paid-off pawn as an ordinary debt when deleted", () => {
  const s = owned();
  pawn(s);
  repay(s, 800);
  removeAsset(s, "x");
  expect(s.accounts.map((a) => a.id)).toEqual(["bank", "d"]);
  expect(s.accounts[1]).not.toHaveProperty("pawnOf");
});

it("loses the full price when the pawn was paid off on another device after the loss", () => {
  const s = owned();
  pawn(s);
  lose(s);
  repay(s, 800, "2026-06-05");
  expect(assetGain(s, "x")).toBe(-200000);
  expect([bank(s), get(s).owed]).toEqual([280000, 0]);
  // not paid off by the day of the loss, so it was closed then
  expect(dealById(s, "d")?.closed).toBe("2026-06-01");
});
it("keeps both amounts of a buy and a sale in other currencies", () => {
  const s = owned();
  assetById(s, "x")!.currency = "JPY";
  writeAssetEntry(s, "x", entry("buy", "2026-02-01", 300000, at(2000)));
  writeAssetEntry(s, "x", entry("sell", "2026-06-01", 250000, at(1500)));
  const buy = buyOf(s, "x")!;
  const end = endOf(s, "x")!;
  expect(buy).toMatchObject({ id: "buy-x", from: "bank", to: "x", amount: 2000, toAmount: 300000 });
  expect(end).toMatchObject({ from: "x", to: "bank", amount: 250000, toAmount: 1500 });
  expect([assetSide(buy), assetSide(end)]).toEqual([at(2000), at(1500)]);
  expect(get(s)).toMatchObject({ buy: 300000, sell: 250000 });
});
it("records an asset already owned, and keeps the id of the buy it replaces", () => {
  const s = owned();
  buyOf(s, "x")!.id = "other";
  writeAssetEntry(s, "x", entry("buy", "2026-02-02", 1500, NONE));
  expect(s.moves.filter((m) => m.kind === "buy")).toHaveLength(1);
  expect(buyOf(s, "x")).toMatchObject({ id: "other", to: "x", amount: 1500 });
  expect(buyOf(s, "x")).not.toHaveProperty("from");
  expect(assetSide(buyOf(s, "x")!)).toEqual(NONE);
  expect(bank(s)).toBe(480000);
});
it("counts upkeep in the asset's currency, up to the day asked for", () => {
  const s = owned();
  s.moves.push(
    move({ id: "usd", from: "gone", amount: 110, toAmount: 100, date: "2026-04-01", asset: "x" }),
    move({ id: "later", from: "bank", amount: 50, date: "2027-01-01", asset: "x" }),
  );
  expect(upkeepOf(s, "x", DAY).map((m) => m.id)).toEqual(["fix", "usd"]);
  expect(get(s).upkeep).toBe(30000);
  removeAsset(s, "x");
  expect(s.moves.find((m) => m.id === "usd")).not.toHaveProperty("toAmount");
});
it("prefers a sale when hand-edited data also holds a loss, and removes both", () => {
  const s = owned();
  pawn(s);
  s.moves.push(
    move({ id: "l", kind: "lose", from: "x", amount: 0 }),
    move({ id: "s", kind: "sell", from: "x", to: "bank", amount: 1700 }),
  );
  expect([get(s).status, endOf(s, "x")?.id]).toEqual(["sold", "s"]);
  expect(dealById(s, "d")).not.toHaveProperty("closed");
  removeEnd(s, "x");
  expect(get(s).status).toBe("pawned");
});
it("counts a pawn debt in another currency towards nothing", () => {
  const s = owned();
  assetById(s, "x")!.market = { price: 1900, date: "2026-02-15" };
  pawn(s);
  s.accounts.find((a) => a.id === "d")!.currency = "JPY";
  expect(get(s)).toMatchObject({ status: "pawned", owed: 0, cashLeft: null });
  lose(s);
  expect(assetGain(s, "x")).toBe(-200000);
});
it("lets a sale be edited while a pawn from another device is open", () => {
  const s = owned();
  writeAssetEntry(s, "x", entry("sell", "2026-06-01", 1700));
  pawn(s);
  const sale = { kind: "sell" as const, date: "2026-06-02", side: at(1) };
  expect(assetEntryProblem(s, "x", sale, DAY)).toBe("");
});
it("refuses to write an entry for an account that is not an asset", () => {
  expect(() => writeAssetEntry(owned(), "bank", entry("lose", "2026-06-01", 0, NONE))).toThrow(
    "bank",
  );
});
it("refuses to sell what was not redeemed until the loss is deleted", () => {
  const s = owned();
  pawn(s);
  lose(s);
  const sale = { kind: "sell" as const, date: "2026-06-01", side: at(1) };
  expect(assetEntryProblem(s, "x", sale, DAY)).toBe("It was not redeemed. Delete the loss first.");
  repay(s, 800, "2026-06-05");
  expect(assetEntryProblem(s, "x", sale, DAY)).toBe("It is already lost. Delete the loss first.");
});
it("refuses an end of the other kind over the one it has", () => {
  const s = owned();
  const why = (kind: AssetEntry["kind"]) =>
    assetEntryProblem(s, "x", { kind, date: "2026-06-01", side: at(1) }, DAY);
  writeAssetEntry(s, "x", entry("sell", "2026-06-01", 1700));
  expect(why("lose")).toBe("It is already sold. Delete the sale first.");
  expect(why("sell")).toBe("");
  removeEnd(s, "x");
  lose(s);
  expect(why("sell")).toBe("It is already lost. Delete the loss first.");
  expect(why("lose")).toBe("");
});
it("refuses an end before its latest pawn", () => {
  const s = owned();
  pawn(s);
  s.accounts.push({
    ...assetById(s, "x")!,
    id: "d0",
    type: "debt",
    start: "2026-03-01",
    pawnOf: "x",
  });
  const why = (kind: AssetEntry["kind"], date: string) =>
    assetEntryProblem(s, "x", { kind, date, side: at(1) }, DAY);
  const early = "Pick a date on or after 2026-04-01, when it was pawned.";
  expect([why("lose", "2026-03-31"), why("sell", "2026-03-31")]).toEqual([early, early]);
  expect(why("lose", "2026-01-31")).toBe("Pick a date on or after 2026-02-01, when you got it.");
  expect(why("lose", "2026-04-01")).toBe("");
});
it("refuses a sale or a loss dated ahead, but not a buy", () => {
  const s = owned();
  const why = (kind: AssetEntry["kind"], date: string) =>
    assetEntryProblem(s, "x", { kind, date, side: at(1) }, DAY);
  const ahead = "Pick a date up to today.";
  expect([why("sell", "2026-12-25"), why("lose", "2026-12-25")]).toEqual([ahead, ahead]);
  expect([why("sell", DAY), why("lose", DAY), why("buy", "2026-12-25")]).toEqual(["", "", ""]);
});
it("leaves a pawn paid off after the loss as an ordinary debt", () => {
  const s = owned();
  pawn(s);
  lose(s);
  repay(s, 800, "2026-06-05");
  expect(dealDeleteProblem(s, "d")).toBe("");
  removeAsset(s, "x");
  expect(s.accounts.map((a) => a.id)).toEqual(["bank", "d"]);
  expect(s.accounts[1]).not.toHaveProperty("pawnOf");
  expect(s.moves.map((m) => m.id)).toEqual(["start", "fix", "d1", "d2"]);
});
it("removes an unredeemed pawn whose money has not arrived yet", () => {
  const s = owned();
  pawn(s);
  lose(s);
  s.moves = s.moves.filter((m) => m.id !== "d1");
  removeAsset(s, "x");
  expect(s.accounts.map((a) => a.id)).toEqual(["bank"]);
});
it("refuses an end before its pawn was paid off", () => {
  const s = owned();
  pawn(s);
  repay(s, 800, "2026-05-01");
  const why = (kind: AssetEntry["kind"], date: string) =>
    assetEntryProblem(s, "x", { kind, date, side: at(1) }, DAY);
  const early = "Pick a date on or after 2026-05-01, when its pawn was paid off.";
  expect([why("lose", "2026-04-30"), why("sell", "2026-04-30")]).toEqual([early, early]);
  expect([why("lose", "2026-05-01"), why("sell", "2026-05-01")]).toEqual(["", ""]);
  // pawned a second time: the later pawn decides
  s.accounts.push({ ...s.accounts.find((a) => a.id === "d")!, id: "d9", start: "2026-06-01" });
  expect(why("lose", "2026-05-20")).toBe("Pick a date on or after 2026-06-01, when it was pawned.");
  expect(why("lose", "2026-06-01")).toBe("");
});
it("marks an open pawn not redeemed on a day before a part payment", () => {
  const s = owned();
  pawn(s);
  repay(s, 300, "2026-05-01");
  const loss = { kind: "lose" as const, date: "2026-04-15", side: NONE };
  expect(assetEntryProblem(s, "x", loss, DAY)).toBe("");
  // paid in full, but only from a day still ahead
  repay(s, 800, "2026-12-30");
  expect(assetEntryProblem(s, "x", loss, DAY)).toBe("");
});
it("refuses a buy after its earliest pawn", () => {
  const s = owned();
  pawn(s);
  s.accounts.push(
    { ...s.accounts.find((a) => a.id === "d")!, id: "d0", start: "2026-03-01" },
    { ...s.accounts.find((a) => a.id === "d")!, id: "undated", start: "" },
  );
  const why = (date: string) => assetEntryProblem(s, "x", { kind: "buy", date, side: at(1) }, DAY);
  const late = "Pick a date on or before 2026-03-01, when it was pawned.";
  expect([why("2026-03-02"), why("2026-03-01")]).toEqual([late, ""]);
  lose(s);
  expect(why("2026-07-01")).toBe(late);
});
