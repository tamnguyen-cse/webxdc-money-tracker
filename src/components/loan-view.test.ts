import { describe, expect, it } from "vitest";

import { dealCrumb, dealStatus, moreActions, pawnWords, statusNote } from "@/components/loan-view";
import { dealById, dealState } from "@/lib/deals";
import { account, move, state } from "@/lib/fixtures";
import type { AppState } from "@/lib/model";
import type { Ctx } from "@/lib/nav";

const bike = account({ id: "x", type: "asset", name: "Bike" });
const pawn = account({
  id: "p",
  type: "debt",
  name: "Pawn of Bike",
  person: "Ali",
  pawnOf: "x",
  start: "2026-03-01",
});
const bank = account({ id: "w", name: "Bank" });
const buy = move({ id: "buy-x", kind: "buy", to: "x", amount: 2000, date: "2026-02-01" });
const lent = move({ id: "l", kind: "lend", from: "p", amount: 800, date: "2026-03-01" });
const loss = move({ id: "end-x", kind: "lose", from: "x", amount: 0, date: "2026-06-01" });
const paid = move({ id: "r", kind: "repay", to: "p", amount: 800, date: "2026-07-01" });
const open = state({ accounts: [bank, bike, pawn], moves: [buy, lent] });
const lost = { ...open, moves: [buy, lent, loss] };
const DAY = "2026-12-01";

const loanIn = (s: AppState) => {
  const loan = dealById(s, "p");
  if (!loan) throw new Error("The fixture has no pawn debt");
  return loan;
};
const status = (s: AppState) => dealStatus(loanIn(s), dealState(loanIn(s), DAY))?.text;
const note = (s: AppState) => statusNote(loanIn(s), dealState(loanIn(s), DAY));
const noop = async () => {};
const labels = (s: AppState) => {
  const act = { archive: noop, restore: noop, remove: noop, remind: noop };
  const ctx = { data: s, go: () => {} } as unknown as Ctx;
  return moreActions(ctx, loanIn(s), dealState(loanIn(s), DAY), act).map((a) => a.label);
};

describe("a pawn debt", () => {
  it("names its asset, or says that it is gone", () => {
    expect(pawnWords(open, loanIn(open))).toBe("pawn of Bike");
    const alone = { ...open, accounts: [pawn] };
    expect(pawnWords(alone, loanIn(alone))).toBe("pawn of a removed asset");
    expect(labels(alone)).not.toContain("Open Bike");
  });

  it("offers no way to change a closed one", () => {
    expect(labels(open)).toContain("Edit terms");
    expect(labels(lost)).toEqual(["Open Bike", "Archive", "Delete"]);
  });

  it("cannot be borrowed on again once it is paid off", () => {
    const back = { ...open, moves: [buy, lent, paid] };
    expect(labels(back)).toEqual(["Edit terms", "Open Bike", "Archive", "Delete"]);
    const plain = { ...back, accounts: [bank, { ...pawn, pawnOf: undefined }] };
    expect(labels(open).slice(0, 2)).toEqual(["Borrow more", "Add charge"]);
    expect(labels(plain).slice(0, 2)).toEqual(["Borrow more", "Add charge"]);
  });

  it("still says it was not redeemed once archived", () => {
    const shelved = { ...pawn, archived: "2026-08-01" };
    expect(note({ ...lost, accounts: [bike, shelved] })).toEqual({
      pills: [
        { text: "Archived 2026-08-01", colour: "gray" },
        { text: "Not redeemed", colour: "red" },
      ],
      text: "Hidden from the list.",
    });
    expect(note({ ...open, accounts: [bike, shelved] })?.pills).toHaveLength(1);
    expect(note(open)).toBe(null);
  });

  it("shortens a long asset name in the menu", () => {
    const long = { ...bike, name: "Old motorbike with quite a long name" };
    expect(labels({ ...lost, accounts: [long, pawn] })[0]).toBe("Open Old motorbike with quit…");
  });

  it("reads as not redeemed only while it is unpaid", () => {
    expect(status(open)).toBe(undefined);
    expect(status(lost)).toBe("Not redeemed");
    expect(status({ ...lost, moves: [...lost.moves, paid] })).toBe("Paid off");
  });
});

describe("dealCrumb", () => {
  it("names the page Back returns to: the asset, else the account, else Finances", () => {
    expect(dealCrumb(open, { asset: "x", account: "w" })).toBe("Bike");
    expect(dealCrumb(open, { account: "w" })).toBe("Bank");
    expect(dealCrumb(open, {})).toBe("Finances");
  });
});
