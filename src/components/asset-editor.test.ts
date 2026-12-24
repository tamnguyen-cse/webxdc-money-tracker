import { expect, it } from "vitest";

import { addAsset, assetDraft, assetProblem } from "@/components/asset-editor";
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
  expect(assetDraft(s, undefined, null)).toMatchObject({
    color: "brown",
    currency: "JPY",
    side: { account: "yen" },
  });
});

it("says what is missing, in order", () => {
  const s = setup();
  delete s.settings.defaultAccount;
  const d = assetDraft(s, undefined, null);
  const why = () => assetProblem(s, d, true, null);
  expect(why()).toBe("Name it first.");
  d.name = "Bike";
  expect(why()).toBe("Enter an amount above zero.");
  d.money = { ...d.money, text: "2000" };
  expect(why()).toBe("Choose an account, or Already owned.");
  d.side = { account: "yen", typed: null };
  expect(why()).toBe("Type the amount in JPY.");
  d.side = { account: "", typed: null };
  d.date = "";
  expect(why()).toBe("Pick a date.");
  d.date = "2026-02-01";
  expect(why()).toBe("");
});

it("adds the asset and its buy together, with what left the account typed when no rate is known", () => {
  const s = setup();
  const d = assetDraft(s, undefined, null);
  d.name = " Bike ";
  d.money = { ...d.money, text: "1000+1000" };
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
