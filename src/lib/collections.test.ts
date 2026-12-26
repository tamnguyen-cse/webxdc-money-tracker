import { describe, expect, it } from "vitest";

import { currencyLocked } from "@/lib/accounts";
import { assetById, assetsOf, writeAssetEntry } from "@/lib/assets";
import {
  collectionArchiveProblem,
  collectionById,
  collectionOf,
  collectionState,
  costTarget,
  endDeleteProblem,
  membersOf,
  removeCollection,
  setMembers,
} from "@/lib/collections";
import { writeDeal, writeEntry } from "@/lib/deals";
import { account, move, state } from "@/lib/fixtures";
import { type Account, type AppState, today } from "@/lib/model";

const DAY = "2026-12-24";
const NONE = { account: "", amount: 0 };

const cam = account({ id: "cam", type: "collection", name: "Cameras" });

type Bought = { price: number; upkeep?: number; market?: number } & Partial<
  Omit<Account, "market">
>;

/* An asset of the group with its buy and, where given, its upkeep and market price. */
function buy(s: AppState, id: string, { price, upkeep, market, ...over }: Bought): void {
  s.accounts.push(
    account({
      id,
      type: "asset",
      collection: "cam",
      ...(market ? { market: { price: market, date: "2026-12-01" } } : {}),
      ...over,
    }),
  );
  writeAssetEntry(s, id, { kind: "buy", date: "2026-02-01", amount: price, side: NONE, notes: "" });
  if (upkeep) {
    s.moves.push(
      move({ id: `fix-${id}`, from: "bank", asset: id, amount: upkeep, date: "2026-03-01" }),
    );
  }
}
const sell = (s: AppState, id: string, amount: number) =>
  writeAssetEntry(s, id, {
    kind: "sell",
    date: "2026-06-01",
    amount,
    side: { account: "bank", amount },
    notes: "",
  });

/* The spec's example: two sold (one of them archived), two owned, €180 of shared costs. */
function cameras(): AppState {
  const s = state({ accounts: [account({ id: "bank" }), structuredClone(cam)] });
  buy(s, "a", { price: 1000, upkeep: 50 });
  sell(s, "a", 1300);
  buy(s, "b", { price: 200, archived: "2026-07-01" });
  sell(s, "b", 200);
  buy(s, "c", { price: 1900, upkeep: 50, market: 2100 });
  buy(s, "d", { price: 1000, market: 1000 });
  s.moves.push(
    move({ id: "film", from: "bank", asset: "cam", amount: 30, date: "2026-04-01" }),
    move({ id: "cover", from: "bank", asset: "cam", amount: 150, date: "2026-05-01" }),
  );
  return s;
}

function changed(edit: (s: AppState) => void): AppState {
  const s = cameras();
  edit(s);
  return s;
}
const read = (s: AppState) => collectionState(s, cam, DAY);
const unprice = (s: AppState, id: string) => delete assetById(s, id)!.market;

describe("a group's figures", () => {
  it("adds up the spec's example, archived assets and shared costs included", () => {
    expect(read(cameras())).toEqual({
      owned: 2,
      sold: 2,
      lost: 0,
      spent: 438000,
      shared: 18000,
      gotBack: 150000,
      stillOwned: 295000,
      gain: 25000,
      endedCost: 125000,
      ifAllSold: 22000,
      result: null,
      unpriced: 0,
      foreign: 0,
      unarrived: 0,
    });
  });

  it("leaves an owned asset without a price out of the estimate on both sides", () => {
    // 150000 + 210000 − (438000 − 100000)
    const noPrice = read(changed((s) => unprice(s, "d")));
    expect(noPrice).toMatchObject({ unpriced: 1, ifAllSold: 22000, spent: 438000 });
  });

  it("has no estimate when nothing owned has a price", () => {
    const noPrices = read(changed((s) => [unprice(s, "c"), unprice(s, "d")]));
    expect(noPrices).toMatchObject({ unpriced: 2, ifAllSold: null });
  });

  it("has a result once nothing is owned", () => {
    // 460000 − 438000
    const allSold = read(changed((s) => [sell(s, "c", 2100), sell(s, "d", 1000)]));
    expect(allSold).toMatchObject({ owned: 0, ifAllSold: null, result: 22000 });
  });

  it("has neither before it holds anything", () => {
    const empty = state({ accounts: [cam] });
    expect(read(empty)).toMatchObject({ spent: 0, gain: null, ifAllSold: null, result: null });
  });

  it("counts a shared cost only from its date", () => {
    const ahead = changed((s) =>
      s.moves.push(move({ id: "l", from: "bank", asset: "cam", amount: 9, date: "2027-01-01" })),
    );
    expect(read(ahead).shared).toBe(18000);
  });

  it("reads a shared cost paid in another currency in the group's", () => {
    const paid = move({ id: "l", from: "usd", asset: "cam", amount: 20, toAmount: 10 });
    expect(read(changed((s) => s.moves.push(paid))).shared).toBe(19000);
  });
});

const dollars = () => changed((s) => buy(s, "u", { price: 500, currency: "USD" }));

