import { describe, expect, it } from "vitest";

import { accountOptions } from "@/components/pickers";
import { account, state } from "@/lib/fixtures";

const s = state({
  accounts: [account({ id: "bank" }), account({ id: "old", archived: "2026-12-01" })],
});
const bank = { value: "bank", label: "bank" };

describe("accountOptions", () => {
  it("asks for a choice when there is no value and no `none`", () => {
    expect(accountOptions(s, "")).toEqual([{ value: "", label: "Choose an account" }, bank]);
  });

  it("labels the empty value with `none`", () => {
    expect(accountOptions(s, "", "Not from an account")).toEqual([
      { value: "", label: "Not from an account" },
      bank,
    ]);
  });

  it("offers only the accounts in use beside a live value", () => {
    expect(accountOptions(s, "bank")).toEqual([bank]);
  });

  it("keeps the record's archived account", () => {
    expect(accountOptions(s, "old")).toEqual([bank, { value: "old", label: "old" }]);
  });

  it("keeps an account that has not arrived by sync", () => {
    expect(accountOptions(s, "gone")).toEqual([bank, { value: "gone", label: "Removed account" }]);
  });
});
