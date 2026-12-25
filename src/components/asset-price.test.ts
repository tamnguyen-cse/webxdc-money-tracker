import { expect, it } from "vitest";

import { priceProblem, setMarket } from "@/components/asset-price";
import { assetById } from "@/lib/assets";
import { account, state } from "@/lib/fixtures";

const DAY = "2026-12-24";
const owned = (currency: "EUR" | "JPY" = "EUR") =>
  state({ accounts: [account({ id: "x", type: "asset", currency })] });

const why = (text: string, date = DAY) => priceProblem({ text, date }, "EUR", DAY);

it("says why a price cannot be saved", () => {
  expect(why("8+")).toBe("The amount can't be worked out — fix the formula.");
  expect([why("0"), why("-5"), why("0.001")]).toEqual(Array(3).fill("Enter a price above zero."));
  expect(why("1900", "")).toBe("Pick a date.");
  expect(why("1900", "2026-12-25")).toBe("Pick a date up to today.");
  expect([why("1900"), why("  ", "")]).toEqual(["", ""]);
});

it("replaces the last price, and an empty one removes it", () => {
  const s = owned();
  setMarket(s, "x", { text: "1800+100", date: "2026-02-15" });
  setMarket(s, "x", { text: "1850.555", date: DAY });
  expect(assetById(s, "x")?.market).toEqual({ price: 1850.56, date: DAY });
  setMarket(s, "x", { text: " ", date: DAY });
  expect(assetById(s, "x")).not.toHaveProperty("market");
});

it("keeps whole yen", () => {
  const s = owned("JPY");
  expect(priceProblem({ text: "0.4", date: DAY }, "JPY", DAY)).toBe("Enter a price above zero.");
  setMarket(s, "x", { text: "300000.4", date: DAY });
  expect(assetById(s, "x")?.market?.price).toBe(300000);
});
