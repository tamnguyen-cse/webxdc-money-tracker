import { describe, expect, it } from "vitest";

import {
  assetPageId,
  collectionPageId,
  fromPage,
  ledgerOpen,
  repeatPageId,
  repeatsOpen,
  topPage,
  underOf,
} from "@/lib/nav";

describe("fromPage", () => {
  it("goes back to the account page when the deal is left", () => {
    expect(fromPage(null, { account: "a" })).toEqual({ kind: "account", id: "a" });
    expect(fromPage(null, {})).toBeNull();
  });

  it("is kept through the deal's page and panes", () => {
    expect(fromPage({ kind: "loan", id: "d" }, { account: "a" })).toEqual({
      kind: "loan",
      id: "d",
      account: "a",
    });
    const pane = { kind: "loan-entry", loan: "d", entry: "repay", id: null } as const;
    expect(fromPage(pane, { account: "a" })).toEqual({ ...pane, account: "a" });
  });

  it("leaves other places alone", () => {
    expect(fromPage({ kind: "help" }, { account: "a", asset: "x" })).toEqual({ kind: "help" });
    expect(fromPage({ kind: "loan", id: "d" }, {})).toEqual({ kind: "loan", id: "d" });
  });

  it("returns to the asset's page first, then to the account's", () => {
    const under = { account: "a", asset: "x" };
    const page = fromPage(null, under);
    expect(page).toEqual({ kind: "asset", id: "x", account: "a" });
    expect(fromPage({ kind: "loan", id: "d" }, under)).toEqual({ kind: "loan", id: "d", ...under });
    expect(fromPage({ kind: "asset-price", id: "x" }, { account: "a" })).toEqual({
      kind: "asset-price",
      id: "x",
      account: "a",
    });
  });

  it("carries only the pages of what it is given, and keeps those `next` already names", () => {
    const from = { kind: "move", id: "m", asset: "x", account: undefined } as const;
    const next = { kind: "move-edit", id: "m", fromView: true, account: "a" } as const;
    expect(fromPage(next, from)).toStrictEqual({ ...next, asset: "x" });
    expect(fromPage({ kind: "asset", id: "x" }, from)).toStrictEqual({ kind: "asset", id: "x" });
  });
});

describe("All transactions", () => {
  it("is returned to, through an asset opened from it", () => {
    const under = { ledger: true, asset: "x" } as const;
    expect(fromPage(null, under)).toEqual({ kind: "asset", id: "x", ledger: true });
    expect(fromPage(null, { ledger: true })).toEqual({ kind: "ledger" });
    expect(fromPage({ kind: "loan", id: "d" }, { ledger: true })).toEqual({
      kind: "loan",
      id: "d",
      ledger: true,
    });
  });

  it("stays open under what it opened", () => {
    expect(ledgerOpen({ kind: "ledger" })).toBe(true);
    expect(ledgerOpen({ kind: "move", id: "m", ledger: true })).toBe(true);
    expect(ledgerOpen({ kind: "move", id: "m" })).toBe(false);
    expect(ledgerOpen(null)).toBe(false);
    expect(topPage({ kind: "ledger" })).toBe("ledger");
  });
});

describe("underOf", () => {
  it("reads the pages a record was opened from", () => {
    expect(underOf({ kind: "move", id: "m", account: "a", ledger: true })).toStrictEqual({
      account: "a",
      ledger: true,
    });
    expect(underOf({ kind: "asset", id: "x" })).toStrictEqual({});
    expect(underOf(null)).toStrictEqual({});
  });
});

describe("assetPageId", () => {
  it("keeps the asset's page under its panes and what it opened", () => {
    expect(assetPageId({ kind: "asset", id: "x" })).toBe("x");
    expect(assetPageId({ kind: "asset-entry", id: "x", entry: "sell" })).toBe("x");
    expect(assetPageId({ kind: "asset-edit", id: "x" })).toBe("x");
    const pawn = { kind: "loan-edit", id: null, fromView: false, pawnOf: "x", asset: "x" } as const;
    expect(assetPageId(pawn)).toBe("x");
    expect(assetPageId({ kind: "move", id: "m", asset: "x" })).toBe("x");
    expect([assetPageId({ kind: "asset-edit", id: null }), assetPageId(null)]).toEqual([
      null,
      null,
    ]);
  });
});

