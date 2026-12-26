import { describe, expect, it } from "vitest";

import { bookings } from "@/lib/bookings";
import { account, move, state } from "@/lib/fixtures";
import {
  PERIODS,
  STORAGE_KEY,
  countsLine,
  isOldBackup,
  keepExpr,
  loadState,
  looksLikeData,
  parseState,
  plural,
  saveState,
  today,
  readBackup,
} from "@/lib/model";
import { balances } from "@/lib/splits";

const memoryStorage = (init: Record<string, string> = {}) => {
  const items = new Map(Object.entries(init));
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
};

const data = (over: Record<string, unknown> = {}) => ({ accounts: [], moves: [], ...over });
const names = (s: ReturnType<typeof parseState>) => s.settings.categories.map((c) => c.name);

describe("parseState", () => {
  it("gives new data the default categories, in order", () => {
    expect(names(parseState(data()))).toEqual([
      "Groceries",
      "Housing",
      "Bills",
      "Transport",
      "Eating out",
      "Party",
      "Shopping",
      "Health",
      "Fun",
      "Maintenance",
      "Repair",
      "Tax",
      "Salary",
      "Contribution",
      "Other income",
      "Interest",
      "Fees",
      "Asset gain",
      "Asset loss",
    ]);
  });

  it("keeps an emptied category list, except the four the app writes", () => {
    const s = parseState({ accounts: [], moves: [], settings: { categories: [] } });
    expect(s.settings.categories.map((c) => c.name)).toEqual([
      "Interest",
      "Fees",
      "Asset gain",
      "Asset loss",
    ]);
  });

  it("keeps the colour of an Interest category already there", () => {
    const settings = { categories: [{ name: "Interest", color: "red" }] };
    expect(parseState(data({ settings })).settings.categories).toEqual([
      { name: "Interest", color: "red" },
      { name: "Fees", color: "orange" },
      { name: "Asset gain", color: "green" },
      { name: "Asset loss", color: "red" },
    ]);
  });

  it("drops blank list values and unknown colours", () => {
    const settings = { categories: [{ name: " " }, { name: "Food", color: "teal" }] };
    expect(parseState(data({ settings })).settings.categories[0]).toEqual({
      name: "Food",
      color: "gray",
    });
  });

  it("gives a group you and the main currency", () => {
    const s = parseState(data({ groups: [{ id: "g", people: [{ id: "p", name: "Ann" }] }] }));
    expect(s.groups[0]?.currency).toBe("EUR");
    expect(s.groups[0]?.people[0]).toEqual({ id: "me", name: "You" });
  });

  it("never changes its input", () => {
    const input = data({ moves: [{ id: "a" }] });
    parseState(input);
    expect(input).toEqual(data({ moves: [{ id: "a" }] }));
  });
});

