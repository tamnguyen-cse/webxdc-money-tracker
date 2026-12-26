import { describe, expect, it } from "vitest";

import { accountOptions, assetName, assetOptions, collectionOptions } from "@/components/pickers";
import { account, state } from "@/lib/fixtures";

const s = state({
  accounts: [account({ id: "bank" }), account({ id: "old", archived: "2026-12-01" })],
});
const bank = { value: "bank", label: "bank" };

describe("accountOptions", () => {
  it("asks for a choice when there is no value and no `none`", () => {
    expect(accountOptions(s, "")).toEqual([{ value: "", label: "Choose an account" }, bank]);
  });

  it("labels the empty value with `none`", () => {
    expect(accountOptions(s, "", "Not from an account")).toEqual([
      { value: "", label: "Not from an account" },
      bank,
    ]);
  });

  it("offers only the accounts in use beside a live value", () => {
    expect(accountOptions(s, "bank")).toEqual([bank]);
  });

  it("keeps the record's archived account", () => {
    expect(accountOptions(s, "old")).toEqual([bank, { value: "old", label: "old" }]);
  });

  it("keeps an account that has not arrived by sync", () => {
    expect(accountOptions(s, "gone")).toEqual([bank, { value: "gone", label: "Removed account" }]);
  });
});

describe("assetOptions", () => {
  const owned = state({
    accounts: [
      account({ id: "bank" }),
      account({ id: "bike", type: "asset" }),
      account({ id: "phone", type: "asset", archived: "2026-12-01" }),
    ],
  });
  const none = { value: "", label: "None" };
  const bike = { value: "bike", label: "bike" };

  it("offers none and the assets in use", () => {
    expect(assetOptions(owned, "")).toEqual([none, bike]);
    expect(assetOptions(owned, "bike")).toEqual([none, bike]);
    expect(assetOptions(s, "")).toEqual([none]);
  });

  it("keeps the record's own, archived or not here", () => {
    expect(assetOptions(owned, "phone")).toEqual([none, bike, { value: "phone", label: "phone" }]);
    expect(assetOptions(owned, "gone")).toEqual([
      none,
      bike,
      { value: "gone", label: "Removed asset" },
    ]);
  });
});

describe("assetOptions with groups", () => {
  const grouped = state({
    accounts: [
      account({ id: "bike", type: "asset" }),
      account({ id: "cam", name: "Cameras", type: "collection" }),
      account({ id: "lens", name: "Lenses", type: "collection", archived: "2026-12-01" }),
    ],
  });
  const listed = [
    { value: "", label: "None" },
    { value: "cam", label: "Cameras", group: "Groups" },
    { value: "bike", label: "bike", group: "Assets" },
  ];

  it("lists the groups in use before the assets", () => {
    expect(assetOptions(grouped, "")).toEqual(listed);
  });

  it("keeps the record's own group once it is archived", () => {
    expect(assetOptions(grouped, "lens")).toContainEqual({
      value: "lens",
      label: "Lenses",
      group: "Groups",
    });
  });

  it("names a group as it names an asset", () => {
    expect([assetName(grouped, "cam"), assetName(grouped, "bike")]).toEqual(["Cameras", "bike"]);
  });
});

it("offers the groups in use, and the asset's own when it is archived or not here", () => {
  const grouped = state({
    accounts: [
      account({ id: "cam", name: "Cameras", type: "collection" }),
      account({ id: "lens", name: "Lenses", type: "collection", archived: "2026-12-01" }),
    ],
  });
  const inUse = [
    { value: "", label: "None" },
    { value: "cam", label: "Cameras" },
  ];
  expect(collectionOptions(grouped, "")).toEqual(inUse);
  expect(collectionOptions(grouped, "lens")).toEqual([
    ...inUse,
    { value: "lens", label: "Lenses" },
  ]);
  expect(collectionOptions(grouped, "gone")).toEqual([
    ...inUse,
    { value: "gone", label: "Removed group" },
  ]);
});

it("offers a saved asset only the groups in its currency, and its own", () => {
  const mixed = state({
    accounts: [
      account({ id: "eur", type: "collection" }),
      account({ id: "usd", type: "collection", currency: "USD" }),
    ],
  });
  const ids = (value: string) => collectionOptions(mixed, value, "EUR").map((o) => o.value);
  expect(ids("")).toEqual(["", "eur"]);
  expect(ids("usd")).toEqual(["", "eur", "usd"]);
});
