import { describe, expect, it } from "vitest";

import { bandFigures } from "@/components/daily-view";
import { account, move, state } from "@/lib/fixtures";

const old = { archived: "2026-12-01" };
const books = (currency: "EUR" | "USD", amount: number) =>
  state({
    accounts: [account({ id: "bank" }), account({ id: "old", currency, ...old })],
    moves: amount ? [move({ id: "m", kind: "income", to: "old", amount })] : [],
  });

describe("money left in archived accounts", () => {
  it("is shown, converted like the total", () => {
    expect(bandFigures(books("EUR", 50), null).archived).toBe("€50.00 in archived accounts");
    expect(bandFigures(books("USD", 50), { USD: 2 }).archived).toBe("€25.00 in archived accounts");
  });

  it("is not shown when they hold nothing", () => {
    expect(bandFigures(books("EUR", 0), null).archived).toBe("");
  });

  it("is noted when it has no rate", () => {
    const out = bandFigures(books("USD", 50), null);
    expect(out.archived).toBe("");
    expect(out.note).toContain("The archived figure leaves out 1 account (no exchange rate yet).");
  });
});
