import { describe, expect, it } from "vitest";

import { assetPageId, fromPage, topPage } from "@/lib/nav";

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
