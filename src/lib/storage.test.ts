import { describe, expect, it, vi } from "vitest";

import { eraseAll } from "@/lib/storage";

describe("eraseAll", () => {
  it("clears the data under this key and the old one", () => {
    const removed: string[] = [];
    vi.stubGlobal("localStorage", { removeItem: (k: string) => removed.push(k) });
    eraseAll();
    vi.unstubAllGlobals();
    expect(removed).toEqual(expect.arrayContaining(["money-tracker-v2", "money-tracker-v1"]));
  });
});