describe("what cannot be added up", () => {
  it("leaves out an asset in another currency, from earlier data, and says so", () => {
    expect(read(dollars())).toMatchObject({
      owned: 3,
      foreign: 1,
      unarrived: 0,
      unpriced: 0,
      spent: 438000,
      stillOwned: 295000,
    });
  });

  it("leaves out an asset whose buy has not arrived", () => {
    const noBuy = changed((s) => {
      s.moves = s.moves.filter((m) => m.id !== "buy-a");
    });
    expect(read(noBuy)).toMatchObject({
      sold: 2,
      unarrived: 1,
      foreign: 0,
      spent: 333000,
      gotBack: 20000,
    });
  });

  it("has no result from sales it cannot count", () => {
    const s = state({ accounts: [account({ id: "bank" }), cam] });
    buy(s, "u", { price: 500, currency: "USD" });
    sell(s, "u", 700);
    expect(read(s)).toMatchObject({ sold: 1, foreign: 1, gain: null, result: null });
  });
});

it("counts the pawn money kept on an asset not redeemed as got back", () => {
  const s = state({ accounts: [account({ id: "bank" }), cam] });
  buy(s, "x", { price: 2000 });
  writeDeal(s, {
    id: "p",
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
  const lent = { id: "p1", date: "2026-04-01", kind: "lend" as const, amount: 800, notes: "" };
  writeEntry(s, "p", lent, { account: "bank", amount: 800 });
  writeAssetEntry(s, "x", { kind: "lose", date: "2026-06-01", amount: 0, side: NONE, notes: "" });
  expect(read(s)).toMatchObject({ lost: 1, gotBack: 80000, gain: -120000, result: -120000 });
});

const soldOnly = () => changed((s) => setMembers(s, "cam", { add: [], remove: ["c", "d"] }));

describe("archiving", () => {
  it("waits until nothing is owned", () => {
    expect(collectionArchiveProblem(cameras(), "cam", DAY)).toBe(
      "It still holds 2 things you own. Sell them or move them out first.",
    );
    const one = changed((s) => sell(s, "c", 2100));
    expect(collectionArchiveProblem(one, "cam", DAY)).toBe(
      "It still holds 1 thing you own. Sell it or move it out first.",
    );
    expect(collectionArchiveProblem(soldOnly(), "cam", DAY)).toBe("");
  });

  it("keeps a sale inside an archived group", () => {
    const s = soldOnly();
    collectionById(s, "cam")!.archived = DAY;
    expect(endDeleteProblem(s, "a")).toBe(
      "Its group “Cameras” is archived. Restore the group first.",
    );
    expect(endDeleteProblem(cameras(), "a")).toBe("");
  });
});

it("deletes a group without its assets or transactions", () => {
  const s = cameras();
  s.moves.push(
    move({ id: "usd-film", from: "usd", asset: "cam", amount: 20, toAmount: 10 }),
    move({ id: "own", from: "bank", asset: "c", amount: 1 }),
  );
  const moves = s.moves.length;
  removeCollection(s, "cam");
  expect(assetsOf(s)).toHaveLength(4);
  expect(s.moves).toHaveLength(moves);
  expect(s.accounts.some((a) => a.collection || a.id === "cam")).toBe(false);
  expect(s.moves.some((m) => m.asset === "cam")).toBe(false);
  expect(s.moves.find((m) => m.id === "usd-film")).not.toHaveProperty("toAmount");
  expect(s.moves.find((m) => m.id === "own")?.asset).toBe("c");
});

it("moves only the assets that changed", () => {
  const s = changed((x) => buy(x, "x", { price: 1, collection: "lenses" }));
  setMembers(s, "cam", { add: ["x", "c"], remove: ["d"] });
  expect(membersOf(s, "cam").map((a) => a.id)).toEqual(["a", "b", "c", "x"]);
  expect(assetById(s, "x")!.updated).toBe(today());
  expect(assetById(s, "d")).not.toHaveProperty("collection");
  expect(assetById(s, "c")!.updated).toBe("2026-12-01");
});

it("finds the group of an asset and what a cost is booked on", () => {
  const s = changed((x) => buy(x, "x", { price: 1, collection: "gone" }));
  expect(collectionOf(s, assetById(s, "a")!)?.id).toBe("cam");
  expect(collectionOf(s, assetById(s, "x")!)).toBeUndefined();
  expect([costTarget(s, "cam")?.id, costTarget(s, "a")?.id]).toEqual(["cam", "a"]);
  expect([costTarget(s, "bank"), costTarget(s, undefined)]).toEqual([undefined, undefined]);
});

it("fixes a group's currency once it has an asset or a shared cost", () => {
  const s = state({ accounts: [account({ id: "bank" }), structuredClone(cam)] });
  expect(currencyLocked(s, "cam")).toBe(false);
  buy(s, "x", { price: 1 });
  expect(currencyLocked(s, "cam")).toBe(true);
  s.accounts = s.accounts.filter((a) => a.id !== "x");
  s.moves = [move({ id: "film", from: "bank", asset: "cam" })];
  expect(currencyLocked(s, "cam")).toBe(true);
});

it("takes in only assets in the group's currency, and lets any other go", () => {
  const s = dollars();
  buy(s, "v", { price: 1, currency: "USD", collection: undefined });
  setMembers(s, "cam", { add: ["v"], remove: [] });
  expect(assetById(s, "v")!.collection).toBeUndefined();
  setMembers(s, "cam", { add: [], remove: ["u"] });
  expect(assetById(s, "u")).not.toHaveProperty("collection");
});
