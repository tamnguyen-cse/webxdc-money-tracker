import { describe, expect, it } from "vitest";

import { type Which, financeStats, summaryLine } from "@/components/finances-view";

const t = {
  owedToYou: 100,
  youOwe: 200,
  overdue: 1,
  overdueInvested: 2,
  putIn: 300,
  returns: 40,
  worth: 340,
  missing: 0,
};
const read = (which: Which) =>
  financeStats(which, t, undefined, "EUR", "2026-12-26").map((x) => [x.value, x.label]);
const labels = (which: Which) => read(which).map(([, label]) => label);

describe("the band's figures", () => {
  it("sums every kind, overdue investments included", () => {
    expect(read("all")).toEqual([
      ["€1.00", "owed to you"],
      ["€2.00", "you owe"],
      ["€3.00", "invested"],
      ["3", "overdue"],
    ]);
  });

  it("keeps the loan and the investment figures under their kinds", () => {
    expect(labels("lent")).toEqual(["owed to you", "you owe", "overdue", "net"]);
    expect(read("lent")[2]![0]).toBe("1");
    expect(read("borrowed")).toEqual(read("lent"));
    expect(labels("invested")).toEqual(["put in", "returns received", "worth", "next payout"]);
  });
});

it("counts the deals, with what had no rate", () => {
  expect(summaryLine({ count: 0, archived: 0, missing: 0 })).toBe("What you lend, owe and invest");
  expect(summaryLine({ count: 0, archived: 2, missing: 0 })).toBe("0 deals · 2 archived");
  expect(summaryLine({ count: 1, archived: 2, missing: 1 })).toBe(
    "1 deal · 2 archived · 1 left out (no exchange rate yet)",
  );
});
