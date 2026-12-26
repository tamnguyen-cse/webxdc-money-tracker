import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { dealWord } from "@/components/move-actions";
import { moveTone } from "@/components/move-row";
import {
  CategoryRow,
  MoveDetails,
  SplitBanner,
  crumbOf,
  pageActions,
  startDraft,
} from "@/components/move-sheets";
import { account, group, move, repeat, state } from "@/lib/fixtures";
import type { DealType, Move } from "@/lib/model";
import type { Ctx, Under } from "@/lib/nav";

const entry = move({ id: "m", kind: "lend", from: "bank", to: "d", amount: 5 });
function actions(type: DealType | null, under: Under = {}) {
  const deals = type ? [account({ id: "d", type })] : [];
  const data = state({ accounts: [account({ id: "bank" }), ...deals], moves: [entry] });
  const go = vi.fn();
  const out = pageActions({ data, go } as unknown as Ctx, entry, under, () => {});
  return { ...out, go };
}

describe("an entry's page", () => {
  it("offers only Open while its deal exists, naming what it is", () => {
    for (const [type, label] of [
      ["loan", "Open loan"],
      ["debt", "Open debt"],
      ["investment", "Open investment"],
    ] as const) {
      const out = actions(type);
      expect(out.open?.label).toBe(label);
      expect(out).not.toHaveProperty("onEdit");
      expect(out).not.toHaveProperty("onDelete");
    }
  });

  it("can be deleted once its deal is gone", () => {
    const out = actions(null);
    expect(out).not.toHaveProperty("open");
    expect(out).not.toHaveProperty("onEdit");
    expect(out.onDelete).toBeDefined();
  });

  it("carries the account page it was opened from to the deal", () => {
    const { open: link, go } = actions("debt", { account: "bank" });
    link?.run();
    expect(go).toHaveBeenCalledWith({ kind: "loan", id: "d", account: "bank" });
  });

  it("calls the deal by its type", () => {
    expect([dealWord("loan"), dealWord("debt"), dealWord("investment")]).toEqual([
      "loan",
      "debt",
      "investment",
    ]);
  });
});

describe("a split's parts on the page", () => {
  const m = move({
    id: "split-g",
    from: "bank",
    split: "g",
    parts: [
      { category: "Food", amount: 0.74 },
      { category: "", amount: 0.49 },
    ],
  });
  const rows = (accounts: ReturnType<typeof account>[]) =>
    renderToStaticMarkup(createElement(CategoryRow, { s: state({ accounts }), m }));

  it("shows each part with its amount", () => {
    const out = rows([account({ id: "bank" })]);
    for (const text of ["Food", "€0.74", "Uncategorised", "€0.49"]) expect(out).toContain(text);
  });

  it("shows each part without an amount while the account's currency is unknown", () => {
    const out = rows([]);
    expect(out).toContain("Food");
    expect(out).toContain("Uncategorised");
    expect(out).not.toMatch(/0\.(74|49)/);
  });
});

const splitBanner = (groups: ReturnType<typeof group>[]) =>
  renderToStaticMarkup(createElement(SplitBanner, { s: state({ groups }), id: "g" }));

describe("the banner on a split's transaction", () => {
  it("names the split", () => {
    expect(splitBanner([group()])).toContain("From the split “Trip”. Its amounts are fixed.");
  });

  it("does not say a split it cannot find was deleted: it may not have synced yet", () => {
    expect(splitBanner([])).toContain(
      "From a split that is not on this device. Its amounts are fixed.",
    );
  });
});

const owned = [
  account({ id: "bank" }),
  account({ id: "yen", currency: "JPY" }),
  account({ id: "bike", name: "Bike", type: "asset" }),
  account({ id: "gold", name: "Gold", type: "asset", currency: "JPY" }),
];
const buy = move({ id: "b", kind: "buy", from: "bank", to: "bike", amount: 2000 });
const sell = move({ id: "e", kind: "sell", from: "bike", to: "bank", amount: 1700 });
const lose = move({ id: "e", kind: "lose", from: "bike", amount: 0 });
const upkeep = move({
  id: "u",
  from: "bank",
  asset: "gold",
  amount: 50,
  toAmount: 8000,
  name: "Clean",
});

const offered = (m: Move, accounts: typeof owned, under: Under = {}) => {
  const go = vi.fn();
  const data = state({ accounts, moves: [m] });
  const out = pageActions({ data, go } as unknown as Ctx, m, under, () => {});
  return { ...out, go };
};

