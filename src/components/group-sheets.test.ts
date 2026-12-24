import { describe, expect, it, vi } from "vitest";

import { coveredBy, groupActions } from "@/components/group-sheets";
import { group, move, state } from "@/lib/fixtures";

const act = () => ({ complete: vi.fn(), remove: vi.fn() });
const labels = (over: Parameters<typeof group>[0]) =>
  groupActions(group(over), act()).map((a) => a.label);

describe("a split's ⋯ menu", () => {
  it("offers Complete and Delete while in progress", () => {
    expect(labels({})).toEqual(["Complete", "Delete"]);
  });

  it("offers only Delete once completed", () => {
    expect(labels({ completed: "2026-12-05" })).toEqual(["Delete"]);
  });
});

describe("a completed split's Covered by", () => {
  const g = group({ account: "bank", completed: "2026-12-05" });

  it("follows its transaction to the account it was moved to", () => {
    const moved = move({ id: "split-g", from: "cash", split: "g" });
    expect(coveredBy(state({ moves: [moved] }), g)).toBe("cash");
  });

  it("is the chosen account while there is no transaction", () => {
    const other = move({ id: "split-h", from: "cash", split: "h" });
    expect(coveredBy(state({ moves: [other] }), g)).toBe("bank");
    expect(coveredBy(state(), group())).toBeUndefined();
  });
});
