import { describe, expect, it } from "vitest";

import { balanceOf, currencyLocked, deleteProblem } from "@/lib/accounts";
import { removeAsset } from "@/lib/assets";
import { removeCollection } from "@/lib/collections";
import { account, move, repeat, state } from "@/lib/fixtures";
import type { AppState, Repeat } from "@/lib/model";
import {
  addDue,
  dueNow,
  editItem,
  firstFrom,
  hasDue,
  isEnded,
  itemOf,
  occurrence,
  pauseItem,
  recordDue,
  removeItem,
  repeatsOf,
  repeatsUsing,
  resumeItem,
  saveRepeating,
  skipNext,
  waitReason,
} from "@/lib/repeats";

const books = (...items: Repeat[]): AppState =>
  state({
    accounts: [
      account({ id: "bank", name: "Bank" }),
      account({ id: "food", type: "fund", name: "Food" }),
      account({ id: "usd", currency: "USD" }),
    ],
    repeats: items,
  });
const dates = (s: AppState) => s.moves.map((m) => m.date);
const nextOf = (s: AppState, id = "r") => itemOf(s, id)?.next;

const from = (start: string, every: Repeat["every"], date: string) =>
  firstFrom({ start, every }, date);

describe("the dates of an item", () => {
  it("falls on a shorter month's last day, then on the 31st again", () => {
    expect(from("2027-01-31", "month", "2027-02-01")).toBe("2027-02-28");
    expect(from("2027-01-31", "month", "2027-03-01")).toBe("2027-03-31");
    expect(from("2027-01-31", "month", "2027-04-01")).toBe("2027-04-30");
    expect(from("2028-01-31", "month", "2028-02-01")).toBe("2028-02-29");
  });

  it("keeps a leap day for the years that have one", () => {
    expect(from("2028-02-29", "year", "2029-01-01")).toBe("2029-02-28");
    expect(from("2028-02-29", "year", "2032-01-01")).toBe("2032-02-29");
  });

  it("counts weeks over a year's end and a change of clocks", () => {
    expect(from("2026-12-28", "week", "2026-12-29")).toBe("2027-01-04");
    expect(from("2027-03-22", "week", "2027-03-23")).toBe("2027-03-29");
    expect(from("2027-03-22", "week", "2027-03-30")).toBe("2027-04-05");
  });

  it("is the date itself when it falls on it, and never before the start", () => {
    expect(from("2026-11-15", "quarter", "2027-02-15")).toBe("2027-02-15");
    expect(from("2027-05-01", "month", "2026-01-01")).toBe("2027-05-01");
  });
});

