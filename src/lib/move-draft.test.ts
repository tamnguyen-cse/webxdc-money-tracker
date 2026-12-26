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

const typed = (d: MoveDraft, text: string): MoveDraft => ({ ...d, money: { ...d.money, text } });
const RATES = { USD: 1.25 };
/* The amount as the editor's field would set it. */
const pay = (d: MoveDraft, text: string, rates: Rates | null = null) =>
  patchDraft(s, d, { money: { ...d.money, text } }, rates);

describe("move draft", () => {
  it("starts spending from, and income into, the default account", () => {
    expect(newMoveDraft(s, undefined, null)).toMatchObject({ kind: "spend", from: "bank" });
    expect(newMoveDraft(s, { kind: "income" }, null)).toMatchObject({ to: "bank" });
    expect(newMoveDraft(s, { kind: "move", to: "cash" }, null)).toMatchObject({
      from: "bank",
      to: "cash",
    });
    expect(newMoveDraft(s, { kind: "move", to: "bank" }, null)).toMatchObject({
      from: "",
      to: "bank",
    });
  });

  it("says what is missing", () => {
    const d = { ...newMoveDraft(s, undefined, null), name: "Market" };
    expect(moveDraftProblem(s, { ...typed(d, "5"), from: "" })).toBe("Choose an account.");
    expect(moveDraftProblem(s, { ...typed(d, "5"), name: "" })).toBe(
      "Say what it was first (the title).",
    );
    const m = typed(newMoveDraft(s, { kind: "move" }, null), "5");
    expect(moveDraftProblem(s, { ...m, to: "" })).toBe("Choose both accounts.");
    expect(moveDraftProblem(s, { ...m, to: "bank" })).toBe("Choose two different accounts.");
  });

  it("needs the arriving amount when there is no rate", () => {
    const m = typed(newMoveDraft(s, { kind: "move", to: "usd" }, null), "80");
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
    const m = typed(newMoveDraft(s, { kind: "move", to: "usd" }, null), "80");
    for (const arrives of ["", "0", "5+", "-3", "0.001"]) {
      expect(moveDraftProblem(s, { ...m, arrives, arrivesSet: true })).toBe(
        "Type how much arrives in USD.",
      );
    }
  });

  it("never stores a category on a move, or an account on the wrong side", () => {
    const m = {
      ...typed(newMoveDraft(s, { kind: "move", to: "cash" }, null), "5"),
      category: "Fun",
    };
    expect(draftMove(s, m, "m")).not.toHaveProperty("category");
    const spend = { ...typed(newMoveDraft(s, undefined, null), "5"), name: "x", to: "cash" };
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
    const d = newMoveDraft(s, { kind: "move", to: "usd" }, RATES);
    const m = patchDraft(s, d, { money: { ...d.money, text: "80" } }, RATES);
    expect(m.arrives).toBe("100");
    const own = patchDraft(s, m, { arrives: "99", arrivesSet: true }, RATES);
    expect(patchDraft(s, own, { money: { ...own.money, text: "8" } }, RATES).arrives).toBe("99");
  });

  it("drops the typed arriving amount when the receiving currency changes", () => {
    const d = typed(newMoveDraft(s, { kind: "move", to: "usd" }, null), "80");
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
    const spend = newMoveDraft(s, undefined, null);
    const income = patchDraft(s, spend, { kind: "income" }, null);
    expect(income).toMatchObject({ from: "", to: "bank" });
    expect(patchDraft(s, income, { kind: "spend" }, null)).toMatchObject({ from: "bank", to: "" });
    expect(patchDraft(s, income, { kind: "move" }, null)).toMatchObject({ from: "", to: "bank" });
    expect(patchDraft(s, spend, { kind: "move" }, null)).toMatchObject({ from: "bank", to: "" });
  });

  it("converts an amount paid in another currency and keeps what was typed", () => {
    const d = newMoveDraft(s, undefined, RATES);
    const usd = patchDraft(s, { ...typed(d, "4+1"), name: "x" }, { from: "usd" }, RATES);
    expect(draftMove(s, usd, "m")).toMatchObject({
      amount: 6.25,
      orig: { cur: "EUR", amount: 5, rate: 1.25 },
      expr: { amount: "4+1" },
    });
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

  it("takes an amount typed in the arriving currency as what arrives", () => {
    const d = typed(newMoveDraft(s, { kind: "move", to: "usd" }, null), "100");
    const usd = { ...d, money: { ...d.money, inCur: "USD" as const, rate: "0.8" } };
    expect(moveDraftProblem(s, usd)).toBe("");
    expect(draftMove(s, usd, "m")).toMatchObject({ amount: 80, toAmount: 100 });
    const own = { ...usd, arrives: "7", arrivesSet: true };
    expect(draftMove(s, own, "m")).toMatchObject({ amount: 80, toAmount: 100 });
  });

  it("restores the saved amount when its currency comes back unedited", () => {
    const paid = move({
      id: "p",
      from: "bank",
      amount: 90,
      name: "x",
      orig: { cur: "USD", amount: 100, rate: 0.9 },
    });
    const away = patchDraft(s, moveDraftOf(s, paid, RATES), { from: "usd" }, RATES);
    const back = patchDraft(s, away, { from: "cash" }, RATES);
    expect(draftMove(s, back, "p")).toMatchObject({ amount: 90, orig: { rate: 0.9 } });
    const edited = patchDraft(s, pay(away, "50", RATES), { from: "cash" }, RATES);
    expect(draftMove(s, edited, "p")).toMatchObject({ amount: 40, orig: { rate: 0.8 } });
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

  it("turns a typed move into income from the typed arriving amount", () => {
    const d = typed(newMoveDraft(s, { kind: "move", to: "usd" }, RATES), "80");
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

describe("an empty amount", () => {
  it("takes the currency of the account chosen", () => {
    const d = newMoveDraft(s, undefined, null);
    const next = patchDraft(s, d, { from: "yen" }, null);
    expect(next.money).toMatchObject({ text: "", inCur: "JPY", rate: "" });
    const saved = { ...typed(next, "1000"), name: "x" };
    expect(draftMove(s, saved, "m")).toMatchObject({ from: "yen", amount: 1000 });
  });

  it("follows the From account of a move", () => {
    const d = newMoveDraft(s, { kind: "move", to: "cash" }, null);
    expect(patchDraft(s, d, { from: "yen" }, null).money.inCur).toBe("JPY");
    expect(patchDraft(s, d, { to: "yen" }, null).money.inCur).toBe("EUR");
  });

  it("keeps the currency of text already typed", () => {
    const d = typed(newMoveDraft(s, undefined, RATES), "5");
    expect(patchDraft(s, d, { from: "usd" }, RATES).money).toMatchObject({
      inCur: "EUR",
      rate: "1.25",
    });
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
      newMoveDraft(s, { kind: "move", to: "usd" }, null),
      { money: { text: "80", inCur: "EUR", rate: "", rateSet: false } },
      null,
    );
    const d = patchDraft(s, start, { arrives: "100", arrivesSet: true }, null);
    const income = patchDraft(s, d, { kind: "income" }, null);
    expect(income.money).toMatchObject({ text: "100", inCur: "USD" });
    expect(patchDraft(s, income, { kind: "move" }, null)).toEqual(d);
    const typedIn = patchDraft(s, income, { money: { ...income.money, text: "120" } }, null);
    expect(patchDraft(s, typedIn, { kind: "move" }, null).money.text).toBe("120");
  });

  it("leaves a side that was not chosen yet empty", () => {
    const d = newMoveDraft(s, { kind: "move" }, null);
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
    const d = newMoveDraft(s, undefined, null);
    expect(contentOf(through(d, "move", "income", "spend"))).toBe(contentOf(d));
  });
});

const edit = (d: MoveDraft, patch: Partial<MoveDraft>, rates: Rates | null = null) =>
  patchDraft(s, d, patch, rates);

const upkeep = (asset: string, from = "bank") => ({
  ...edit(newMoveDraft(s, { kind: "spend", from, asset }, null), {
    money: { text: "50", inCur: "EUR", rate: "", rateSet: false },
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
    const money = { text: "8000", inCur: "JPY" as const, rate: "", rateSet: false };
    const yen = patchDraft(x, patchDraft(x, d, { from: "yen" }, null), { money }, null);
    expect(moveDraftProblem(x, yen)).toBe("");
    expect(draftMove(x, yen, "m")).toMatchObject({ from: "yen", amount: 8000, asset: "gold" });
    expect(draftMove(x, yen, "m")).not.toHaveProperty("toAmount");
    const income = patchDraft(x, d, { kind: "income" }, null);
    expect(income.money.text).toBe("50");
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
    const more = edit(d, { money: { ...d.money, text: "60" } }, rates);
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
    expect(edit(own, { money: { ...own.money, text: "51" } }, rates).arrives).toBe("7900");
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

  it("takes an amount typed in the asset's currency as it is", () => {
    const d = edit(upkeep("gold"), {
      money: { text: "8000", inCur: "JPY", rate: "0.00625", rateSet: true },
    });
    expect(moveDraftProblem(s, d)).toBe("");
    expect(draftMove(s, d, "m")).toMatchObject({ amount: 50, toAmount: 8000 });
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
    const d = pay(newMoveDraft(s, { kind: "move", to: "cash" }, null), "80");
    const spend = patchDraft(s, d, { kind: "spend" }, null);
    expect(patchDraft(s, spend, { kind: "move" }, null)).toEqual(d);
  });

  it("keeps what was edited there instead", () => {
    const d = pay(newMoveDraft(s, { kind: "move", to: "cash" }, null), "80");
    const spend = pay(patchDraft(s, d, { kind: "spend" }, null), "90");
    expect(patchDraft(s, spend, { kind: "move" }, null)).toMatchObject({
      from: "bank",
      to: "",
      money: { text: "90" },
    });
  });

  it("turns a move into spending from what left, also after a look at Income", () => {
    const d = moveDraftOf(
      s,
      move({ id: "m", kind: "move", from: "bank", to: "usd", amount: 80, toAmount: 97 }),
      null,
    );
    const spend = through(d, "income", "spend", "move", "spend");
    expect(spend).toMatchObject({ from: "bank", money: { text: "80", inCur: "EUR" } });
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
    const sending = pay(newMoveDraft(s, { kind: "move", to: "yen" }, null), "50");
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
  const film = newMoveDraft(x, { kind: "spend", asset: "cam" }, null);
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
