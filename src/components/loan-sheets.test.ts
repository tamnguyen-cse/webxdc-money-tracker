import { describe, expect, it } from "vitest";

import { sideOptions } from "@/components/loan-sheets";
import { NOT_CHOSEN, type SavedSide } from "@/lib/deal-draft";
import { account, state } from "@/lib/fixtures";

const s = state({
  accounts: [
    account({ id: "eur", name: "Bank" }),
    account({ id: "usd", name: "Dollars", currency: "USD" }),
    account({ id: "usd2", name: "Old dollars", currency: "USD", archived: "2026-12-01" }),
    account({ id: "d", type: "loan" }),
  ],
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

describe("sideOptions of an entry with no account chosen", () => {
  it("shows Choose an account beside an explicit Not from an account", () => {
    expect(sideOptions(s, NOT_CHOSEN).slice(0, 2)).toEqual([
      { value: NOT_CHOSEN, label: "Choose an account" },
      { value: "", label: "Not from an account" },
    ]);
  });

  it("offers no empty choice when an account is needed", () => {
    const first = (value: string) => sideOptions(s, value, undefined, null).slice(0, 2);
    const bank = { value: "eur", label: "Bank" };
    expect(first(NOT_CHOSEN)).toEqual([{ value: NOT_CHOSEN, label: "Choose an account" }, bank]);
    expect(first("")).toEqual([{ value: "", label: "Choose an account" }, bank]);
    expect(first("eur")[0]).toEqual(bank);
    expect(sideOptions(s, "", undefined, "Already owned")[0]?.label).toBe("Already owned");
  });
});