describe("periods", () => {
  it("lists them with their count per year", () => {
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
    const s = parseState(data());
    expect(s.accounts).toEqual([]);
    expect(s.moves).toEqual([]);
  });

  it("keeps a currency code it does not know", () => {
    const s = parseState({
      accounts: [{ id: "a", type: "wallet", name: "Kr", currency: "SEK" }],
      moves: [],
      groups: [{ id: "g", currency: "SEK" }],
      settings: { currency: "SEK" },
    });
    expect([s.accounts[0]?.currency, s.groups[0]?.currency, s.settings.currency]).toEqual([
      "SEK",
      "SEK",
      "SEK",
    ]);
  });

  it("keeps a split's account and completion, and a move's split and parts", () => {
    const parts = [{ category: "Fun", amount: 5 }];
    const s = parseState({
      accounts: [],
      moves: [{ id: "m", kind: "spend", amount: 5, split: "g", parts }],
      groups: [{ id: "g", account: "bank", completed: "2026-12-20" }],
    });
    expect(s.moves[0]).toMatchObject({ split: "g", parts });
    expect(s.groups[0]).toMatchObject({ account: "bank", completed: "2026-12-20" });
  });

  it("drops parts that are not a list", () => {
    const s = parseState({
      accounts: [],
      moves: [{ id: "m", kind: "spend", amount: 5, parts: 3 }],
    });
    expect(s.moves[0]).not.toHaveProperty("parts");
  });

  it("repairs an unknown currency and colour, and a deal without terms", () => {
    const s = parseState({
      moves: [],
      settings: { currency: "USD" },
      accounts: [{ id: "l", type: "loan", name: "Ann", currency: "zz", color: "teal" }],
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
    const s = parseState({
      accounts: [{ type: "wallet", name: "x" }, null, account({ id: "a" })],
      moves: [{ kind: "spend", amount: 1 }, move({ id: "m" })],
    });
    expect(s.accounts.map((a) => a.id)).toEqual(["a"]);
    expect(s.moves.map((m) => m.id)).toEqual(["m"]);
  });

  it("keeps an account of an unknown type as it is", () => {
    const later = { id: "x", type: "vault", market: { price: 1 } };
    expect(parseState(data({ accounts: [later] })).accounts).toEqual([later]);
  });

  it("gives a move that arrived without texts empty ones", () => {
    const s = parseState(data({ moves: [{ id: "m", kind: "spend", amount: 1 }] }));
    expect(s.moves[0]).toMatchObject({ name: "", notes: "", date: "" });
  });
});

describe("loadState", () => {
  it("starts empty with 19 categories and no account", () => {
    const s = loadState(memoryStorage(), undefined);
    expect([s.accounts, s.moves, s.groups]).toEqual([[], [], []]);
    expect(s.settings.categories).toHaveLength(19);
  });

  it("starts from the seed on a fresh install", () => {
    const seed = data({ accounts: [account({ id: "s", name: "Seeded" })] });
    expect(loadState(memoryStorage(), seed).accounts[0]?.name).toBe("Seeded");
  });

  it("starts empty when the seed is in the old shape", () => {
    const s = loadState(memoryStorage(), { transactions: [{ id: "a" }], groups: [] });
    expect([s.accounts, s.moves]).toEqual([[], []]);
  });

  it("ignores data under the old key", () => {
    const storage = memoryStorage({ "money-tracker-v1": '{"transactions":[{"id":"a"}]}' });
    expect(loadState(storage, undefined).moves).toEqual([]);
  });

  it("reads back what saveState wrote", () => {
    const storage = memoryStorage();
    const s = parseState(data());
    saveState(storage, s);
    expect(storage.getItem("money-tracker-v2")).not.toBeNull();
    expect(loadState(storage, undefined)).toEqual(s);
  });

  it("throws on text that is not JSON", () => {
    expect(() => loadState(memoryStorage({ [STORAGE_KEY]: "{" }), undefined)).toThrow(SyntaxError);
  });

  it("throws on JSON that is not this app's data", () => {
    const storage = memoryStorage({ [STORAGE_KEY]: '{"entries":[]}' });
    expect(() => loadState(storage, undefined)).toThrow("no accounts list");
  });
});

describe("repeating items", () => {
  const item = { id: "r", kind: "spend", every: "month", start: "2026-12-01", next: "2027-01-01" };

  it("reads data and backups without the list as none", () => {
    expect(parseState({ accounts: [], moves: [] }).repeats).toEqual([]);
    expect(readBackup({ accounts: [], moves: [] })).toMatchObject({ repeats: [] });
  });

  it("keeps each item, its texts made safe", () => {
    const s = parseState({ accounts: [], moves: [], repeats: [item, null, { name: "no id" }] });
    expect(s.repeats).toEqual([{ ...item, name: "", notes: "" }]);
  });

  it("counts them when there are any", () => {
    const s = parseState({ accounts: [], moves: [], repeats: [item] });
    expect(countsLine(s)).toBe("0 accounts · 0 transactions · 1 repeating · 0 splits");
  });
});

describe("backups", () => {
  it("tells an old backup from a new one", () => {
    expect(isOldBackup({ transactions: [], groups: [] })).toBe(true);
    expect(isOldBackup({ accounts: [], moves: [] })).toBe(false);
    expect(looksLikeData({ transactions: [], groups: [] })).toBe(false);
  });

  it("counts accounts, transactions and splits", () => {
    const s = state({ accounts: [account({ id: "a" })], moves: [move({ id: "m" })] });
    expect(countsLine(s)).toBe("1 account · 1 transaction · 0 splits");
  });

  it("counts assets and groups apart from accounts", () => {
    const accounts = [
      account({ id: "a" }),
      account({ id: "d", type: "debt" }),
      account({ id: "x", type: "asset" }),
      account({ id: "cam", type: "collection" }),
    ];
    const moves = ["1", "2", "3"].map((id) => move({ id }));
    expect(countsLine(state({ accounts, moves }))).toBe(
      "2 accounts · 1 asset · 1 group · 3 transactions · 0 splits",
    );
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

describe("readBackup", () => {
  it("reads a backup", () => {
    expect(readBackup({ accounts: [], moves: [] })).toMatchObject({ accounts: [], moves: [] });
  });

  it("says why a file is not one", () => {
    expect(readBackup({ transactions: [] })).toEqual([
      "This backup is from an older version.",
      "It can't be restored here. Nothing was changed.",
    ]);
    expect(readBackup({})).toEqual([
      "The file is not a Money Tracker backup.",
      "It has no list of accounts.",
    ]);
    expect(readBackup({ accounts: [], moves: [], groups: [null] })).toEqual([
      "The file is not a Money Tracker backup.",
      "Some of its records can't be read. Nothing was changed.",
    ]);
  });
});

const amountOf = (parts: unknown) => {
  const s = parseState({
    accounts: [{ id: "bank", type: "wallet" }],
    moves: [{ id: "m", kind: "spend", from: "bank", amount: 5, parts }],
  });
  expect(s.moves[0]).not.toHaveProperty("parts");
  return bookings(s).map((b) => [b.category, b.minor]);
};

describe("malformed records", () => {
  it.each([
    ["a null part", [null]],
    ["a part without fields", [{}]],
    ["an amount that is not a number", [{ category: "Fun", amount: "5" }]],
    ["an amount that is not finite", [{ category: "Fun", amount: Number.NaN }]],
    ["one bad part among good ones", [{ category: "Fun", amount: 2 }, { amount: 3 }]],
  ])("drops the whole breakdown for %s", (_, parts) => {
    expect(amountOf(parts)).toEqual([["", 500]]);
  });

  it("drops a split's people, expenses and payments that are not objects", () => {
    const s = parseState({
      accounts: [],
      moves: [],
      groups: [
        {
          id: "g",
          people: [null, { id: "a", name: "Ann" }, 3],
          expenses: [null, "x", { id: "e", amount: 4, payer: "a", mode: "even", parts: { a: 1 } }],
          payments: [null, []],
        },
      ],
    });
    const g = s.groups[0]!;
    expect([g.people.length, g.expenses.length, g.payments.length]).toEqual([2, 1, 0]);
    expect(balances(g)).toEqual({ me: 0, a: 0 });
  });
});

const readMarket = (market: unknown) =>
  parseState({ accounts: [{ id: "x", type: "asset", name: "Bike", market }], moves: [] })
    .accounts[0];

describe("assets", () => {
  it("keeps an asset with its market price, and drops a price it cannot read", () => {
    expect(readMarket({ price: 1900, date: "2026-12-01" })?.market).toEqual({
      price: 1900,
      date: "2026-12-01",
    });
    for (const bad of [{ price: "1900", date: "2026-12-01" }, { price: 0, date: "" }, 5]) {
      expect(readMarket(bad)).not.toHaveProperty("market");
    }
  });

  it("gives a loss with no amount a zero, and adds the asset categories to an old list", () => {
    const s = parseState({
      accounts: [],
      moves: [{ id: "m", kind: "lose", from: "x" }],
      settings: { categories: [{ name: "Food", color: "green" }] },
    });
    expect(s.moves[0]?.amount).toBe(0);
    expect(s.settings.categories.map((c) => c.name)).toEqual([
      "Food",
      "Interest",
      "Fees",
      "Asset gain",
      "Asset loss",
    ]);
  });
});

const readCamera = (more: object) =>
  parseState({ accounts: [{ id: "x", name: "Leica", ...more }], moves: [] }).accounts[0];

it("keeps a group and an asset's group, one not here included", () => {
  expect(readCamera({ type: "collection", color: "nope" })).toMatchObject({
    type: "collection",
    name: "Leica",
    color: "gray",
    currency: "EUR",
    purpose: "",
  });
  expect(readCamera({ type: "asset", collection: "gone" })?.collection).toBe("gone");
  expect(readCamera({ type: "asset", collection: 5 })).not.toHaveProperty("collection");
});

const readParts = (amount: number, list: number[]) =>
  parseState({
    accounts: [],
    moves: [
      { id: "m", kind: "spend", amount, parts: list.map((n) => ({ category: "", amount: n })) },
    ],
  }).moves[0]?.parts;

it("drops parts that do not add up to the amount", () => {
  expect(readParts(1.23, [0.74, 0.49])).toHaveLength(2);
  expect(readParts(200, [120, 70])).toBeUndefined();
});
