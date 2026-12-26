import { describe, expect, it } from "vitest";

import { type AccountFilter, accountList, bandFigures } from "@/components/daily-view";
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

describe("the list of accounts", () => {
  const s = state({
    accounts: [
      account({ id: "bank", name: "Bank" }),
      account({ id: "cash", name: "Cash", purpose: "Market days" }),
      account({ id: "home", name: "Apartment", type: "fund" }),
      account({ id: "old", name: "Old", archived: "2026-12-01" }),
      account({ id: "bike", name: "Bike", type: "asset" }),
    ],
    settings: { currency: "EUR", categories: [], defaultAccount: "cash" },
  });
  const all = { q: "", type: "", shelf: false, sort: "name" } as const;
  const ids = (f: Partial<AccountFilter>) => accountList(s, { ...all, ...f }).map((a) => a.id);

  it("puts the default first, then sorts the rest", () => {
    expect(ids({})).toEqual(["cash", "home", "bank"]);
  });

  it("searches the name and the purpose", () => {
    expect(ids({ q: "market" })).toEqual(["cash"]);
    expect(ids({ q: "BANK" })).toEqual(["bank"]);
  });

  it("filters by type, and shows only archived ones on the shelf", () => {
    expect(ids({ type: "fund" })).toEqual(["home"]);
    expect(ids({ shelf: true })).toEqual(["old"]);
  });

  it("has no first place for a default that is archived", () => {
    const gone = structuredClone(s);
    gone.accounts[1]!.archived = "2026-12-01";
    expect(accountList(gone, all).map((a) => a.id)).toEqual(["home", "bank"]);
  });
});
