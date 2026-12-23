import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

import { describe, expect, it } from "vitest";

import { balances } from "@/lib/accounts";
import { looksLikeData, parseState } from "@/lib/model";

/* data/seed.js is a classic script that sets a global, so it is run rather than imported. */
function sample(): unknown {
  const window: { MT_SEED?: unknown } = {};
  runInNewContext(readFileSync(new URL("../../data/seed.js", import.meta.url), "utf8"), {
    window,
  });
  return window.MT_SEED;
}

describe("the sample seed", () => {
  const s = parseState(sample());
  const ids = new Set(s.accounts.map((a) => a.id));

  it("is this app's data", () => {
    expect(looksLikeData(sample())).toBe(true);
    expect(s.moves.length).toBeGreaterThan(0);
  });

  it("names an account on every side of every move", () => {
    const named = s.moves.flatMap((m) => [m.from, m.to].filter((id) => id !== undefined));
    expect(named.filter((id) => !ids.has(id))).toEqual([]);
  });

  it("has one of each account, a default, and nothing overspent", () => {
    const types = new Set(s.accounts.map((a) => a.type));
    expect([...types].sort()).toEqual(["current", "debt", "fund", "investment", "loan"]);
    expect(ids.has(s.settings.defaultAccount ?? "")).toBe(true);
    const held = [...balances(s, "9999-12-31").values()];
    expect(held.every((v) => v > 0)).toBe(true);
  });
});
