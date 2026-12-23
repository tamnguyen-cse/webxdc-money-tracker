import { describe, expect, it } from "vitest";

import { account, move, state } from "@/lib/fixtures";
import {
  type Loan,
  PERIODS,
  STORAGE_KEY,
  keepExpr,
  loadState,
  plural,
  saveState,
  today,
  upgrade,
} from "@/lib/model";

const memoryStorage = (init: Record<string, string> = {}) => {
  const items = new Map(Object.entries(init));
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
};

describe("upgrade", () => {
  it("seeds the default lists once on new data", () => {
    const s = upgrade({ transactions: [] });
    expect(s.settings.categories.length).toBe(14);
    expect(s.settings.accounts.every((a) => a.currency === "EUR")).toBe(true);
    expect(s._settingsV).toBe(1);
    expect(s._curV).toBe(1);
  });

  it("keeps an emptied list empty after the first migration", () => {
    const s = upgrade({ transactions: [], settings: { categories: [] }, _settingsV: 1, _loanV: 1 });
    expect(s.settings.categories).toEqual([]);
  });

  it("puts pre-currency data in euro", () => {
    const s = upgrade({
      transactions: [{ id: "a", name: "x", amount: 2 }],
      groups: [{ id: "g", name: "Trip", people: [{ id: "p", name: "Ann" }] }],
      _settingsV: 1,
      settings: { categories: [], accounts: [] },
    });
    expect(s.transactions[0]?.cur).toBe("EUR");
    expect(s.groups[0]?.currency).toBe("EUR");
    expect(s.groups[0]?.people[0]).toEqual({ id: "me", name: "You" });
    expect(s.settings.currency).toBe("EUR");
  });

  it("drops blank list values and unknown colours", () => {
    const s = upgrade({
      transactions: [],
      settings: { categories: [{ name: " " }, { name: "Food", color: "teal" }] },
      _loanV: 1,
    });
    expect(s.settings.categories).toEqual([{ name: "Food", color: "gray" }]);
  });

  it("never changes its input", () => {
    const input = { transactions: [{ id: "a" }] };
    upgrade(input);
    expect(input).toEqual({ transactions: [{ id: "a" }] });
  });
});

describe("loans migration", () => {
  it("adds loans, the flag and the Interest and Fees categories to old data", () => {
    const s = upgrade({ transactions: [] });
    expect(s.loans).toEqual([]);
    expect(s._loanV).toBe(1);
    expect(s.settings.categories).toContainEqual({ name: "Interest", color: "green" });
    expect(s.settings.categories).toContainEqual({ name: "Fees", color: "orange" });
  });

  it("does not add the categories again once flagged", () => {
    const s = upgrade({
      transactions: [],
      settings: { categories: [] },
      _settingsV: 1,
      _loanV: 1,
    });
    expect(s.settings.categories).toEqual([]);
  });

  it("does not add a category that already exists", () => {
    const s = upgrade({
      transactions: [],
      settings: { categories: [{ name: "Interest", color: "red" }] },
      _settingsV: 1,
      _curV: 1,
    });
    expect(s.settings.categories.filter((c) => c.name === "Interest")).toEqual([
      { name: "Interest", color: "red" },
    ]);
    expect(s.settings.categories.filter((c) => c.name === "Fees")).toHaveLength(1);
  });

  it("fills a backup loan's missing entries, terms and currency", () => {
    const s = upgrade({
      transactions: [],
      settings: { currency: "USD" },
      loans: [{ id: "l", kind: "lent", person: "Ann", currency: "ZZZ", start: "2026-01-01" }],
    });
    expect(s.loans[0]?.entries).toEqual([]);
    expect(s.loans[0]?.terms).toEqual({ earn: "none", payback: "whenever" });
    expect(s.loans[0]?.currency).toBe("USD");
  });

  it("round-trips a loan through save and load", () => {
    const loan: Loan = {
      id: "l",
      kind: "borrowed",
      person: "Bob",
      name: "Car",
      currency: "EUR",
      account: "Main account",
      start: "2026-01-31",
      notes: "",
      updated: "2026-01-31",
      terms: { earn: "rate", payback: "equal", rate: 12, period: "month", term: 12 },
      entries: [{ id: "e", date: "2026-01-31", kind: "lend", amount: 100000, notes: "" }],
    };
    const storage = memoryStorage();
    saveState(storage, { ...upgrade({ transactions: [] }), loans: [loan] });
    expect(loadState(storage, undefined).loans).toEqual([loan]);
  });

  it("lists the periods with their count per year", () => {
    expect(PERIODS.map((p) => [p.value, p.perYear])).toEqual([
      ["month", 12],
      ["quarter", 4],
      ["half", 2],
      ["year", 1],
    ]);
  });
});

