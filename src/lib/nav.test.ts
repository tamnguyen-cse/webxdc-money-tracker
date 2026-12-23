import { describe, expect, it } from "vitest";

import { fromAccount } from "@/lib/nav";

describe("fromAccount", () => {
  it("goes back to the account page when the deal is left", () => {
    expect(fromAccount(null, "a")).toEqual({ kind: "account", id: "a" });
    expect(fromAccount(null, undefined)).toBeNull();
  });

  it("is kept through the deal's page and panes", () => {
    expect(fromAccount({ kind: "loan", id: "d" }, "a")).toEqual({
      kind: "loan",
      id: "d",
      account: "a",
    });
    const pane = { kind: "loan-entry", loan: "d", entry: "repay", id: null } as const;
    expect(fromAccount(pane, "a")).toEqual({ ...pane, account: "a" });
  });

  it("leaves other places alone", () => {
    expect(fromAccount({ kind: "help" }, "a")).toEqual({ kind: "help" });
    expect(fromAccount({ kind: "loan", id: "d" }, undefined)).toEqual({ kind: "loan", id: "d" });
  });
});
