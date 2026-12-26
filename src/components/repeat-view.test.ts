import { describe, expect, it } from "vitest";

import { itemActions, itemAmount, itemLine, itemPills, sortItems } from "@/components/repeat-view";
import { account, repeat, state } from "@/lib/fixtures";

const DAY = "2027-01-10";
const s = state({
  accounts: [account({ id: "bank", name: "Bank" }), account({ id: "food", name: "Food" })],
});
const rent = repeat({ id: "r", next: "2027-02-01" });
const texts = (r: typeof rent) => itemPills(r, DAY).map((p) => p.text);

describe("an item in a list", () => {
  it("shows its amount from the account it is listed on, and about when it varies", () => {
    expect(itemAmount(s, rent)).toBe("−€10.00");
    expect(itemAmount(s, { ...rent, varies: true })).toBe("about −€10.00");
    expect(itemAmount(s, { ...rent, kind: "move", to: "food" })).toBe("€10.00");
    expect(itemAmount(s, { ...rent, kind: "move", to: "food" }, "food")).toBe("+€10.00");
  });

  it("says how often it comes and whether it still does", () => {
    expect(texts(rent)).toEqual(["Monthly"]);
    expect(texts({ ...rent, paused: true })).toEqual(["Monthly", "Paused"]);
    expect(texts({ ...rent, end: "2027-01-15" })).toEqual(["Monthly", "Ended"]);
    expect(texts({ ...rent, next: "2027-01-01", varies: true })).toEqual(["Monthly", "Due"]);
  });

  it("names the next date only while there is one", () => {
    expect(itemLine(s, { ...rent, kind: "move", to: "food" }, DAY)).toBe(
      "next 01 Feb · Bank to Food",
    );
    expect(itemLine(s, { ...rent, paused: true }, DAY)).toBe("Bank");
    expect(itemLine(s, { ...rent, end: "2027-01-15" }, DAY)).toBe("Bank");
  });

  it("lists the running ones by their next date, then the paused, then the ended", () => {
    const items = [
      repeat({ id: "ended", end: "2026-12-31" }),
      repeat({ id: "paused", paused: true }),
      repeat({ id: "late", next: "2027-05-01" }),
      repeat({ id: "soon", next: "2027-02-01" }),
    ];
    expect(sortItems(items).map((r) => r.id)).toEqual(["soon", "late", "paused", "ended"]);
  });
});

it("offers what fits its state", () => {
  expect(itemActions(rent)).toEqual(["Skip next", "Pause"]);
  expect(itemActions({ ...rent, paused: true })).toEqual(["Resume"]);
  expect(itemActions({ ...rent, end: "2027-01-15" })).toEqual([]);
});
