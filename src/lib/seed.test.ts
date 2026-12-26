import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

import { describe, expect, it } from "vitest";

import { balanceOf, balances, isEveryday } from "@/lib/accounts";
import { assetState, assetsOf } from "@/lib/assets";
import { collectionState, collectionsOf, costTarget } from "@/lib/collections";
import { splitEstimate } from "@/lib/covering";
import { looksLikeData, parseState } from "@/lib/model";
import { addDue, dueNow, madeBy, repeatsOf, waitReason } from "@/lib/repeats";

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
    const every = ["asset", "collection", "debt", "fund", "investment", "loan", "wallet"];
    expect([...types].sort()).toEqual(every);
    expect(ids.has(s.settings.defaultAccount ?? "")).toBe(true);
    const held = [...balances(s, "9999-12-31").values()];
    expect(held.every((v) => v > 0)).toBe(true);
  });

  it("has an owned asset with an estimate, and costs only name assets and groups", () => {
    const [asset] = assetsOf(s);
    const state = assetState(s, asset!, "2026-12-24");
    expect(state.status).toBe("owning");
    expect(state.ifSold).not.toBeNull();
    const named = s.moves.flatMap((m) => (m.asset ? [m.asset] : []));
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((id) => !costTarget(s, id))).toEqual([]);
  });

  it("has a group with something owned, something sold and a shared cost", () => {
    const groups = collectionsOf(s);
    expect(groups).toHaveLength(1);
    const state = collectionState(s, groups[0]!, "2026-12-24");
    expect(state.owned).toBeGreaterThan(0);
    expect(state.sold).toBeGreaterThan(0);
    expect(state.shared).toBeGreaterThan(0);
    expect(state.ifAllSold).not.toBeNull();
    expect([state.foreign, state.unarrived]).toEqual([0, 0]);
  });

  it("has repeating items that can all run, one of them waiting for its amount", () => {
    const items = repeatsOf(s);
    expect(items).toHaveLength(s.repeats.length);
    expect(items.map((r) => r.kind).sort()).toEqual(["income", "move", "spend"]);
    expect(items.filter((r) => waitReason(s, r) || !madeBy(s, r.id).length)).toEqual([]);
    expect(dueNow(s, "2026-12-26").map((r) => r.varies)).toEqual([true]);
    expect(addDue(structuredClone(s), "2026-12-26")).toEqual([]);
  });

  it("has a split in progress that an account covers, with room to spare", () => {
    expect(s.groups.filter((g) => !g.completed)).toHaveLength(1);
    const covers = new Set(s.accounts.filter(isEveryday).map((a) => a.id));
    expect(s.groups.filter((g) => !covers.has(g.account ?? ""))).toEqual([]);
    const main = s.accounts.find((a) => a.id === "sample-main")!;
    const balance = balanceOf(s, main.id, "9999-12-31");
    const estimate = splitEstimate(s, main, balance, null);
    expect(estimate?.missing).toBe(0);
    expect(estimate?.after).toBeGreaterThan(balance / 2);
    expect(estimate?.after).toBeLessThan(balance);
  });
});
