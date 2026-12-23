import { describe, expect, it, vi } from "vitest";

import { groupActions } from "@/components/group-sheets";
import { group } from "@/lib/fixtures";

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
