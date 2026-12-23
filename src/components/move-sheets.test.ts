import { type ReactElement, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { CategoryRow, SplitBanner, dealWord, pageActions } from "@/components/move-sheets";
import { account, group, move, state } from "@/lib/fixtures";
import type { DealType } from "@/lib/model";
import type { Ctx } from "@/lib/nav";

type Button = ReactElement<{ children: string; onClick: () => void }>;

const entry = move({ id: "m", kind: "lend", from: "bank", to: "d", amount: 5 });
function actions(type: DealType | null, from?: string) {
  const deals = type ? [account({ id: "d", type })] : [];
  const data = state({ accounts: [account({ id: "bank" }), ...deals], moves: [entry] });
  const go = vi.fn();
  const out = pageActions({ data, go } as unknown as Ctx, entry, from, () => {});
  return { main: out.main as Button | null, more: out.more.map((x) => x.label), go };
}

describe("an entry's page", () => {
  it("offers only Open while its deal exists, naming what it is", () => {
    for (const [type, label] of [
      ["loan", "Open Loan"],
      ["debt", "Open Debt"],
      ["investment", "Open Investment"],
    ] as const) {
      const { main, more } = actions(type);
      expect(main?.props.children).toBe(label);
      expect(more).toEqual([]);
    }
  });

  it("can be deleted once its deal is gone", () => {
    const { main, more } = actions(null);
    expect(main).toBeNull();
    expect(more).toEqual(["Delete"]);
  });

  it("carries the account page it was opened from to the deal", () => {
    const { main, go } = actions("debt", "bank");
    main?.props.onClick();
    expect(go).toHaveBeenCalledWith({ kind: "loan", id: "d", account: "bank" });
  });

  it("calls the deal by its type", () => {
    expect([dealWord("loan"), dealWord("debt"), dealWord("investment")]).toEqual([
      "Loan",
      "Debt",
      "Investment",
    ]);
  });
});

describe("a split's parts on the page", () => {
  const m = move({
    id: "split-g",
    from: "bank",
    split: "g",
    parts: [
      { category: "Food", amount: 0.74 },
      { category: "", amount: 0.49 },
    ],
  });
  const rows = (accounts: ReturnType<typeof account>[]) =>
    renderToStaticMarkup(createElement(CategoryRow, { s: state({ accounts }), m }));

  it("shows each part with its amount", () => {
    const out = rows([account({ id: "bank" })]);
    for (const text of ["Food", "€0.74", "Uncategorised", "€0.49"]) expect(out).toContain(text);
  });

  it("shows each part without an amount while the account's currency is unknown", () => {
    const out = rows([]);
    expect(out).toContain("Food");
    expect(out).toContain("Uncategorised");
    expect(out).not.toMatch(/0\.(74|49)/);
  });
});

const splitBanner = (groups: ReturnType<typeof group>[]) =>
  renderToStaticMarkup(createElement(SplitBanner, { s: state({ groups }), id: "g" }));

describe("the banner on a split's transaction", () => {
  it("names the split", () => {
    expect(splitBanner([group()])).toContain("From the split “Trip”. Its amounts are fixed.");
  });

  it("does not say a split it cannot find was deleted: it may not have synced yet", () => {
    expect(splitBanner([])).toContain(
      "From a split that is not on this device. Its amounts are fixed.",
    );
  });
});
