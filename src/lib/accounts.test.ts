import { describe, expect, it } from "vitest";

import {
  accountById,
  accountName,
  addAccount,
  archiveAccount,
  archiveProblem,
  balanceOf,
  balances,
  currencyLocked,
  defaultAccountId,
  deleteProblem,
  everydayAccounts,
  removeAccount,
  selectable,
  setBalance,
  sideMinor,
} from "@/lib/accounts";
import { account, group, move, state } from "@/lib/fixtures";
import type { Cur } from "@/lib/money";

const s = () =>
  state({
    accounts: [
      account({ id: "bank" }),
      account({ id: "fund", type: "fund" }),
      account({ id: "usd", currency: "USD" }),
    ],
    moves: [
      move({ id: "0", kind: "adjust", to: "bank", amount: 1000 }),
      move({ id: "1", kind: "move", from: "bank", to: "fund", amount: 200 }),
      move({ id: "2", kind: "spend", from: "fund", amount: 90 }),
      move({ id: "3", kind: "move", from: "bank", to: "usd", amount: 80, toAmount: 100 }),
    ],
  });
const DAY = "2026-12-23";

describe("balances", () => {
  it("adds the to side and takes the from side, each in its own currency", () => {
    expect(Object.fromEntries(balances(s(), DAY))).toEqual({
      bank: 72000,
      fund: 11000,
      usd: 10000,
    });
  });

  it("does not drift on cents", () => {
    const x = state({
      accounts: [account({ id: "a" })],
      moves: [0.1, 0.2].map((amount, i) => move({ id: `${i}`, kind: "income", to: "a", amount })),
    });
    expect(balanceOf(x, "a", DAY)).toBe(30);
  });

  it("leaves out a move dated after the day asked for", () => {
    const x = s();
    x.moves.push(move({ id: "9", from: "bank", amount: 5000, date: "2026-12-30" }));
    expect(balanceOf(x, "bank", DAY)).toBe(72000);
    expect(balanceOf(x, "bank", "2026-12-30")).toBe(-428000);
  });

  it("counts the known side of a move whose other account is missing", () => {
    const x = s();
    x.moves.push(move({ id: "9", kind: "move", from: "gone", to: "bank", amount: 10 }));
    expect(balanceOf(x, "bank", DAY)).toBe(73000);
    expect(accountName(x, "gone")).toBe("Removed account");
    expect(sideMinor(x, x.moves.at(-1) ?? move({ id: "none" }), "from")).toBe(0);
  });

  it("is zero for an account with no moves, and leaves deals out", () => {
    const x = state({ accounts: [account({ id: "a" }), account({ id: "l", type: "loan" })] });
    expect(Object.fromEntries(balances(x, DAY))).toEqual({ a: 0 });
  });
});

describe("setBalance", () => {
  it("sets a balance up, down and below zero, and writes nothing when it is right", () => {
    const x = s();
    setBalance(x, "bank", -40, DAY, "c1");
    expect(balanceOf(x, "bank", DAY)).toBe(-4000);
    expect(x.moves.at(-1)).toMatchObject({ id: "c1", kind: "adjust", from: "bank", amount: 760 });
    setBalance(x, "bank", 10, DAY, "c2");
    expect(x.moves.at(-1)).toMatchObject({ kind: "adjust", to: "bank", amount: 50 });
    setBalance(x, "bank", 10, DAY, "c3");
    expect(x.moves.some((m) => m.id === "c3")).toBe(false);
  });

  it("works from the balance on the date given, and names its move", () => {
    const x = s();
    x.moves.push(move({ id: "9", from: "bank", amount: 5000, date: "2026-12-30" }));
    setBalance(x, "bank", 700, DAY, "c1");
    expect(x.moves.at(-1)).toMatchObject({ from: "bank", amount: 20, name: "Balance set" });
  });
});

describe("default account", () => {
  it("makes the first wallet or fund the default, and clears it on archive", () => {
    const x = state();
    addAccount(x, account({ id: "l", type: "loan" }));
    expect(defaultAccountId(x)).toBe("");
    addAccount(x, account({ id: "a" }));
    addAccount(x, account({ id: "b" }));
    expect(defaultAccountId(x)).toBe("a");
    archiveAccount(x, "a", DAY);
    expect(defaultAccountId(x)).toBe("");
    addAccount(x, account({ id: "c" }));
    expect(defaultAccountId(x)).toBe("");
  });

  it("is cleared when the default is deleted", () => {
    const x = state();
    addAccount(x, account({ id: "a" }));
    removeAccount(x, "a");
    expect([x.accounts, x.settings.defaultAccount]).toEqual([[], undefined]);
  });

  it("is none when the stored one has not arrived", () => {
    const x = state();
    x.settings.defaultAccount = "gone";
    expect(defaultAccountId(x)).toBe("");
  });
});

