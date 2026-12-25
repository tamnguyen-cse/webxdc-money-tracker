import { describe, expect, it } from "vitest";

import {
  closedEditor,
  dealLocked,
  draftLoan,
  loanDraft,
  loanErrors,
  loanProblem,
  pawnDraftProblem,
} from "@/components/loan-editor";
import { dealById } from "@/lib/deals";
import { account, move, state } from "@/lib/fixtures";
import type { AppState } from "@/lib/model";
import { moneyResult } from "@/lib/money-draft";
import type { Ctx } from "@/lib/nav";

const borrow = {
  kind: "loan-edit",
  id: null,
  fromView: false,
  kind0: "borrowed",
  preset: { account: "a", amount: 5 },
} as const;

describe("closedEditor", () => {
  it("returns to the account page Borrow came from", () => {
    expect(closedEditor(borrow, undefined)).toEqual({ kind: "account", id: "a" });
  });

  it("returns an edit to the deal's page, with the account page under it", () => {
    const edit = { kind: "loan-edit", id: "d", fromView: true, account: "a" } as const;
    expect(closedEditor(edit, "d")).toEqual({ kind: "loan", id: "d", account: "a" });
  });

  it("closes a new deal opened from the list", () => {
    expect(closedEditor({ kind: "loan-edit", id: null, fromView: false }, undefined)).toBe(null);
  });

  it("returns to the asset from a pawn", () => {
    const pawn = {
      kind: "loan-edit",
      id: null,
      fromView: false,
      kind0: "borrowed",
      pawnOf: "x",
      asset: "x",
    } as const;
    const page = { kind: "asset", id: "x" };
    expect(closedEditor(pawn, undefined)).toEqual(page);
  });

  it("keeps the account page under the asset a pawn returns to", () => {
    const pawn = {
      kind: "loan-edit",
      id: null,
      fromView: false,
      pawnOf: "x",
      asset: "x",
      account: "a",
    } as const;
    expect(closedEditor(pawn, undefined)).toEqual({ kind: "asset", id: "x", account: "a" });
    expect(closedEditor({ ...pawn, account: undefined, ledger: true }, undefined)).toEqual({
      kind: "asset",
      id: "x",
      ledger: true,
    });
  });
});

const draft = (start: string) => ({ pawnOf: "x", start });

describe("pawnDraftProblem", () => {
  const bike = account({ id: "x", type: "asset", name: "Bike" });
  const buy = move({ id: "buy-x", kind: "buy", to: "x", amount: 2000, date: "2026-02-01" });
  const pawn = account({ id: "p", type: "debt", pawnOf: "x", start: "2026-03-01" });
  const lent = move({ id: "l", kind: "lend", from: "p", amount: 800, date: "2026-03-01" });
  const owned = state({ accounts: [bike], moves: [buy] });
  const pawned = state({ accounts: [bike, pawn], moves: [buy, lent] });
  const day = "2026-06-01";

  it("lets an owned asset be pawned from the day it was bought", () => {
    expect(pawnDraftProblem(owned, draft("2026-02-01"), undefined, day)).toBe("");
  });

  it("refuses a start before the buy", () => {
    expect(pawnDraftProblem(owned, draft("2026-01-31"), undefined, day)).toBe(
      "Pick a date on or after 2026-02-01, when you got it.",
    );
  });

  it("refuses a new pawn dated ahead, but not on an ordinary deal", () => {
    expect(pawnDraftProblem(owned, draft("2026-06-02"), undefined, day)).toBe(
      "Pick a date up to today.",
    );
    expect(pawnDraftProblem(owned, draft(day), undefined, day)).toBe("");
    expect(pawnDraftProblem(owned, { start: "2099-01-01" }, undefined, day)).toBe("");
  });

  it("refuses a second pawn, and an asset that is gone or ended", () => {
    const sale = move({ id: "end-x", kind: "sell", from: "x", amount: 5, date: "2026-04-01" });
    const loss = move({ id: "end-x", kind: "lose", from: "x", amount: 0, date: "2026-04-01" });
    const refused = (s: typeof owned) => pawnDraftProblem(s, draft("2026-05-01"), undefined, day);
    expect(refused(pawned)).toBe("It has an open pawn debt. Pay that off first.");
    expect(refused({ ...owned, moves: [buy, sale] })).toBe("It was sold, so it can’t be pawned.");
    expect(refused({ ...owned, moves: [buy, loss] })).toBe("It was lost, so it can’t be pawned.");
    expect(refused(state())).toBe("The asset is no longer on this device.");
  });

  it("checks a saved pawn only when its start moves", () => {
    const late = { ...pawned, moves: [{ ...buy, date: "2026-04-01" }, lent] };
    expect(pawnDraftProblem(late, draft("2026-03-01"), "2026-03-01", day)).toBe("");
    expect(pawnDraftProblem(late, draft("2026-02-15"), "2026-03-01", day)).toBe(
      "Pick a date on or after 2026-04-01, when you got it.",
    );
  });

  it("says nothing of a deal that is no pawn", () => {
    expect(pawnDraftProblem(owned, { start: "2020-01-01" }, undefined, day)).toBe("");
  });
});

