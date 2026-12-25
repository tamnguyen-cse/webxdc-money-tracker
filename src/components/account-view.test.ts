import { describe, expect, it } from "vitest";

import {
  accountPageId,
  estimateLines,
  moreActions,
  overspentWays,
  progressLine,
} from "@/components/account-view";
import { account, move, state } from "@/lib/fixtures";
import type { Ctx } from "@/lib/nav";

describe("accountPageId", () => {
  it("keeps the page under its own panes and its transactions", () => {
    expect(accountPageId({ kind: "account", id: "a" })).toBe("a");
    expect(accountPageId({ kind: "account-edit", id: "a", fromView: true })).toBe("a");
    expect(accountPageId({ kind: "set-balance", id: "a" })).toBe("a");
    expect(accountPageId({ kind: "move", id: "m", account: "a" })).toBe("a");
    expect(accountPageId({ kind: "move-edit", id: null, fromView: false, account: "a" })).toBe("a");
  });

  it("is closed otherwise", () => {
    expect(accountPageId(null)).toBeNull();
    expect(accountPageId({ kind: "account-edit", id: null, fromView: false })).toBeNull();
    expect(accountPageId({ kind: "move", id: "m" })).toBeNull();
    expect(accountPageId({ kind: "loan-edit", id: null, fromView: false })).toBeNull();
  });
});

describe("accountPageId under a deal", () => {
  it("keeps the page under a deal opened from it, and under its panes", () => {
    expect(accountPageId({ kind: "loan", id: "d", account: "a" })).toBe("a");
    expect(accountPageId({ kind: "loan-edit", id: "d", fromView: true, account: "a" })).toBe("a");
    const pane = { kind: "loan-entry", loan: "d", entry: "repay", id: null } as const;
    expect(accountPageId({ ...pane, account: "a" })).toBe("a");
    expect(accountPageId(pane)).toBeNull();
    expect(accountPageId({ kind: "loan", id: "d" })).toBeNull();
  });

  it("stays under an asset opened from its transactions", () => {
    expect(accountPageId({ kind: "asset", id: "x", account: "a" })).toBe("a");
    expect(accountPageId({ kind: "asset-entry", id: "x", entry: "buy", account: "a" })).toBe("a");
    expect(accountPageId({ kind: "asset-edit", id: null })).toBeNull();
  });

  it("does not open for a pawn that names its receiving account", () => {
    const preset = { account: "a", amount: 1 };
    const pawn = { kind: "loan-edit", id: null, fromView: false, asset: "x", preset } as const;
    expect(accountPageId(pawn)).toBeNull();
  });

  it("keeps the page under Borrow", () => {
    const borrow = overspentWays("a", -100, "EUR").at(-1)?.to ?? null;
    expect(accountPageId(borrow)).toBe("a");
  });
});

describe("progressLine", () => {
  it("shows the balance against the target", () => {
    expect(progressLine(30000, 1000, "EUR")).toBe("€300.00 of €1,000.00 · 30%");
  });

  it("never shows a negative percentage", () => {
    expect(progressLine(-4000, 1000, "EUR")).toBe("−€40.00 of €1,000.00 · 0%");
  });
});

const borrowed = (amount: number) => ({
  kind: "loan-edit",
  id: null,
  fromView: false,
  kind0: "borrowed",
  preset: { account: "a", amount },
});
const added = (preset: object) => ({
  kind: "move-edit",
  id: null,
  fromView: false,
  account: "a",
  preset,
});

describe("overspentWays", () => {
  it("presets income, a move and a debt of the missing amount in whole units", () => {
    expect(overspentWays("a", -4050, "EUR").map((w) => w.to)).toEqual([
      added({ kind: "income", to: "a" }),
      added({ kind: "move", to: "a" }),
      borrowed(40.5),
    ]);
  });

  it("keeps yen whole", () => {
    expect(overspentWays("a", -4000, "JPY").at(-1)?.to).toEqual(borrowed(4000));
  });
});

const labels = (moves: ReturnType<typeof move>[]) => {
  const a = account({ id: "a", archived: "2026-12-01" });
  const ctx = { data: state({ accounts: [a], moves }) } as Ctx;
  const act = { archive: async () => {}, remove: async () => {}, restore() {}, makeDefault() {} };
  return moreActions(ctx, a, act).map((x) => x.label);
};

describe("moreActions of an archived account", () => {
  it("offers Delete Forever only when it can be deleted", () => {
    expect(labels([])).toEqual(["Delete Forever"]);
    expect(labels([move({ id: "m", from: "a" })])).toEqual([]);
  });
});

describe("estimateLines", () => {
  it("words the estimate, and warns only when splits take it below zero", () => {
    expect(estimateLines(null, 100, "EUR")).toEqual({ value: "", note: "", low: false });
    expect(estimateLines({ after: 30000, missing: 0 }, 50000, "EUR")).toEqual({
      value: "about €300.00",
      note: "",
      low: false,
    });
    expect(estimateLines({ after: -5000, missing: 0 }, 15000, "EUR").low).toBe(true);
    expect(estimateLines({ after: -5000, missing: 0 }, -1000, "EUR").low).toBe(false);
    expect(estimateLines({ after: null, missing: 1 }, 100, "EUR")).toEqual({
      value: "",
      note: "The estimate leaves out 1 split (no exchange rate yet).",
      low: false,
    });
  });
});