describe("account rules", () => {
  it("archives only at zero, deletes only without movements", () => {
    const x = s();
    expect(archiveProblem(x, "bank")).toBe(
      "Its balance is €720.00. Move it or set it to zero first.",
    );
    expect(deleteProblem(x, "bank")).toBe("It has transactions, so it can only be archived.");
    const shelved = structuredClone(x);
    accountById(shelved, "bank")!.archived = "2026-12-20";
    expect(deleteProblem(shelved, "bank")).toBe("It has transactions, so it stays in the archive.");
    addAccount(x, account({ id: "new" }));
    expect([archiveProblem(x, "new"), deleteProblem(x, "new")]).toEqual(["", ""]);
  });

  it("counts future moves against archiving", () => {
    const x = state({
      accounts: [account({ id: "a" })],
      moves: [move({ id: "m", kind: "income", to: "a", amount: 5, date: "2099-01-01" })],
    });
    expect(archiveProblem(x, "a")).toContain("€5.00");
  });

  it("counts today's money against archiving even when a later spend takes it", () => {
    const x = state({
      accounts: [account({ id: "a" })],
      moves: [
        move({ id: "i", kind: "income", to: "a", amount: 50, date: "2000-01-01" }),
        move({ id: "o", from: "a", amount: 50, date: "2099-01-01" }),
      ],
    });
    expect(archiveProblem(x, "a")).toBe("Its balance is €50.00. Move it or set it to zero first.");
    x.moves.push(move({ id: "p", from: "a", amount: 20, date: "2000-01-02" }));
    expect(archiveProblem(x, "a")).toContain("€30.00");
  });

  it("fixes the currency once there is a move", () => {
    const x = s();
    addAccount(x, account({ id: "new" }));
    expect([currencyLocked(x, "usd"), currencyLocked(x, "new")]).toEqual([true, false]);
  });

  it("offers an archived account only to the record that uses it", () => {
    const x = s();
    addAccount(x, account({ id: "old", archived: DAY }));
    expect(selectable(x).map((a) => a.id)).toEqual(["bank", "fund", "usd"]);
    expect(selectable(x, "old").map((a) => a.id)).toContain("old");
    expect(everydayAccounts(x, true).map((a) => a.id)).toEqual(["old"]);
    expect(everydayAccounts(x).map((a) => a.id)).toEqual(["bank", "fund", "usd"]);
  });
});

describe("an unknown currency", () => {
  it("counts moves in a currency it does not know", () => {
    const x = state({
      accounts: [account({ id: "kr", currency: "SEK" as Cur })],
      moves: [move({ id: "m", kind: "income", to: "kr", amount: 5 })],
    });
    expect(balanceOf(x, "kr", DAY)).toBe(500);
  });
});

describe("an account that covers a split", () => {
  it("keeps an account that covers a split in progress", () => {
    const x = state({ accounts: [account({ id: "a" })], groups: [group({ account: "a" })] });
    const why = "It covers the split “Trip”. Choose another account there first.";
    expect([archiveProblem(x, "a"), deleteProblem(x, "a")]).toEqual([why, why]);
    x.groups.push(group({ id: "h", name: "Flat", account: "a" }));
    expect(archiveProblem(x, "a")).toBe(
      "It covers 2 splits in progress. Choose another account there first.",
    );
    for (const g of x.groups) g.completed = "2026-12-20";
    expect([archiveProblem(x, "a"), deleteProblem(x, "a")]).toEqual(["", ""]);
  });
});

it("fixes an asset's currency once upkeep or a pawn names it", () => {
  const x = state({ accounts: [account({ id: "x", type: "asset" })] });
  expect(currencyLocked(x, "x")).toBe(false);
  x.moves.push(move({ id: "m", from: "bank", asset: "x" }));
  expect(currencyLocked(x, "x")).toBe(true);
  x.moves = [];
  x.accounts.push(account({ id: "d", type: "debt", pawnOf: "x" }));
  expect(currencyLocked(x, "x")).toBe(true);
});
