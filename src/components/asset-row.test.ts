import { describe, expect, it } from "vitest";

import { assetFigure, assetLine } from "@/components/asset-row";
import { account, move, state } from "@/lib/fixtures";
import type { Account, Move } from "@/lib/model";

const bike = account({ id: "x", type: "asset", name: "Bike" });
const priced: Account = { ...bike, market: { price: 1900, date: "2026-04-01" } };
const buy = move({ id: "buy-x", kind: "buy", to: "x", amount: 2000, date: "2026-02-01" });
const upkeep = move({ id: "u", kind: "spend", from: "w", asset: "x", amount: 200 });
const sale = move({ id: "end-x", kind: "sell", from: "x", to: "w", amount: 1700 });
const pawn = account({
  id: "p",
  type: "debt",
  person: "Ali",
  pawnOf: "x",
  start: "2026-03-01",
  terms: { earn: "none", payback: "due", due: "2026-12-20" },
});
const lent = move({ id: "l", kind: "lend", from: "p", amount: 800, date: "2026-03-01" });

const read = (a: Account, moves: Move[], asOf = "2026-12-05", others: Account[] = []) => {
  const s = state({ accounts: [account({ id: "w" }), a, ...others], moves });
  return [assetFigure(s, a, asOf), assetLine(s, a, asOf)];
};

const pawnedLine = (asOf: string) => read(priced, [buy, lent], asOf, [pawn])[1];

describe("an asset's row", () => {
  it("shows its price and since when it is yours", () => {
    expect(read(bike, [buy])).toEqual(["€2,000.00", "since 01 Feb"]);
  });

  it("estimates with a market price", () => {
    expect(read(priced, [buy, upkeep])).toEqual(["€2,000.00", "about −€300.00 if sold now"]);
  });

  it("says when the pawn is due, or that it is overdue", () => {
    expect(pawnedLine("2026-12-05")).toBe("about −€100.00 if sold now · pawn due 20 Dec");
    expect(pawnedLine("2026-12-21")).toBe("about −€100.00 if sold now · pawn overdue");
  });

  it("shows the result once it has ended", () => {
    expect(read(priced, [buy, upkeep, sale])).toEqual(["−€500.00", "sold 01 Dec"]);
    const loss = move({ id: "end-x", kind: "lose", from: "x", amount: 0 });
    expect(read(bike, [buy, loss])).toEqual(["−€2,000.00", "lost 01 Dec"]);
  });

  it("shows a gain with its sign", () => {
    expect(read(bike, [buy, { ...sale, amount: 2100 }])[0]).toBe("+€100.00");
  });

  it("makes nothing up while its buy is missing", () => {
    expect(read(priced, [])).toEqual(["—", ""]);
    expect(read(bike, [sale])[0]).toBe("—");
  });
});
