import { describe, expect, it } from "vitest";

import { account, move, state } from "@/lib/fixtures";
import {
  type MoveDraft,
  arrivingCur,
  contentOf,
  draftMove,
  goneProblem,
  hasUnarrived,
  isEditable,
  moveDraftErrors,
  moveDraftOf,
  moveDraftProblem,
  newMoveDraft,
  patchDraft,
} from "@/lib/move-draft";
import { type Move, today } from "@/lib/model";
import type { Rates } from "@/lib/money";

const s = state({
  accounts: [
    account({ id: "bank" }),
    account({ id: "cash" }),
    account({ id: "usd", currency: "USD" }),
    account({ id: "yen", currency: "JPY" }),
    account({ id: "bike", type: "asset" }),
    account({ id: "gold", type: "asset", currency: "JPY" }),
    account({ id: "watch", type: "asset", currency: "USD" }),
  ],
  settings: { currency: "EUR", categories: [], defaultAccount: "bank" },
});

const typed = (d: MoveDraft, text: string): MoveDraft => ({ ...d, amount: text });
const RATES = { USD: 1.25 };
/* The amount as the editor's field would set it. */
const pay = (d: MoveDraft, text: string, rates: Rates | null = null) =>
  patchDraft(s, d, { amount: text }, rates);

