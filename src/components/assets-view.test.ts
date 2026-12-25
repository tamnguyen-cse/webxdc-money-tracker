import { describe, expect, it } from "vitest";

import { assetList, assetSummary } from "@/components/assets-view";
import { account, state } from "@/lib/fixtures";
import type { Account } from "@/lib/model";

it("counts the assets, with the prices that had no rate before the archived ones", () => {
  expect(assetSummary({ count: 0, archived: 0, missing: 0 })).toBe("Things you own");
  expect(assetSummary({ count: 3, archived: 1, missing: 2 })).toBe(
    "3 assets · 2 prices have no rate · 1 archived",
  );
  expect(assetSummary({ count: 1, archived: 0, missing: 1 })).toBe("1 asset · 1 price has no rate");
});

const asset = (id: string, over: Partial<Account> = {}) => account({ id, type: "asset", ...over });

const holding = (archived?: string) =>
  state({
    accounts: [
      account({ id: "cam", name: "Cameras", type: "collection", ...(archived && { archived }) }),
      asset("leica", { collection: "cam" }),
      asset("canon", { collection: "cam", archived: "2026-12-01" }),
      asset("bike"),
      asset("lens", { collection: "gone" }),
      account({ id: "bank" }),
    ],
  });

describe("the list of assets and groups", () => {
  const ids = (f = {}, s = holding()) =>
    assetList(s, { q: "", shelf: false, sort: "name", ...f }).map((a) => a.id);

  it("holds the groups and the assets in none, one whose group is not here included", () => {
    expect(ids()).toEqual(["bike", "cam", "lens"]);
  });

  it("finds an asset inside a group", () => {
    expect(ids({ q: "leica" })).toEqual(["leica"]);
    expect(ids({ q: "CAMERAS" })).toEqual(["cam"]);
  });

  it("shelves every archived asset, grouped or not", () => {
    expect(ids({ shelf: true })).toEqual(["canon"]);
  });

  it("shelves an archived group, and finds what it holds only there", () => {
    const s = holding("2026-12-02");
    expect(ids({}, s)).toEqual(["bike", "lens"]);
    expect(ids({ shelf: true }, s)).toEqual(["cam", "canon"]);
    expect(ids({ q: "leica" }, s)).toEqual([]);
    expect(ids({ q: "leica", shelf: true }, s)).toEqual(["leica"]);
  });
});