const editProblem = (data: AppState) => {
  const saved = dealById(data, "p");
  const d = loanDraft(data, saved, null, null);
  const ctx = { data, rates: null } as unknown as Ctx;
  return loanProblem(ctx, d, saved, moneyResult(d.money, d.currency));
};

describe("loanErrors", () => {
  const s = state({
    accounts: [account({ id: "w" })],
    settings: { currency: "EUR", categories: [], defaultAccount: "w" },
  });
  const nav = { kind: "loan-edit", id: null, fromView: false } as const;
  const errors = (over: object) => {
    const d = { ...loanDraft(s, undefined, nav, null), ...over };
    const ctx = { data: s, rates: null } as unknown as Ctx;
    return loanErrors(ctx, d, undefined, moneyResult(d.money, d.currency));
  };
  const money = { text: "100", inCur: "EUR", rate: "", rateSet: false } as const;

  it("names every bad field at once", () => {
    expect(errors({})).toEqual({
      person: "Say who the deal is with.",
      money: "Enter an amount above zero.",
    });
  });

  it("judges the terms once the amount is right", () => {
    const terms = { ...loanDraft(s, undefined, nav, null).terms, earn: "rate" as const };
    expect(errors({ person: "Ann", money, terms })).toEqual({
      earn: "Enter a yearly rate above 0.",
    });
    const due = { ...terms, earn: "none" as const, payback: "due" as const };
    expect(errors({ person: "Ann", money, terms: due })).toEqual({
      payback: "Enter the due date.",
    });
  });
});

describe("a pawn's draft", () => {
  const land = account({ id: "x", type: "asset", name: "Land", currency: "VND" });
  const bank = account({ id: "w", currency: "EUR" });
  const pawn = account({ id: "p", type: "debt", currency: "VND", pawnOf: "x", person: "Ali" });
  const s = state({
    accounts: [bank, land, { ...pawn, start: "2026-03-01" }],
    settings: { currency: "EUR", categories: [], defaultAccount: "w" },
  });
  const kept = { kind: "borrowed", currency: "VND", pawnOf: "x" };

  it("is a debt in the asset's currency, whatever the account's", () => {
    const nav = { kind: "loan-edit", id: null, fromView: false, pawnOf: "x", asset: "x" } as const;
    const d = loanDraft(s, undefined, nav, null);
    expect(d).toMatchObject({ ...kept, currencySet: true, name: "Pawn of Land" });
    expect(d.side.account).toBe("w");
    expect(dealLocked(d, undefined)).toBe(true);
    expect(draftLoan(d, "new", undefined)).toMatchObject(kept);
  });

  it("stays one when edited before it has entries", () => {
    const saved = dealById(s, "p");
    const d = loanDraft(s, saved, null, null);
    expect(saved?.entries).toEqual([]);
    expect(dealLocked(d, saved)).toBe(true);
    expect(draftLoan(d, "p", saved)).toMatchObject(kept);
  });

  it("cannot be saved once its asset was not redeemed", () => {
    const lent = move({ id: "l", kind: "lend", from: "p", amount: 800, date: "2026-03-01" });
    const loss = move({ id: "end-x", kind: "lose", from: "x", amount: 0, date: "2026-06-01" });
    expect(editProblem({ ...s, moves: [lent] })).toBe("");
    expect(editProblem({ ...s, moves: [lent, loss] })).toBe(
      "This debt was closed when its asset was not redeemed.",
    );
  });
});