describe("topPage", () => {
  it("is the page a form lies over, and the editor over any page", () => {
    expect(topPage({ kind: "set-balance", id: "a" })).toBe("account");
    expect(topPage({ kind: "move", id: "m", account: "a" })).toBe("move");
    expect(topPage({ kind: "expense-edit", group: "g", id: null })).toBe("group");
    expect(topPage({ kind: "asset-edit", id: "x" })).toBe("editor");
  });

  it("is none for Settings' panes or when nothing is open", () => {
    expect([topPage({ kind: "help" }), topPage(null)]).toEqual([null, null]);
  });
});

describe("a group's page", () => {
  it("is returned to, through an asset opened from it", () => {
    expect(fromPage(null, { collection: "cam", asset: "x" })).toEqual({
      kind: "asset",
      id: "x",
      collection: "cam",
    });
    expect(fromPage(null, { collection: "cam" })).toEqual({ kind: "collection", id: "cam" });
    expect(underOf({ kind: "move", id: "m", collection: "cam" })).toEqual({ collection: "cam" });
  });

  it("stays under its own panes and what it opened", () => {
    expect(collectionPageId({ kind: "collection", id: "cam" })).toBe("cam");
    expect(collectionPageId({ kind: "collection-edit", id: "cam" })).toBe("cam");
    expect(collectionPageId({ kind: "collection-assets", id: "cam" })).toBe("cam");
    expect(collectionPageId({ kind: "asset", id: "x", collection: "cam" })).toBe("cam");
    expect(collectionPageId({ kind: "asset", id: "x" })).toBeNull();
    expect(collectionPageId(null)).toBeNull();
    expect(topPage({ kind: "collection-assets", id: "cam" })).toBe("collection");
    expect(topPage({ kind: "collection-edit", id: "cam" })).toBe("editor");
  });
});

describe("a repeating item's page", () => {
  it("is returned to from a transaction it made, then the page it was opened from", () => {
    const made = { repeat: "r", account: "a" };
    expect(fromPage(null, made)).toEqual({ kind: "repeat", id: "r", account: "a" });
    expect(fromPage(null, { account: "a" })).toEqual({ kind: "account", id: "a" });
    expect(fromPage(null, { repeat: "r", repeats: true })).toEqual({
      kind: "repeat",
      id: "r",
      repeats: true,
    });
    expect(fromPage(null, { repeats: true })).toEqual({ kind: "repeats" });
    expect(fromPage({ kind: "repeat-edit", id: "r" }, { repeats: true })).toEqual({
      kind: "repeat-edit",
      id: "r",
      repeats: true,
    });
  });

  it("stays under its editor and what it opened", () => {
    expect(repeatPageId({ kind: "repeat", id: "r" })).toBe("r");
    expect(repeatPageId({ kind: "repeat-edit", id: "r" })).toBe("r");
    expect(repeatPageId({ kind: "move", id: "m", repeat: "r" })).toBe("r");
    expect(repeatPageId({ kind: "move", id: "m" })).toBeNull();
    expect(repeatsOpen({ kind: "repeats" })).toBe(true);
    expect(repeatsOpen({ kind: "move", id: "m", repeat: "r", repeats: true })).toBe(true);
    expect(repeatsOpen({ kind: "repeat", id: "r" })).toBe(false);
    expect([topPage({ kind: "repeats" }), topPage({ kind: "repeat", id: "r" })]).toEqual([
      "repeats",
      "repeat",
    ]);
    expect(topPage({ kind: "repeat-edit", id: "r" })).toBe("editor");
  });
});
