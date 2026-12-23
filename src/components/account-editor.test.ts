import { describe, expect, it } from "vitest";

import { accountDraft, draftProblem, saveAccount } from "@/components/account-editor";
import { balanceOf } from "@/lib/accounts";
import { account, move, state } from "@/lib/fixtures";
import { today } from "@/lib/model";

const draft = (over: object = {}) => ({
  ...accountDraft(state(), undefined),
  name: "Cash",
  ...over,
});

describe("draftProblem", () => {
  it("asks for a name", () => {
    expect(draftProblem(draft({ name: "  " }), true)).toBe("Name the account.");
  });

  it("accepts a negative or empty balance of a new account", () => {
    expect(draftProblem(draft({ balance: "-40" }), true)).toBe("");
    expect(draftProblem(draft({ balance: "" }), true)).toBe("");
  });

  it("refuses a broken formula in the balance of a new account only", () => {
    expect(draftProblem(draft({ balance: "8+" }), true)).not.toBe("");
    expect(draftProblem(draft({ balance: "8+" }), false)).toBe("");
  });

  it("refuses a fund target that is not above zero, and ignores it on a current", () => {
    expect(draftProblem(draft({ type: "fund", target: "0" }), true)).not.toBe("");
    expect(draftProblem(draft({ type: "current", target: "0" }), true)).toBe("");
  });
});

describe("saveAccount", () => {
  it("adds a new account as the default with its balance dated today", () => {
    const s = state();
    saveAccount(s, { id: "a", isNew: true }, draft({ balance: "-40" }));
    expect(s.settings.defaultAccount).toBe("a");
    expect(balanceOf(s, "a", today())).toBe(-4000);
  });

  it("drops the target when a fund becomes a current, and records no balance", () => {
    const s = state({
      accounts: [account({ id: "a", type: "fund", target: 100, targetDate: "2027-01-01" })],
      moves: [move({ id: "m", kind: "income", to: "a", amount: 5 })],
    });
    saveAccount(s, { id: "a", isNew: false }, draft({ type: "current", balance: "9" }));
    expect(s.accounts[0]).not.toHaveProperty("target");
    expect(s.accounts[0]).not.toHaveProperty("targetDate");
    expect(s.moves).toHaveLength(1);
  });
});
