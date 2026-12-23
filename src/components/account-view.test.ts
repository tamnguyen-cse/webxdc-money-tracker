import { describe, expect, it } from "vitest";

import { accountPageId, progressLine } from "@/components/account-view";

describe("accountPageId", () => {
  it("keeps the page under its own panes and its transactions", () => {
    expect(accountPageId({ kind: "account", id: "a" })).toBe("a");
    expect(accountPageId({ kind: "account-edit", id: "a", fromView: true })).toBe("a");
    expect(accountPageId({ kind: "set-balance", id: "a" })).toBe("a");
    expect(accountPageId({ kind: "move", id: "m", account: "a" })).toBe("a");
    expect(accountPageId({ kind: "move-edit", id: null, fromView: false, account: "a" })).toBe("a");
  });

  it("is closed otherwise", () => {
    expect(accountPageId(null)).toBeNull();
    expect(accountPageId({ kind: "account-edit", id: null, fromView: false })).toBeNull();
    expect(accountPageId({ kind: "move", id: "m" })).toBeNull();
    expect(accountPageId({ kind: "loan-edit", id: null, fromView: false })).toBeNull();
  });
});

describe("progressLine", () => {
  it("shows the balance against the target", () => {
    expect(progressLine(30000, 1000, "EUR")).toBe("€300.00 of €1,000.00 · 30%");
  });

  it("never shows a negative percentage", () => {
    expect(progressLine(-4000, 1000, "EUR")).toBe("−€40.00 of €1,000.00 · 0%");
  });
});
