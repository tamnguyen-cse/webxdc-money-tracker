import { describe, expect, it } from "vitest";

import { accountDraft, draftProblem, saveAccount } from "@/components/account-editor";
import { balanceOf } from "@/lib/accounts";
import { account, move, state } from "@/lib/fixtures";
import { today } from "@/lib/model";
import { commaRead, readAs } from "@/lib/money";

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

describe("a target near zero", () => {
  it("is refused when it rounds to zero in the account's currency", () => {
    expect(draftProblem(draft({ type: "fund", target: "0.004" }), true)).not.toBe("");
    expect(draftProblem(draft({ type: "fund", target: "0.4", currency: "VND" }), true)).not.toBe(
      "",
    );
  });

  it("is stored rounded", () => {
    const s = state();
    saveAccount(s, { id: "a", isNew: true }, draft({ type: "fund", target: "10.006" }));
    expect(s.accounts[0]?.target).toBe(10.01);
  });
});

describe("readAs", () => {
  it("shows the value as calc reads it", () => {
    expect(readAs("1,000", "EUR")).toBe("= €1.00");
    expect(readAs("-40", "EUR")).toBe("= −€40.00");
  });

  it("shows nothing for an empty or unfinished text", () => {
    expect(readAs("  ", "EUR")).toBe("");
    expect(readAs("8+", "EUR")).toBe("");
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

describe("commaRead", () => {
  it("shows how a text with a comma was read", () => {
    expect(commaRead("250,000", "VND")).toBe("= ₫250");
  });

  it("says nothing without a comma, or for a text that can't be read", () => {
    expect(commaRead("250000", "VND")).toBe("");
    expect(commaRead("1,000.50", "EUR")).toBe("");
  });
});