describe("move draft", () => {
  it("starts spending from, and income into, the default account", () => {
    expect(newMoveDraft(s, undefined)).toMatchObject({ kind: "spend", from: "bank" });
    expect(newMoveDraft(s, { kind: "income" })).toMatchObject({ to: "bank" });
    expect(newMoveDraft(s, { kind: "move", to: "cash" })).toMatchObject({
      from: "bank",
      to: "cash",
    });
    expect(newMoveDraft(s, { kind: "move", to: "bank" })).toMatchObject({
      from: "",
      to: "bank",
    });
  });

  it("says what is missing", () => {
    const d = { ...newMoveDraft(s, undefined), name: "Market" };
    expect(moveDraftProblem(s, { ...typed(d, "5"), from: "" })).toBe("Choose an account.");
    expect(moveDraftProblem(s, { ...typed(d, "5"), name: "" })).toBe(
      "Say what it was first (the title).",
    );
    const m = typed(newMoveDraft(s, { kind: "move" }), "5");
    expect(moveDraftProblem(s, { ...m, to: "" })).toBe("Choose both accounts.");
    expect(moveDraftProblem(s, { ...m, to: "bank" })).toBe("Choose two different accounts.");
  });

  it("needs the arriving amount when there is no rate", () => {
    const m = typed(newMoveDraft(s, { kind: "move", to: "usd" }), "80");
    expect(moveDraftProblem(s, m)).toBe("Type how much arrives in USD.");
    const ok = { ...m, arrives: "100", arrivesSet: true };
    expect(moveDraftProblem(s, ok)).toBe("");
    expect(draftMove(s, ok, "m")).toMatchObject({
      from: "bank",
      to: "usd",
      amount: 80,
      toAmount: 100,
    });
  });

  it("never takes an empty, zero or malformed arriving amount", () => {
    const m = typed(newMoveDraft(s, { kind: "move", to: "usd" }), "80");
    for (const arrives of ["", "0", "5+", "-3", "0.001"]) {
      expect(moveDraftProblem(s, { ...m, arrives, arrivesSet: true })).toBe(
        "Type how much arrives in USD.",
      );
    }
  });

  it("never stores a category on a move, or an account on the wrong side", () => {
    const m = {
      ...typed(newMoveDraft(s, { kind: "move", to: "cash" }), "5"),
      category: "Fun",
    };
    expect(draftMove(s, m, "m")).not.toHaveProperty("category");
    const spend = { ...typed(newMoveDraft(s, undefined), "5"), name: "x", to: "cash" };
    expect(draftMove(s, spend, "m")).not.toHaveProperty("to");
  });

  it("reads a saved move back unchanged", () => {
    const m = move({
      id: "m",
      kind: "move",
      from: "bank",
      to: "usd",
      amount: 80,
      toAmount: 100,
      name: "",
    });
    expect(draftMove(s, moveDraftOf(s, m, { USD: 2 }), "m")).toMatchObject({
      amount: 80,
      toAmount: 100,
    });
  });

  it("follows the rate until the arriving amount is typed", () => {
    const d = newMoveDraft(s, { kind: "move", to: "usd" });
    const m = patchDraft(s, d, { amount: "80" }, RATES);
    expect(m.arrives).toBe("100");
    const own = patchDraft(s, m, { arrives: "99", arrivesSet: true }, RATES);
    expect(patchDraft(s, own, { amount: "8" }, RATES).arrives).toBe("99");
  });

  it("drops the typed arriving amount when the receiving currency changes", () => {
    const d = typed(newMoveDraft(s, { kind: "move", to: "usd" }), "80");
    const own = { ...d, arrives: "100", arrivesSet: true };
    const next = patchDraft(s, own, { to: "cash" }, null);
    expect(next).toMatchObject({ arrives: "", arrivesSet: false });
    expect(draftMove(s, next, "m")).not.toHaveProperty("toAmount");
  });

  it("removes toAmount from an edited move that ends in one currency", () => {
    const m = move({ id: "m", kind: "move", from: "bank", to: "usd", amount: 80, toAmount: 100 });
    const next = patchDraft(s, moveDraftOf(s, m, null), { to: "cash" }, null);
    expect(draftMove(s, next, "m")).not.toHaveProperty("toAmount");
  });

  it("does not edit a record naming an account that has not arrived", () => {
    const m = move({ id: "m", kind: "move", from: "bank", to: "usd", amount: 80, toAmount: 100 });
    expect(isEditable(s, m)).toBe(true);
    expect(isEditable(s, { ...m, from: "ghost" })).toBe(false);
    expect(isEditable(s, { ...m, to: "ghost" })).toBe(false);
    expect(isEditable(s, move({ id: "n", from: "ghost" }))).toBe(false);
    expect(isEditable(s, move({ id: "a", kind: "adjust", to: "bank" }))).toBe(false);
    expect(hasUnarrived(s, { ...m, to: "ghost" })).toBe(true);
    expect(hasUnarrived(s, m)).toBe(false);
  });

  it("moves the account to the side the new type uses", () => {
    const spend = newMoveDraft(s, undefined);
    const income = patchDraft(s, spend, { kind: "income" }, null);
    expect(income).toMatchObject({ from: "", to: "bank" });
    expect(patchDraft(s, income, { kind: "spend" }, null)).toMatchObject({ from: "bank", to: "" });
    expect(patchDraft(s, income, { kind: "move" }, null)).toMatchObject({ from: "", to: "bank" });
    expect(patchDraft(s, spend, { kind: "move" }, null)).toMatchObject({ from: "bank", to: "" });
  });

  it("reads the amount in the currency of the account chosen, and writes no other", () => {
    const usd = patchDraft(
      s,
      { ...typed(newMoveDraft(s, undefined), "4+1"), name: "x" },
      { from: "usd" },
      RATES,
    );
    const m = draftMove(s, usd, "m");
    expect(m).toMatchObject({ from: "usd", amount: 5, expr: { amount: "4+1" } });
    expect(m).not.toHaveProperty("orig");
  });

  const sent = move({ id: "m", kind: "move", from: "bank", to: "usd", amount: 80, toAmount: 100 });

  it("follows the record's own rate when a saved move's amount changes", () => {
    const d = pay(moveDraftOf(s, sent, { USD: 2 }), "40", { USD: 2 });
    expect(draftMove(s, d, "m")).toMatchObject({ amount: 40, toAmount: 50 });
    const own = patchDraft(s, d, { arrives: "55", arrivesSet: true }, null);
    expect(draftMove(s, pay(own, "20"), "m")).toMatchObject({ amount: 20, toAmount: 55 });
  });

  it("leaves the saved rate behind when a currency changes, and takes it up again", () => {
    const away = patchDraft(s, moveDraftOf(s, sent, null), { to: "yen" }, { JPY: 160 });
    expect(away.arrives).toBe("12800");
    expect(patchDraft(s, away, { to: "usd" }, null).arrives).toBe("100");
    expect(patchDraft(s, moveDraftOf(s, sent, null), { from: "yen" }, null).arrives).toBe("");
  });

  it("turns a move into income from what arrived, and into spending from what left", () => {
    const got = { ...sent, toAmount: 97 };
    const d = moveDraftOf(s, got, RATES);
    const income = { ...patchDraft(s, d, { kind: "income" }, RATES), name: "x" };
    expect(draftMove(s, income, "m")).toMatchObject({ to: "usd", amount: 97 });
    const spend = { ...patchDraft(s, d, { kind: "spend" }, RATES), name: "x" };
    expect(draftMove(s, spend, "m")).toMatchObject({ from: "bank", amount: 80 });
    const again = patchDraft(
      s,
      patchDraft(s, income, { kind: "move" }, RATES),
      { from: "bank" },
      RATES,
    );
    expect(draftMove(s, again, "m")).toMatchObject({ amount: 80, toAmount: 97 });
  });

  it("takes the saved amount up again after a detour through another currency", () => {
    const was = { ...sent, orig: { cur: "GBP", amount: 70, rate: 1.142857 } as const };
    const x = {
      ...s,
      moves: [was],
      accounts: [...s.accounts, account({ id: "usd2", currency: "USD" })],
    };
    const steps: Partial<MoveDraft>[] = [
      { kind: "income" },
      { to: "usd2" },
      { kind: "move" },
      { from: "bank" },
    ];
    const back = steps.reduce<MoveDraft>(
      (d, p) => patchDraft(x, d, p, null),
      moveDraftOf(x, was, null),
    );
    expect(back).toMatchObject({ amount: "80", arrives: "100", to: "usd2" });
    expect(draftMove(x, back, "m")).toMatchObject({ amount: 80, toAmount: 100, orig: was.orig });
    const typedIn = [
      { kind: "income" },
      { amount: "120" },
      { kind: "move" },
      { from: "bank" },
    ] as Partial<MoveDraft>[];
    expect(
      typedIn.reduce<MoveDraft>((d, p) => patchDraft(x, d, p, null), moveDraftOf(x, was, null))
        .amount,
    ).toBe("120");
  });

  it("turns a move into income from an arriving amount that was only suggested", () => {
    const d = pay(newMoveDraft(s, { kind: "move", to: "usd" }), "80", RATES);
    const income = { ...patchDraft(s, d, { kind: "income" }, RATES), name: "x" };
    expect(draftMove(s, income, "m")).toMatchObject({ to: "usd", amount: 100 });
  });

  it("turns a typed move into income from the typed arriving amount", () => {
    const d = typed(newMoveDraft(s, { kind: "move", to: "usd" }), "80");
    const own = patchDraft(s, d, { arrives: "97", arrivesSet: true }, RATES);
    const income = { ...patchDraft(s, own, { kind: "income" }, RATES), name: "x" };
    expect(draftMove(s, income, "m")).toMatchObject({ amount: 97 });
  });

  it("keeps the fields it does not know when a record is saved again", () => {
    const old = { ...sent, category: "Fun", later: "kept", spread: true };
    const books = state({ ...s, moves: [old] });
    const d = patchDraft(books, moveDraftOf(books, old, null), { to: "cash" }, null);
    const next = draftMove(books, d, "m");
    expect(next).toMatchObject({ later: "kept", spread: true, to: "cash" });
    expect(next).not.toHaveProperty("toAmount");
    expect(next).not.toHaveProperty("category");
    expect(books.moves[0]).toEqual(old);
  });
});