describe("accounts and moves", () => {
  it("reads missing lists as empty", () => {
    const s = upgrade({ transactions: [] });
    expect(s.accounts).toEqual([]);
    expect(s.moves).toEqual([]);
  });

  it("repairs an unknown currency and colour, and a deal without terms", () => {
    const s = upgrade({
      transactions: [],
      settings: { currency: "USD" },
      accounts: [{ id: "l", type: "loan", name: "Ann", currency: "ZZZ", color: "teal" }],
    });
    expect(s.accounts[0]).toMatchObject({
      currency: "USD",
      color: "gray",
      purpose: "",
      person: "Ann",
      terms: { earn: "none", payback: "whenever" },
    });
  });

  it("keeps the default account through save and load", () => {
    const storage = memoryStorage();
    const s = state({ accounts: [account({ id: "a" })] });
    s.settings.defaultAccount = "a";
    saveState(storage, s);
    expect(loadState(storage, undefined).settings.defaultAccount).toBe("a");
  });

  it("drops records without an id", () => {
    const s = upgrade({
      transactions: [],
      accounts: [{ type: "current", name: "x" }, null, account({ id: "a" })],
      moves: [{ kind: "spend", amount: 1 }, move({ id: "m" })],
    });
    expect(s.accounts.map((a) => a.id)).toEqual(["a"]);
    expect(s.moves.map((m) => m.id)).toEqual(["m"]);
  });

  it("keeps an account of an unknown type as it is", () => {
    const later = { id: "x", type: "asset", market: { price: 1 } };
    expect(upgrade({ transactions: [], accounts: [later] }).accounts).toEqual([later]);
  });

  it("gives a move that arrived without texts empty ones", () => {
    const s = upgrade({ transactions: [], moves: [{ id: "m", kind: "spend", amount: 1 }] });
    expect(s.moves[0]).toMatchObject({ name: "", notes: "", date: "" });
  });
});

describe("loadState", () => {
  it("starts from the seed on a fresh install", () => {
    const seed = { transactions: [{ id: "s", name: "Seeded", cur: "USD" }], groups: [] };
    expect(loadState(memoryStorage(), seed).transactions[0]?.name).toBe("Seeded");
  });

  it("starts empty when the seed is not data", () => {
    expect(loadState(memoryStorage(), undefined).transactions).toEqual([]);
  });

  it("reads back what saveState wrote", () => {
    const storage = memoryStorage();
    const s = upgrade({ transactions: [] });
    saveState(storage, s);
    expect(loadState(storage, undefined)).toEqual(s);
  });

  it("throws on text that is not JSON", () => {
    expect(() => loadState(memoryStorage({ [STORAGE_KEY]: "{" }), undefined)).toThrow(SyntaxError);
  });

  it("throws on JSON that is not this app's data", () => {
    const storage = memoryStorage({ [STORAGE_KEY]: '{"entries":[]}' });
    expect(() => loadState(storage, undefined)).toThrow("no transactions list");
  });
});

describe("keepExpr", () => {
  it("stores a formula and removes it again", () => {
    const rec: { expr?: { amount?: string } } = {};
    keepExpr(rec, "8+2");
    expect(rec.expr).toEqual({ amount: "8+2" });
    keepExpr(rec, "");
    expect(rec.expr).toBeUndefined();
  });
});

describe("plural and today", () => {
  it("pluralises", () => {
    expect(plural(1, "entry")).toBe("1 entry");
    expect(plural(2, "entry")).toBe("2 entries");
    expect(plural(2, "day")).toBe("2 days");
  });

  it("pads month and day", () => {
    expect(today(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});
