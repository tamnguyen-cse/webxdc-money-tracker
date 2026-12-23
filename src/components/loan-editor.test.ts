import { describe, expect, it } from "vitest";

import { closedEditor } from "@/components/loan-editor";

const borrow = {
  kind: "loan-edit",
  id: null,
  fromView: false,
  kind0: "borrowed",
  preset: { account: "a", amount: 5 },
} as const;

describe("closedEditor", () => {
  it("returns to the account page Borrow came from when cancelled", () => {
    expect(closedEditor(borrow, null, undefined)).toEqual({ kind: "account", id: "a" });
  });

  it("opens a new deal on its page", () => {
    expect(closedEditor(borrow, "x", undefined)).toEqual({ kind: "loan", id: "x" });
  });

  it("returns an edit to the deal's page, with the account page under it", () => {
    const edit = { kind: "loan-edit", id: "d", fromView: true, account: "a" } as const;
    expect(closedEditor(edit, null, "d")).toEqual({ kind: "loan", id: "d", account: "a" });
  });

  it("closes a new deal opened from the list", () => {
    expect(closedEditor({ kind: "loan-edit", id: null, fromView: false }, null, undefined)).toBe(
      null,
    );
  });
});