describe("adding what is due", () => {
  it("catches up on three missed months, each with its own date", () => {
    const s = books(repeat({ id: "r", category: "Housing" }));
    expect(addDue(s, "2027-03-15")).toEqual([
      "repeat-r-2027-01-01",
      "repeat-r-2027-02-01",
      "repeat-r-2027-03-01",
    ]);
    expect(dates(s)).toEqual(["2027-01-01", "2027-02-01", "2027-03-01"]);
    expect(s.moves[0]).toMatchObject({ kind: "spend", from: "bank", repeat: "r", amount: 10 });
    expect(s.moves[0]).toMatchObject({ name: "r", category: "Housing" });
    expect(nextOf(s)).toBe("2027-04-01");
    expect(balanceOf(s, "bank", "2027-03-15")).toBe(-3000);
  });

  it("adds one that is due today, and nothing before its date", () => {
    const s = books(repeat({ id: "r" }));
    expect(addDue(s, "2026-12-31")).toEqual([]);
    expect(addDue(s, "2027-01-01")).toHaveLength(1);
  });

  it("changes nothing on a second run", () => {
    const s = books(repeat({ id: "r" }), repeat({ id: "v", varies: true }));
    expect(hasDue(s, "2027-03-15")).toBe(true);
    addDue(s, "2027-03-15");
    expect(hasDue(s, "2027-03-15")).toBe(false);
    const after = structuredClone(s);
    expect(addDue(s, "2027-03-15")).toEqual([]);
    expect(s).toEqual(after);
  });

  it("does not bring back a deleted occurrence", () => {
    const s = books(repeat({ id: "r" }));
    addDue(s, "2027-01-01");
    s.moves = [];
    expect(addDue(s, "2027-01-20")).toEqual([]);
    expect(s.moves).toEqual([]);
  });

  it("keeps one another device already added, as it was edited there", () => {
    const s = books(repeat({ id: "r" }));
    s.moves.push(move({ id: "repeat-r-2027-01-01", from: "bank", amount: 12 }));
    expect(addDue(s, "2027-01-02")).toEqual([]);
    expect(s.moves).toHaveLength(1);
    expect(s.moves[0]?.amount).toBe(12);
    expect(nextOf(s)).toBe("2027-02-01");
  });

  it("stops after the end date, the end date itself included", () => {
    const s = books(repeat({ id: "r", end: "2027-02-01" }));
    expect(addDue(s, "2027-06-01")).toHaveLength(2);
    expect(isEnded(itemOf(s, "r")!)).toBe(true);
    expect(dueNow(s, "2027-06-01")).toEqual([]);
  });

  it("uses both saved amounts of a move between two currencies each time", () => {
    const s = books(repeat({ id: "r", kind: "move", to: "usd", amount: 100, toAmount: 110 }));
    addDue(s, "2027-02-01");
    expect(s.moves.map((m) => [m.amount, m.toAmount])).toEqual([
      [100, 110],
      [100, 110],
    ]);
    expect(balanceOf(s, "usd", "2027-02-01")).toBe(22000);
  });

  it("goes on when the account is short of money", () => {
    expect(addDue(books(repeat({ id: "r", amount: 9999 })), "2027-01-01")).toHaveLength(1);
  });

  it("leaves a record it cannot read alone", () => {
    const odd = [
      repeat({ id: "a", every: "day" as Repeat["every"] }),
      repeat({ id: "b", next: "soon" }),
      repeat({ id: "c", start: "2026-13-45" }),
      repeat({ id: "d", amount: Number.NaN }),
      repeat({ id: "e", end: 20271231 as unknown as string }),
      repeat({ id: "f", from: undefined }),
      repeat({ id: "g", kind: "move" }),
    ];
    const s = books(...odd);
    expect(addDue(s, "2027-03-15")).toEqual([]);
    expect(repeatsOf(s)).toEqual([]);
    expect(s.repeats).toEqual(odd);
  });
});

describe("what waits instead", () => {
  const DAY = "2027-02-10";

  it("adds nothing when the amount varies, and takes the oldest first", () => {
    const s = books(repeat({ id: "r", varies: true }));
    expect(addDue(s, DAY)).toEqual([]);
    expect(dueNow(s, DAY).map((r) => [r.id, r.next])).toEqual([["r", "2027-01-01"]]);
    const paid = move({ id: "x", from: "bank", amount: 64, date: "2027-01-03", name: "r" });
    recordDue(s, "r", "2027-01-01", paid);
    expect(s.moves).toEqual([{ ...paid, id: "repeat-r-2027-01-01", repeat: "r" }]);
    expect(itemOf(s, "r")).toMatchObject({ next: "2027-02-01", amount: 64 });
    expect(dueNow(s, DAY)).toHaveLength(1);
  });

  it("keeps the item's amount when that one time was paid from elsewhere", () => {
    const s = books(repeat({ id: "r", varies: true }));
    recordDue(s, "r", "2027-01-01", move({ id: "x", from: "usd", amount: 70 }));
    expect(itemOf(s, "r")?.amount).toBe(10);
  });

  it("moves on without adding when skipped", () => {
    const s = books(repeat({ id: "r", varies: true }));
    skipNext(s, "r", "2027-01-01");
    expect([s.moves, nextOf(s)]).toEqual([[], "2027-02-01"]);
    skipNext(s, "r", "2027-01-01");
    expect(nextOf(s)).toBe("2027-02-01");
  });

  it("waits for an archived account or one not here, and says why", () => {
    const s = books(
      repeat({ id: "old" }),
      repeat({ id: "gone", kind: "move", to: "lost" }),
      repeat({ id: "fine", from: "food" }),
    );
    s.accounts[0]!.archived = "2026-12-05";
    expect(addDue(s, DAY)).toHaveLength(2);
    expect(dueNow(s, DAY).map((r) => r.id)).toEqual(["old", "gone"]);
    expect(waitReason(s, itemOf(s, "old")!)).toBe("Bank is archived.");
    s.accounts[0]!.archived = undefined;
    expect(waitReason(s, itemOf(s, "gone")!)).toBe("Its account isn’t on this device.");
    expect(addDue(s, DAY)).toHaveLength(2);
  });

  it("waits when the group that shares the cost is archived", () => {
    const s = books(repeat({ id: "r", asset: "cam" }));
    s.accounts.push(account({ id: "cam", name: "Cameras", type: "collection", archived: DAY }));
    expect(addDue(s, DAY)).toEqual([]);
    expect(waitReason(s, itemOf(s, "r")!)).toBe("Cameras is archived.");
  });
});

