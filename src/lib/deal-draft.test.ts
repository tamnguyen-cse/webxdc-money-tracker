import { describe, expect, it } from "vitest";

import {
  type SavedSide,
  type SideInput,
  balanceChange,
  pickAccount,
  savedSideDraft,
  sideOptions,
  sideResult,
} from "@/lib/deal-draft";
import { account, move, state } from "@/lib/fixtures";
import type { MoneyDraft } from "@/lib/money-draft";

const s = state({
  accounts: [
    account({ id: "eur", name: "Bank" }),
    account({ id: "usd", name: "Dollars", currency: "USD" }),
    account({ id: "usd2", name: "Old dollars", currency: "USD", archived: "2026-12-01" }),
    account({ id: "vnd", name: "Dong", currency: "VND" }),
    account({ id: "d", type: "loan" }),
  ],
});
const money = (text: string, over: Partial<MoneyDraft> = {}): MoneyDraft => ({
  text,
  inCur: "EUR",
  rate: "",
  rateSet: false,
  ...over,
});
const input = (text: string, saved?: SavedSide): SideInput => ({
  money: money(text),
  cur: "EUR",
  rates: { USD: 2, VND: 30500 },
  saved,
});
const cross: SavedSide = { account: "usd", amount: 108, entryAmount: 100 };
const gone: SavedSide = { account: "lost", amount: 108, entryAmount: 100 };

const values = (value: string, saved?: SavedSide) =>
  sideOptions(s, value, saved).map((o) => o.value);

describe("sideOptions", () => {
  it("keeps an archived saved account after another was chosen", () => {
    expect(values("eur", { ...cross, account: "usd2" })).toContain("usd2");
  });

  it("keeps a saved account that has not arrived, as a removed one", () => {
    expect(sideOptions(s, "", gone)).toContainEqual({ value: "lost", label: "Removed account" });
  });

  it("lists the saved account once, and none for an entry without one", () => {
    expect(values("usd", cross).filter((v) => v === "usd")).toHaveLength(1);
    expect(values("eur", { ...cross, account: "" }).filter((v) => v === "")).toHaveLength(1);
  });
});

describe("a saved cross-currency entry", () => {
  const draft = savedSideDraft(cross);

  it("keeps its account amount while the entry's amount is unchanged", () => {
    expect(sideResult(s, draft, input("100", cross))).toMatchObject({
      side: { account: "usd", amount: 108 },
      text: "108",
      problem: "",
    });
  });

  it("follows a new amount at its own rate, not today's", () => {
    expect(sideResult(s, draft, input("200", cross))).toMatchObject({
      side: { amount: 216 },
      text: "216",
    });
    const dong = { account: "vnd", amount: 3_000_001, entryAmount: 100 };
    const out = sideResult(s, savedSideDraft(dong), input("33.33", dong));
    expect(out.side.amount).toBe(999_900);
  });

  it("leaves a typed account amount alone", () => {
    const typed = { ...draft, typed: "111" };
    expect(sideResult(s, typed, input("200", cross)).side.amount).toBe(111);
  });

  it("drops its rate for another account and takes it up again on return", () => {
    const eur = pickAccount(s, draft, "eur", input("200", cross));
    const dong = pickAccount(s, eur, "vnd", input("200", cross));
    expect(sideResult(s, dong, input("200", cross)).side.amount).toBe(6_100_000);
    expect(sideResult(s, dong, { ...input("200", cross), rates: null })).toMatchObject({
      text: "",
      problem: "Type the amount in VND.",
    });
    const back = pickAccount(s, { ...dong, typed: "5" }, "usd", input("200", cross));
    expect(sideResult(s, back, input("200", cross)).side.amount).toBe(216);
  });
});

describe("an amount typed in the account's own currency", () => {
  const dong: SideInput = {
    money: money("1000000", { inCur: "VND", rate: String(1 / 30500) }),
    cur: "EUR",
    rates: { VND: 30500 },
  };

  it("is what the account takes, with no field of its own", () => {
    expect(sideResult(s, { account: "vnd", typed: null }, dong)).toEqual({
      side: { account: "vnd", amount: 1_000_000 },
      problem: "",
      cur: null,
      text: "",
    });
  });

  it("wins over a saved rate and needs no cached one", () => {
    const saved = { account: "vnd", amount: 7, entryAmount: 100 };
    const out = sideResult(s, savedSideDraft(saved), { ...dong, saved, rates: null });
    expect(out.side.amount).toBe(1_000_000);
  });

  it("evaluates a formula", () => {
    const sum = { ...dong, money: { ...dong.money, text: "400000+600000" } };
    expect(sideResult(s, { account: "vnd", typed: null }, sum).side.amount).toBe(1_000_000);
  });
});

describe("a saved account that has not arrived", () => {
  const draft = savedSideDraft(gone);
  const refusal =
    "Its account hasn't arrived on this device yet, so the amount can't be changed here.";

  it("keeps both saved amounts while the entry's amount is unchanged", () => {
    expect(sideResult(s, draft, input("100", gone))).toMatchObject({
      side: { account: "lost", amount: 108 },
      problem: "",
      cur: null,
    });
  });

  it("refuses a new amount, also when both amounts were equal", () => {
    expect(sideResult(s, draft, input("200", gone)).problem).toBe(refusal);
    const same = { ...gone, amount: 100 };
    expect(sideResult(s, savedSideDraft(same), input("200", same)).problem).toBe(refusal);
  });

  it("allows any change once another account is chosen", () => {
    const eur = pickAccount(s, draft, "eur", input("200", gone));
    expect(sideResult(s, eur, input("200", gone))).toMatchObject({
      side: { account: "eur", amount: 200 },
      problem: "",
    });
  });
});

describe("balanceChange", () => {
  const moves = [
    move({ id: "m1", kind: "lend", from: "eur", to: "d", amount: 5 }),
    move({ id: "m2", kind: "repay", from: "d", to: "lost", amount: 2 }),
    move({ id: "m3", kind: "repay", from: "d", to: "lost", amount: 1 }),
  ];
  const all = state({ ...s, moves });
  const without = (ids: string[]) => (x: typeof all) => {
    x.moves = x.moves.filter((m) => !ids.includes(m.id));
  };

  it("names an account that has not arrived, once", () => {
    expect(balanceChange(all, without(["m2", "m3"]))).toBe(
      "the balance of Removed account changes",
    );
    expect(balanceChange(all, without(["m1", "m2", "m3"]))).toBe(
      "the balances of Bank and Removed account change",
    );
  });

  it("is empty when no balance changes", () => {
    expect(balanceChange(all, without([]))).toBe("");
  });
});
