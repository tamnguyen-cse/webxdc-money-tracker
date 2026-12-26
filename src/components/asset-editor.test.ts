import { expect, it } from "vitest";

import {
  addAsset,
  assetDraft,
  assetProblem,
  editAsset,
  withGroup,
} from "@/components/asset-editor";
import { balanceOf } from "@/lib/accounts";
import { assetById, buyOf } from "@/lib/assets";
import { account, state } from "@/lib/fixtures";

const DAY = "2026-12-24";
const setup = () =>
  state({
    accounts: [account({ id: "bank" }), account({ id: "yen", currency: "JPY" })],
    settings: { currency: "EUR", categories: [], defaultAccount: "bank" },
  });

it("starts a new asset brown, in the paying account's currency", () => {
  const s = setup();
  s.settings.defaultAccount = "yen";
  expect(assetDraft(s, undefined)).toMatchObject({
    color: "brown",
    currency: "JPY",
    side: { account: "yen" },
  });
});

it("says what is missing, in order", () => {
  const s = setup();
  delete s.settings.defaultAccount;
  const d = assetDraft(s, undefined);
  const why = () => assetProblem(s, d, true, null);
  expect(why()).toBe("Name it first.");
  d.name = "Bike";
  expect(why()).toBe("Enter an amount above zero.");
  d.amount = "2000";
  expect(why()).toBe("Choose an account, or Already owned.");
  d.side = { account: "yen", typed: null };
  expect(why()).toBe("Type the amount in JPY.");
  d.side = { account: "", typed: null };
  d.date = "";
  expect(why()).toBe("Pick a date.");
  d.date = "2026-02-01";
  expect(why()).toBe("");
});

it("adds the asset and its buy together, with the paid amount typed when there is no rate", () => {
  const s = setup();
  const d = assetDraft(s, undefined);
  d.name = " Bike ";
  d.amount = "1000+1000";
  d.date = "2026-02-01";
  d.side = { account: "yen", typed: "340000" };
  addAsset(s, "x", d, null);
  expect(assetById(s, "x")).toMatchObject({ name: "Bike", type: "asset", currency: "EUR" });
  expect(buyOf(s, "x")).toMatchObject({
    from: "yen",
    amount: 340000,
    toAmount: 2000,
    expr: { amount: "1000+1000" },
  });
  expect(balanceOf(s, "yen", DAY)).toBe(-340000);
  expect(s.settings.defaultAccount).toBe("bank");
});

it("keeps a group that is not on this device, and drops one set to None", () => {
  const s = state({ accounts: [account({ id: "x", type: "asset", collection: "gone" })] });
  const opened = assetDraft(s, assetById(s, "x"));
  editAsset(s, "x", { ...opened, name: "Leica" });
  expect(assetById(s, "x")).toMatchObject({ name: "Leica", collection: "gone" });
  editAsset(s, "x", { ...opened, collection: "" });
  expect(assetById(s, "x")).not.toHaveProperty("collection");
});

const cam = account({ id: "cam", name: "Cameras", type: "collection", currency: "USD" });

it("starts a new asset in the group it is added from, in the group's currency", () => {
  const s = setup();
  s.accounts.push(cam);
  const d = assetDraft(s, undefined, "cam");
  expect(d).toMatchObject({ collection: "cam", currency: "USD", currencySet: true });
  addAsset(s, "x", { ...d, name: "Leica", amount: "1000" }, null);
  expect(assetById(s, "x")).toMatchObject({ collection: "cam", currency: "USD" });
  addAsset(s, "y", { ...assetDraft(s, undefined), name: "Bike" }, null);
  expect(assetById(s, "y")).not.toHaveProperty("collection");
});

it("takes the currency of a group once one is chosen for a new asset", () => {
  const s = setup();
  s.accounts.push(cam);
  expect(withGroup(s, "cam")).toEqual({ collection: "cam", currency: "USD", currencySet: true });
  expect(withGroup(s, "")).toEqual({ collection: "" });
  expect(withGroup(s, "gone")).toEqual({ collection: "gone" });
});