describe("setting up", () => {
  const rent = move({ id: "x", from: "bank", amount: 950, name: "Rent", category: "Housing" });
  const setUp = (date: string, asOf = "2026-12-26", old?: string) => {
    const s = books();
    if (old) s.moves.push({ ...rent, id: old, date });
    saveRepeating(
      s,
      { ...rent, ...(old ? { id: old } : {}), date },
      { id: "r", every: "month" },
      asOf,
    );
    return s;
  };

  it("makes the transaction being saved the first occurrence", () => {
    const s = setUp("2026-12-26");
    expect(s.moves).toMatchObject([
      { id: "repeat-r-2026-12-26", repeat: "r", date: "2026-12-26", amount: 950 },
    ]);
    expect(itemOf(s, "r")).toMatchObject({
      kind: "spend",
      name: "Rent",
      from: "bank",
      amount: 950,
      category: "Housing",
      every: "month",
      start: "2026-12-26",
      next: "2027-01-26",
    });
    expect(itemOf(s, "r")).not.toHaveProperty("date");
  });

  it("saves no transaction when it is dated ahead", () => {
    const s = setUp("2027-01-05");
    expect(s.moves).toEqual([]);
    expect(itemOf(s, "r")).toMatchObject({ start: "2027-01-05", next: "2027-01-05" });
    expect(addDue(s, "2027-01-05")).toEqual(["repeat-r-2027-01-05"]);
  });

  it("does not fill in the dates between a past start and today", () => {
    const s = setUp("2026-08-31");
    expect(dates(s)).toEqual(["2026-08-31"]);
    expect(nextOf(s)).toBe("2026-12-31");
    expect(addDue(s, "2026-12-26")).toEqual([]);
  });

  it("is due today when a past start falls on today again", () => {
    expect(nextOf(setUp("2026-10-26"))).toBe("2026-12-26");
  });

  it("keeps a saved transaction's id, and takes one dated ahead out of the list", () => {
    expect(setUp("2026-12-01", "2026-12-26", "old").moves).toMatchObject([
      { id: "old", repeat: "r" },
    ]);
    expect(setUp("2027-01-05", "2026-12-26", "old").moves).toEqual([]);
  });
});