describe("a record that was entered in another currency", () => {
  const paid = move({
    id: "p",
    from: "bank",
    amount: 90,
    name: "x",
    orig: { cur: "USD", amount: 100, rate: 0.9 },
    expr: { amount: "50+50" },
  });
  const x = { ...s, moves: [paid] };
  const opened = moveDraftOf(x, paid, RATES);
  const save = (d: MoveDraft) => draftMove(x, d, "p");

  it("opens with the amount as kept", () => {
    expect(opened.amount).toBe("90");
  });

  it("keeps what was entered while the amount stays", () => {
    expect(save({ ...opened, name: "y" })).toEqual({ ...paid, name: "y", updated: today() });
    const back = patchDraft(
      x,
      patchDraft(x, opened, { amount: "8" }, null),
      { amount: "90" },
      null,
    );
    expect(save(back)).toMatchObject({ orig: paid.orig, expr: paid.expr });
  });

  it("drops it, and its formula, with another amount", () => {
    const next = save(patchDraft(x, opened, { amount: "85" }, RATES));
    expect(next).toMatchObject({ amount: 85 });
    expect(next).not.toHaveProperty("orig");
    expect(next).not.toHaveProperty("expr");
    expect(save({ ...opened, amount: "80+5" })).toMatchObject({ expr: { amount: "80+5" } });
  });

  it("drops it when the same number is now in another currency", () => {
    const usd = patchDraft(x, opened, { from: "usd" }, RATES);
    expect(save(usd)).toMatchObject({ from: "usd", amount: 90 });
    expect(save(usd)).not.toHaveProperty("orig");
    expect(save(patchDraft(x, usd, { from: "cash" }, RATES))).toMatchObject({ orig: paid.orig });
  });
});