describe("an asset's transactions", () => {
  it("offers only Open Asset on its buy, sale or loss, keeping the account page", () => {
    for (const m of [buy, sell, lose]) {
      const { open, onEdit, onDelete, go } = offered(m, owned, { account: "bank" });
      expect(open?.label).toBe("Open asset");
      expect([onEdit, onDelete]).toEqual([undefined, undefined]);
      open?.run();
      expect(go).toHaveBeenCalledWith({ kind: "asset", id: "bike", account: "bank" });
    }
  });

  it("offers only Delete once the asset is gone", () => {
    for (const m of [buy, sell, lose]) {
      const { open, onEdit, onDelete } = offered(m, owned.slice(0, 2));
      expect([open, onEdit]).toEqual([undefined, undefined]);
      expect(onDelete).toBeDefined();
    }
  });

  it("edits upkeep here, and returns to the asset it was opened from", () => {
    const { onEdit, onDelete, go } = offered(upkeep, owned, { asset: "gold", account: "bank" });
    expect(onDelete).toBeDefined();
    onEdit?.();
    const under = { asset: "gold", account: "bank" };
    expect(go).toHaveBeenCalledWith({ kind: "move-edit", id: "u", fromView: true, ...under });
  });

  it("names the page it returns to", () => {
    const s = state({ accounts: owned });
    expect(crumbOf(s, { asset: "bike", account: "bank" })).toBe("Bike");
    expect(crumbOf(s, { account: "bank" })).toBe("bank");
    expect(crumbOf(s, {})).toBe("Summary");
    expect(crumbOf(s, {}, "Daily")).toBe("Daily");
    expect(crumbOf(s, {}, "Finances")).toBe("Finances");
    expect(crumbOf(s, { ledger: true })).toBe("All transactions");
    expect(crumbOf(s, { ledger: true, asset: "bike" })).toBe("Bike");
    const cam = account({ id: "cam", name: "Cameras", type: "collection" });
    expect(crumbOf(state({ accounts: [cam] }), { collection: "cam" })).toBe("Cameras");
  });
});

/* The page's text, one space between elements. */
const page = (moves: Move[], accounts = owned) =>
  renderToStaticMarkup(
    createElement(MoveDetails, { s: state({ accounts, moves }), m: moves[0] as Move }),
  )
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ");

describe("an asset's figures on the page", () => {
  const FOLLOWS = "From an asset. Change it there and this follows.";
  it("names upkeep's asset and its amount there", () => {
    const out = page([upkeep]);
    expect(out).toContain("Asset Gold");
    expect(out).toContain("In JPY ¥8,000");
    expect(out).not.toContain(FOLLOWS);
    expect(page([{ ...upkeep, asset: "bike", toAmount: undefined }])).not.toContain("In EUR");
  });

  it("names the group a cost is shared by", () => {
    const cam = account({ id: "cam", name: "Cameras", type: "collection", currency: "JPY" });
    const out = page([{ ...upkeep, asset: "cam" }], [...owned, cam]);
    expect(out).toContain("Group Cameras");
    expect(out).toContain("In JPY ¥8,000");
  });

  it("says that upkeep's asset is gone, and that a missing account stops an edit", () => {
    const out = page([upkeep], owned.slice(0, 2));
    expect(out).toContain("Its asset isn’t on this device: it was deleted, or hasn’t arrived yet.");
    expect(out).toContain("Asset Removed asset");
    expect(page([upkeep], [])).toContain(
      "Its account hasn't arrived on this device yet".replace("'", "&#x27;"),
    );
  });

  it("shows what a sale booked", () => {
    const out = page([sell, buy]);
    expect(out).toContain(FOLLOWS);
    expect(out).toContain("Asset loss €300.00");
    expect(page([{ ...sell, amount: 2100 }, buy])).toContain("Asset gain €100.00");
  });

  it("books nothing from a sale whose buy is missing, or at the price paid", () => {
    expect(page([sell])).not.toMatch(/Asset (gain|loss)/);
    expect(page([{ ...sell, amount: 2000 }, buy])).not.toMatch(/Asset (gain|loss)/);
  });

  it("marks a buy and a loss as the asset's", () => {
    expect(page([buy])).toContain(FOLLOWS);
    expect(page([lose, buy])).toContain(FOLLOWS);
  });

  it("colours a loss, but not the money of a buy or a sale", () => {
    const s = state({ accounts: owned, moves: [buy, sell] });
    expect(moveTone(s, buy)).toBe("");
    expect(moveTone(s, sell)).toBe("");
    expect(moveTone(state({ accounts: owned, moves: [buy, lose] }), lose)).toContain("red");
    expect(moveTone(s, upkeep)).toContain("red");
  });
});

it("opens a due item with everything filled in but its amount", () => {
  const item = repeat({
    id: "r",
    name: "Power",
    amount: 60,
    toAmount: 66,
    kind: "move",
    to: "yen",
    next: "2027-01-01",
    varies: true,
  });
  const ctx = { data: state({ accounts: owned, repeats: [item] }), rates: null };
  const nav = { kind: "move-edit", id: null, fromView: false, due: "r" } as const;
  const d = startDraft(ctx as unknown as Ctx, nav);
  expect(d).toMatchObject({ kind: "move", name: "Power", date: "2027-01-01", from: "bank" });
  expect(d).toMatchObject({ to: "yen", arrives: "", money: { text: "", inCur: "EUR" } });
});