describe("editing an item", () => {
  const item = repeat({ id: "r", start: "2026-12-31", next: "2027-02-28" });
  const edited = (over: Partial<Repeat>, every: Repeat["every"] = "month") => {
    const s = books(structuredClone(item));
    s.moves.push(occurrence(item, "2027-01-31"));
    const { next, ...rest } = { ...item, ...over };
    editItem(s, { ...move(rest), date: next }, { id: "r", every }, "2027-02-01");
    return s;
  };

  it("changes only what comes later", () => {
    const s = edited({ amount: 12 });
    expect(s.moves[0]?.amount).toBe(10);
    addDue(s, "2027-03-31");
    expect(s.moves.map((m) => [m.date, m.amount])).toEqual([
      ["2027-01-31", 10],
      ["2027-02-28", 12],
      ["2027-03-31", 12],
    ]);
  });

  it("counts from the new next date when that is changed", () => {
    expect(itemOf(edited({ next: "2027-03-05" }), "r")).toMatchObject({
      start: "2027-03-05",
      next: "2027-03-05",
    });
    expect(itemOf(edited({}, "week"), "r")).toMatchObject({ start: "2027-02-28" });
  });

  it("keeps the 31st when only the interval changes in a shorter month", () => {
    const s = edited({}, "quarter");
    expect(nextOf(s)).toBe("2027-02-28");
    addDue(s, "2027-08-31");
    expect(dates(s).slice(1)).toEqual(["2027-02-28", "2027-05-31", "2027-08-31"]);
  });

  it("corrects one that has ended without waking it", () => {
    const over = { ...item, end: "2027-02-01" };
    const s = books(over);
    const m = { ...occurrence(over, over.next), name: "New name" };
    editItem(s, m, { id: "r", every: "month", end: "2027-02-01" }, "2027-06-10");
    expect(itemOf(s, "r")).toMatchObject({ name: "New name", next: "2027-02-28" });
    expect(isEnded(itemOf(s, "r")!)).toBe(true);
  });

  it("goes on from today once an end that has passed is taken off", () => {
    const over = { ...item, end: "2027-02-01" };
    const s = books(over);
    editItem(s, occurrence(over, over.next), { id: "r", every: "month" }, "2027-06-10");
    expect(nextOf(s)).toBe("2027-06-30");
    expect(addDue(s, "2027-06-10")).toEqual([]);
  });

  it("stays paused, and drops an end and a varying amount that were taken off", () => {
    const s = books({ ...item, paused: true, varies: true, end: "2027-05-01" });
    editItem(s, occurrence(item, item.next), { id: "r", every: "month" }, "2027-02-01");
    expect(itemOf(s, "r")?.paused).toBe(true);
    expect(itemOf(s, "r")).not.toHaveProperty("varies");
    expect(itemOf(s, "r")).not.toHaveProperty("end");
    expect(itemOf(s, "r")).not.toHaveProperty("repeat");
  });
});

describe("pausing and resuming", () => {
  it("adds nothing while paused, and does not fill in the pause", () => {
    const s = books(repeat({ id: "r" }));
    pauseItem(s, "r");
    expect(addDue(s, "2027-03-15")).toEqual([]);
    expect(dueNow(s, "2027-03-15")).toEqual([]);
    resumeItem(s, "r", "2027-03-15");
    expect(itemOf(s, "r")).not.toHaveProperty("paused");
    expect(nextOf(s)).toBe("2027-04-01");
    expect(addDue(s, "2027-03-15")).toEqual([]);
  });

  it("keeps a next date that is still ahead", () => {
    const s = books(repeat({ id: "r", paused: true }));
    resumeItem(s, "r", "2026-12-10");
    expect(nextOf(s)).toBe("2027-01-01");
  });
});

describe("what an item holds on to", () => {
  it("fixes the currency of an account, asset or group it names, and keeps the account", () => {
    const s = books(repeat({ id: "r", asset: "bike" }));
    s.accounts.push(account({ id: "bike", type: "asset" }));
    expect(["bank", "bike", "food"].map((id) => currencyLocked(s, id))).toEqual([
      true,
      true,
      false,
    ]);
    expect(deleteProblem(s, "bank")).toBe(
      "A repeating transaction uses it, so it can only be archived.",
    );
    s.accounts[0]!.archived = "2026-12-20";
    expect(deleteProblem(s, "bank")).toBe(
      "A repeating transaction uses it, so it stays in the archive.",
    );
  });

  it("goes on as ordinary spending once its asset or group is deleted", () => {
    for (const [type, remove] of [
      ["asset", removeAsset],
      ["collection", removeCollection],
    ] as const) {
      const s = books(repeat({ id: "r", asset: "x", toAmount: 12 }));
      s.accounts.push(account({ id: "x", type, currency: "USD" }));
      remove(s, "x");
      expect(s.repeats[0]).not.toHaveProperty("asset");
      expect(s.repeats[0]).not.toHaveProperty("toAmount");
      expect(waitReason(s, s.repeats[0]!)).toBe("");
    }
  });

  it("is listed for each account it uses", () => {
    const s = books(repeat({ id: "a" }), repeat({ id: "b", kind: "move", to: "food" }));
    expect(repeatsUsing(s, "bank").map((r) => r.id)).toEqual(["a", "b"]);
    expect(repeatsUsing(s, "food").map((r) => r.id)).toEqual(["b"]);
  });

  it("leaves its transactions when it is deleted", () => {
    const s = books(repeat({ id: "r" }));
    addDue(s, "2027-01-01");
    removeItem(s, "r");
    expect([s.repeats.length, s.moves.length]).toEqual([0, 1]);
  });
});