describe("a completed split's transaction", () => {
  const shared = move({
    id: "split-g",
    from: "bank",
    amount: 1.23,
    name: "Trip",
    split: "g",
    orig: { cur: "JPY", amount: 200, rate: 0.00615 },
    parts: [
      { category: "Food", amount: 0.74 },
      { category: "", amount: 0.49 },
    ],
  });

  it("changes only the name, date, account and notes of a completed split's transaction", () => {
    const x = { ...s, moves: [shared] };
    const d = patchDraft(x, moveDraftOf(x, shared, null), { name: "Weekend", from: "cash" }, null);
    expect(moveDraftProblem(x, d)).toBe("");
    expect(draftMove(x, d, "split-g")).toEqual({
      ...shared,
      name: "Weekend",
      from: "cash",
      updated: today(),
    });
    expect(moveDraftProblem(x, { ...d, from: "usd" })).toBe("Choose an account in EUR.");
  });

  it("is never rebuilt once its record is gone", () => {
    const x = { ...s, moves: [shared] };
    const d = moveDraftOf(x, shared, null);
    expect(goneProblem(x, d, "split-g")).toBe("");
    expect(goneProblem(s, d, "split-g")).toBe("This transaction was deleted.");
    expect(() => draftMove(s, d, "split-g")).toThrow("This transaction was deleted.");
  });
});

describe("a look at Income", () => {
  it("brings a move's amount back after a look at Income", () => {
    const start = patchDraft(
      s,
      newMoveDraft(s, { kind: "move", to: "usd" }),
      { amount: "80" },
      null,
    );
    const d = patchDraft(s, start, { arrives: "100", arrivesSet: true }, null);
    const income = patchDraft(s, d, { kind: "income" }, null);
    expect(income).toMatchObject({ amount: "100", to: "usd" });
    expect(patchDraft(s, income, { kind: "move" }, null)).toEqual(d);
    const typedIn = patchDraft(s, income, { amount: "120" }, null);
    expect(patchDraft(s, typedIn, { kind: "move" }, null).amount).toBe("120");
  });

  it("leaves a side that was not chosen yet empty", () => {
    const d = newMoveDraft(s, { kind: "move" });
    const income = patchDraft(s, d, { kind: "income" }, null);
    expect(income.to).toBe("bank");
    expect(patchDraft(s, income, { kind: "move" }, null)).toEqual(d);
  });
});

const through = (d: MoveDraft, ...kinds: MoveDraft["kind"][]) =>
  kinds.reduce((next, kind) => patchDraft(s, next, { kind }, null), d);
const saved = (kind: "spend" | "income", id: string) => {
  const side = kind === "spend" ? { from: id } : { to: id };
  return moveDraftOf(s, move({ id: "m", kind, amount: 5, name: "x", ...side }), null);
};

