import { describe, expect, it } from "vitest";

import { STORAGE_KEY, keepExpr, loadState, plural, saveState, today, upgrade } from "@/lib/model";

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
    expect(s.settings.categories.length).toBe(12);
    expect(s.settings.accounts.every((a) => a.currency === "EUR")).toBe(true);
    expect(s._settingsV).toBe(1);
    expect(s._curV).toBe(1);
  });

  it("keeps an emptied list empty after the first migration", () => {
    const s = upgrade({ transactions: [], settings: { categories: [] }, _settingsV: 1 });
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
    });
    expect(s.settings.categories).toEqual([{ name: "Food", color: "gray" }]);
  });

  it("never changes its input", () => {
    const input = { transactions: [{ id: "a" }] };
    upgrade(input);
    expect(input).toEqual({ transactions: [{ id: "a" }] });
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