/* The editor asks before discarding only when this differs. */
describe("switching type and back", () => {
  it("leaves a saved income unchanged after a look at Move", () => {
    for (const id of ["bank", "usd"]) {
      const d = saved("income", id);
      expect(contentOf(through(d, "move", "income"))).toBe(contentOf(d));
    }
  });

  it("leaves a saved spending unchanged after Move, Income and back", () => {
    for (const id of ["bank", "usd"]) {
      const d = saved("spend", id);
      expect(contentOf(through(d, "move", "income", "spend"))).toBe(contentOf(d));
    }
  });

  it("leaves a new transaction unchanged after Move, Income and back", () => {
    const d = newMoveDraft(s, undefined);
    expect(contentOf(through(d, "move", "income", "spend"))).toBe(contentOf(d));
  });
});

const edit = (d: MoveDraft, patch: Partial<MoveDraft>, rates: Rates | null = null) =>
  patchDraft(s, d, patch, rates);

const upkeep = (asset: string, from = "bank") => ({
  ...edit(newMoveDraft(s, { kind: "spend", from, asset }), {
    amount: "50",
  }),
  name: "Service",
});

describe("upkeep of an asset", () => {
  const clean = move({
    id: "m",
    from: "bank",
    amount: 50,
    toAmount: 8000,
    asset: "gold",
    name: "Clean",
  });

  it("saves upkeep on its asset, with no second amount in one currency", () => {
    const m = draftMove(s, upkeep("bike"), "m");
    expect(m).toMatchObject({ kind: "spend", from: "bank", asset: "bike", amount: 50 });
    expect(m).not.toHaveProperty("toAmount");
  });

  it("asks for the amount in the asset's currency without a rate", () => {
    const d = upkeep("gold");
    expect(moveDraftProblem(s, d)).toBe("Type the amount in JPY.");
    const own = edit(d, { arrives: "8000", arrivesSet: true });
    expect(draftMove(s, own, "m")).toMatchObject({ amount: 50, toAmount: 8000, asset: "gold" });
  });

  it("drops the second amount in the asset's currency, and the asset with the type", () => {
    const x = { ...s, moves: [clean] };
    const d = moveDraftOf(x, clean, null);
    const yen = patchDraft(x, patchDraft(x, d, { from: "yen" }, null), { amount: "8000" }, null);
    expect(moveDraftProblem(x, yen)).toBe("");
    expect(draftMove(x, yen, "m")).toMatchObject({ from: "yen", amount: 8000, asset: "gold" });
    expect(draftMove(x, yen, "m")).not.toHaveProperty("toAmount");
    const income = patchDraft(x, d, { kind: "income" }, null);
    expect(income.amount).toBe("50");
    expect(draftMove(x, income, "m")).not.toHaveProperty("asset");
    expect(draftMove(x, income, "m")).not.toHaveProperty("toAmount");
  });

  it("edits upkeep whose asset is gone, but not whose account is", () => {
    expect(isEditable(s, { ...clean, asset: "gone" })).toBe(true);
    expect(isEditable(s, { ...clean, from: "ghost", asset: "gone" })).toBe(false);
    expect(isEditable(s, { ...clean, from: "ghost" })).toBe(false);
  });

  it("asks for a gone asset again, and never keeps its second amount for another", () => {
    const orphan = { ...clean, asset: "gone" };
    const x = { ...s, moves: [orphan] };
    const rates = { JPY: 200, USD: 1.25 };
    const d = moveDraftOf(x, orphan, rates);
    expect(moveDraftProblem(x, d)).toBe("Choose the asset again.");
    const chosen = (asset: string, r: Rates | null) => {
      const next = patchDraft(x, d, { asset }, r);
      return moveDraftProblem(x, next) || draftMove(x, next, "m");
    };
    for (const asset of ["", "bike"]) {
      expect(chosen(asset, null)).toMatchObject({ amount: 50 });
      expect(chosen(asset, null)).not.toHaveProperty("toAmount");
    }
    expect(chosen("", null)).not.toHaveProperty("asset");
    expect(chosen("watch", null)).toBe("Type the amount in USD.");
    expect(chosen("watch", rates)).toMatchObject({ asset: "watch", toAmount: 62.5 });
    expect(chosen("gone", rates)).toBe("Choose the asset again.");
  });

  it("asks for the second amount when the asset arrives while the editor is open", () => {
    const d = moveDraftOf(
      { ...s, accounts: s.accounts.filter((a) => a.id !== "gold") },
      clean,
      null,
    );
    expect(moveDraftProblem(s, d)).toBe("Type the amount in JPY.");
  });

  it("will not save on an asset that went while it was being edited", () => {
    const left = { ...s, accounts: s.accounts.filter((a) => a.id !== "gold") };
    expect(moveDraftProblem(left, moveDraftOf(s, clean, null))).toBe("Choose the asset again.");
  });

  it("reads saved upkeep back unchanged, whatever the rates say now", () => {
    for (const rates of [null, { JPY: 200 }]) {
      const d = moveDraftOf(s, clean, rates);
      expect(draftMove(s, d, "m")).toEqual({ ...clean, updated: today() });
    }
  });

  it("follows saved upkeep's own rate, not today's, when its amount changes", () => {
    const rates = { JPY: 200 };
    const d = moveDraftOf(s, clean, rates);
    const more = edit(d, { amount: "60" }, rates);
    expect(draftMove(s, more, "m")).toMatchObject({ amount: 60, toAmount: 9600 });
  });

  it("takes the saved second amount up again when the asset or account comes back", () => {
    const rates = { JPY: 200, USD: 1.25 };
    const d = moveDraftOf(s, clean, rates);
    for (const away of [{ asset: "bike" }, { asset: "watch" }, { asset: "" }, { from: "usd" }]) {
      const back = edit(edit(d, away, rates), { asset: "gold", from: "bank" }, rates);
      expect(contentOf(back)).toBe(contentOf(d));
    }
  });

  it("follows the rate of the asset chosen, until the second amount is typed", () => {
    const rates = { JPY: 160, USD: 1.25 };
    const gold = edit(upkeep(""), { asset: "gold" }, rates);
    expect(gold.arrives).toBe("8000");
    expect(edit(gold, { asset: "watch" }, rates).arrives).toBe("62.5");
    const own = edit(gold, { arrives: "7900", arrivesSet: true }, rates);
    expect(edit(own, { amount: "51" }, rates).arrives).toBe("7900");
    expect(edit(own, { asset: "watch" }, rates)).toMatchObject({
      arrives: "62.5",
      arrivesSet: false,
    });
  });

  it("forgets a typed second amount once the account is in the asset's currency", () => {
    const own = edit(upkeep("gold"), { arrives: "8000", arrivesSet: true });
    const yen = edit(own, { from: "yen" });
    expect(yen).toMatchObject({ arrives: "", arrivesSet: false });
    expect(edit(yen, { from: "bank" })).toMatchObject({ arrives: "", arrivesSet: false });
  });

  it("takes the asset off", () => {
    const x = { ...s, moves: [clean] };
    const m = draftMove(x, patchDraft(x, moveDraftOf(x, clean, null), { asset: "" }, null), "m");
    expect(m).not.toHaveProperty("asset");
    expect(m).not.toHaveProperty("toAmount");
  });

  it("brings a typed second amount back after a look at the other types", () => {
    const own = edit(upkeep("gold"), { arrives: "8000", arrivesSet: true });
    const seen = (...kinds: MoveDraft["kind"][]) =>
      kinds.reduce((d, kind) => edit(d, { kind }), own);
    expect(seen("income", "spend")).toEqual(own);
    expect(seen("move", "spend")).toEqual(own);
    expect(seen("income", "move", "income", "spend")).toEqual(own);
  });

  it("does not carry a second amount into a move", () => {
    const own = edit(upkeep("gold"), { arrives: "8000", arrivesSet: true });
    const moving = edit(own, { kind: "move" });
    expect(moving).toMatchObject({ from: "bank", to: "", arrives: "", arrivesSet: false });
    expect(draftMove(s, edit(moving, { to: "cash" }), "m")).not.toHaveProperty("asset");
  });
});

describe("a look at Spending", () => {
  it("brings a move's accounts back after a look at Spending", () => {
    const d = pay(newMoveDraft(s, { kind: "move", to: "cash" }), "80");
    const spend = patchDraft(s, d, { kind: "spend" }, null);
    expect(patchDraft(s, spend, { kind: "move" }, null)).toEqual(d);
  });

  it("keeps what was edited there instead", () => {
    const d = pay(newMoveDraft(s, { kind: "move", to: "cash" }), "80");
    const spend = pay(patchDraft(s, d, { kind: "spend" }, null), "90");
    expect(patchDraft(s, spend, { kind: "move" }, null)).toMatchObject({
      from: "bank",
      to: "",
      amount: "90",
    });
  });

  it("turns a move into spending from what left, also after a look at Income", () => {
    const d = moveDraftOf(
      s,
      move({ id: "m", kind: "move", from: "bank", to: "usd", amount: 80, toAmount: 97 }),
      null,
    );
    const spend = through(d, "income", "spend", "move", "spend");
    expect(spend).toMatchObject({ from: "bank", amount: "80" });
  });
});

const without = (id: string, moves: Move[]) => ({
  ...s,
  accounts: s.accounts.filter((a) => a.id !== id),
  moves,
});

const reopened = (m: Move, gone: string) => {
  const d = { ...moveDraftOf({ ...s, moves: [m] }, m, null), notes: "edited" };
  return moveDraftProblem(without(gone, [m]), d);
};

describe("an account that went away while the editor was open", () => {
  it("asks for another one for upkeep, spending and income", () => {
    const spent = move({ id: "m", from: "bank", amount: 50, name: "x" });
    expect(reopened({ ...spent, asset: "gold", toAmount: 8000 }, "bank")).toBe(
      "Choose an account.",
    );
    expect(reopened(spent, "bank")).toBe("Choose an account.");
    const got = move({ id: "m", kind: "income", to: "usd", amount: 5, name: "x" });
    expect(reopened(got, "usd")).toBe("Choose an account.");
  });

  it("asks for both accounts of a move, whichever side went", () => {
    const m = move({ id: "m", kind: "move", from: "bank", to: "yen", amount: 50, toAmount: 8000 });
    expect(reopened(m, "bank")).toBe("Choose both accounts.");
    expect(reopened(m, "yen")).toBe("Choose both accounts.");
    expect(reopened(m, "usd")).toBe("");
  });

  it("asks for another one for a completed split's transaction", () => {
    const m = move({ id: "split-g", from: "bank", amount: 5, name: "Trip", split: "g" });
    expect(reopened(m, "bank")).toBe("Choose an account.");
  });
});

describe("a second amount typed for another type", () => {
  it("never carries over", () => {
    const sending = pay(newMoveDraft(s, { kind: "move", to: "yen" }), "50");
    const sent = edit(sending, { arrives: "9000", arrivesSet: true });
    const spend = edit(edit(sent, { kind: "spend" }), { asset: "gold" });
    expect(spend).toMatchObject({ arrives: "", arrivesSet: false });
    const own = edit(spend, { arrives: "7000", arrivesSet: true });
    const back = edit(own, { kind: "move" });
    expect(back).toMatchObject({ arrives: "9000", arrivesSet: true });
    const again = edit(back, { kind: "spend" });
    expect(again).toMatchObject({ asset: "gold", arrives: "", arrivesSet: false });
    expect(moveDraftProblem(s, { ...again, name: "x" })).toBe("Type the amount in JPY.");
  });
});

it("takes a cost shared by a group, in the group's currency", () => {
  const cam = account({ id: "cam", type: "collection", currency: "USD" });
  const x = { ...s, accounts: [...s.accounts, cam] };
  const film = newMoveDraft(x, { kind: "spend", asset: "cam" });
  const spend = { ...typed(film, "30"), name: "Film" };
  expect(arrivingCur(x, spend)).toBe("USD");
  expect(moveDraftErrors(x, { ...spend, arrives: "" })).toEqual({
    arrives: "Type the amount in USD.",
  });
  expect(draftMove(x, { ...spend, arrives: "33" }, "m")).toMatchObject({
    asset: "cam",
    amount: 30,
    toAmount: 33,
  });
});
