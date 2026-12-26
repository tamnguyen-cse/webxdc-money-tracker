/**
 * Repeating transactions. An item holds what a transaction holds and its next date; when that comes,
 * it adds an ordinary transaction, or waits for an amount that varies.
 *
 * Adding or skipping an occurrence moves `next` on in the same change: that is why a deleted one
 * does not come back. The write functions change the AppState they are given: call them on a copy.
 */

import { accountById } from "@/lib/accounts";
import { costTarget } from "@/lib/collections";
import { addPeriods } from "@/lib/loans";
import { type AppState, EVERIES, type Every, type Move, type Repeat, today } from "@/lib/model";

const MONTHS_APART: Record<Exclude<Every, "week">, number> = { month: 1, quarter: 3, year: 12 };
const DAY_MS = 86_400_000;

const dayNumber = (date: string): number => Date.parse(`${date}T00:00:00Z`) / DAY_MS;
const dayOf = (n: number): string => new Date(n * DAY_MS).toISOString().slice(0, 10);
const dayAfter = (date: string): string => dayOf(dayNumber(date) + 1);
const monthNumber = (date: string): number => +date.slice(0, 4) * 12 + +date.slice(5, 7);

type Dates = Pick<Repeat, "start" | "every">;

/* Counted from the start itself, never from the date before: from there, the 31st would stay the
   28th for good once it had been through February. */
const dateAt = ({ start, every }: Dates, k: number): string =>
  every === "week" ? dayOf(dayNumber(start) + 7 * k) : addPeriods(start, every, k);

/** The item's first date from `date` on. */
export function firstFrom(r: Dates, date: string): string {
  const guess =
    r.every === "week"
      ? (dayNumber(date) - dayNumber(r.start)) / 7
      : (monthNumber(date) - monthNumber(r.start)) / MONTHS_APART[r.every];
  let k = Math.max(0, Math.floor(guess) - 1);
  while (dateAt(r, k) < date) k++;
  return dateAt(r, k);
}

const isDate = (v: unknown): boolean =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(dayNumber(v));

const KINDS = new Set<string>(["spend", "income", "move"]);

/* The accounts its kind takes from and adds to: without one, money would come from nowhere. */
const hasSides = (r: Repeat): boolean =>
  (r.kind === "income" || typeof r.from === "string") &&
  (r.kind === "spend" || typeof r.to === "string");

/* An item from a hand-edited file or a later version may hold what this copy cannot count with. */
const isReadable = (r: Repeat): boolean =>
  KINDS.has(r.kind) &&
  EVERIES.some((e) => e.value === r.every) &&
  isDate(r.start) &&
  isDate(r.next) &&
  (r.end === undefined || isDate(r.end)) &&
  hasSides(r) &&
  Number.isFinite(r.amount);

export const repeatsOf = (s: AppState): Repeat[] => s.repeats.filter(isReadable);

export const itemOf = (s: AppState, id: string | undefined): Repeat | undefined =>
  repeatsOf(s).find((r) => r.id === id);

/** The items that take from or add to an account. */
export const repeatsUsing = (s: AppState, account: string): Repeat[] =>
  repeatsOf(s).filter((r) => r.from === account || r.to === account);

/** The items still to come that are a cost of an asset or a group. */
export const costsOf = (s: AppState, id: string): Repeat[] =>
  repeatsOf(s).filter((r) => r.asset === id && !isEnded(r));

/** The transactions an item made. */
export const madeBy = (s: AppState, id: string): Move[] => s.moves.filter((m) => m.repeat === id);

export const isEnded = (r: Repeat): boolean => !!r.end && r.next > r.end;

export const isDue = (r: Repeat, asOf: string): boolean =>
  !r.paused && !isEnded(r) && r.next <= asOf;

/** "" or why it adds nothing for now: an account, asset or group it names is archived or not here. */
export function waitReason(s: AppState, r: Repeat): string {
  for (const id of [r.from, r.to]) {
    if (id === undefined) continue;
    const a = accountById(s, id);
    if (!a) return "Its account isn’t on this device.";
    if (a.archived) return `${a.name} is archived.`;
  }
  const target = costTarget(s, r.asset);
  if (r.asset && !target) return "Its asset isn’t on this device.";
  return target?.archived ? `${target.name} is archived.` : "";
}

/** The items that are due and wait for the user, the oldest date first. */
export const dueNow = (s: AppState, asOf: string): Repeat[] =>
  repeatsOf(s)
    .filter((r) => isDue(r, asOf) && !addsItself(s, r))
    .sort((a, b) => a.next.localeCompare(b.next));

type Content<K> = { kind: K } & Pick<
  Move,
  "name" | "notes" | "from" | "to" | "amount" | "toAmount" | "category" | "asset"
>;

/* What a transaction and an item both hold; a field that is not set stays out. */
const contentOf = <K extends Move["kind"]>(m: Content<K>): Content<K> => ({
  kind: m.kind,
  name: m.name,
  notes: m.notes,
  amount: m.amount,
  ...(m.from ? { from: m.from } : {}),
  ...(m.to ? { to: m.to } : {}),
  ...(m.toAmount === undefined ? {} : { toAmount: m.toAmount }),
  ...(m.category ? { category: m.category } : {}),
  ...(m.asset ? { asset: m.asset } : {}),
});

/** The transaction an item makes on `date`. Its id is the same on every device. */
export const occurrence = (r: Repeat, date: string): Move => ({
  ...contentOf(r),
  id: `repeat-${r.id}-${date}`,
  date,
  repeat: r.id,
  updated: today(),
});

function putMove(s: AppState, m: Move): void {
  const at = s.moves.findIndex((x) => x.id === m.id);
  if (at < 0) s.moves.push(m);
  else s.moves[at] = m;
}

function moveOn(r: Repeat): void {
  r.next = firstFrom(r, dayAfter(r.next));
  r.updated = today();
}

/* Items that need nothing from the user. */
const addsItself = (s: AppState, r: Repeat): boolean => !r.varies && !waitReason(s, r);

/** True while `addDue` has something to do. */
export const hasDue = (s: AppState, asOf: string): boolean =>
  repeatsOf(s).some((r) => isDue(r, asOf) && addsItself(s, r));

/**
 * Adds every occurrence due up to `asOf` of the items that need nothing from the user, and gives
 * the ids added. One already here, from another device, stays as it is.
 */
export function addDue(s: AppState, asOf: string): string[] {
  const added: string[] = [];
  const have = new Set(s.moves.map((m) => m.id));
  for (const r of repeatsOf(s)) {
    if (!addsItself(s, r)) continue;
    while (isDue(r, asOf)) {
      const m = occurrence(r, r.next);
      if (!have.has(m.id)) {
        s.moves.push(m);
        added.push(m.id);
      }
      moveOn(r);
    }
  }
  return added;
}

const sameSides = (r: Repeat, m: Move): boolean =>
  r.kind === m.kind && r.from === m.from && r.to === m.to && r.asset === m.asset;

/** Adds the occurrence of `date` as the user entered it, which gives the item its last amount. */
export function recordDue(s: AppState, id: string, date: string, m: Move): void {
  putMove(s, { ...m, id: `repeat-${id}-${date}`, repeat: id });
  const r = itemOf(s, id);
  if (!r) return;
  if (sameSides(r, m)) {
    r.amount = m.amount;
    if (m.toAmount === undefined) delete r.toAmount;
    else r.toAmount = m.toAmount;
  }
  if (r.next === date) moveOn(r);
}

/** Moves on from `date` without adding; a second press for the same date does nothing. */
export function skipNext(s: AppState, id: string, date: string): void {
  const r = itemOf(s, id);
  if (r?.next === date && !isEnded(r)) moveOn(r);
}

export function pauseItem(s: AppState, id: string): void {
  const r = itemOf(s, id);
  if (!r) return;
  r.paused = true;
  r.updated = today();
}

/** Goes on from the first date from `asOf` on: the pause is not filled in. */
export function resumeItem(s: AppState, id: string, asOf: string): void {
  const r = itemOf(s, id);
  if (!r) return;
  delete r.paused;
  if (r.next < asOf) r.next = firstFrom(r, asOf);
  r.updated = today();
}

/** Its transactions stay. */
export function removeItem(s: AppState, id: string): void {
  s.repeats = s.repeats.filter((r) => r.id !== id);
}

/** How an item repeats, as its editor gives it. */
export type Plan = { id: string; every: Every; end?: string; varies?: boolean };

const planFields = (plan: Plan) => ({
  every: plan.every,
  ...(plan.end ? { end: plan.end } : {}),
  ...(plan.varies ? { varies: true as const } : {}),
});

/** The next date of an item whose first occurrence is dated `start`. */
export function nextOnSaving(start: string, every: Every, asOf: string): string {
  if (start > asOf) return start;
  return firstFrom({ start, every }, start < asOf ? asOf : dayAfter(start));
}

/**
 * Saves a transaction as the first occurrence of a new item. Dated ahead, only the item is saved:
 * it starts on that date.
 */
export function saveRepeating(s: AppState, m: Move, plan: Plan, asOf: string): void {
  const old = s.moves.some((x) => x.id === m.id);
  if (m.date > asOf) s.moves = s.moves.filter((x) => x.id !== m.id);
  else putMove(s, { ...m, id: old ? m.id : `repeat-${plan.id}-${m.date}`, repeat: plan.id });
  s.repeats.push({
    ...contentOf({ ...m, kind: m.kind as Repeat["kind"] }),
    ...planFields(plan),
    id: plan.id,
    start: m.date,
    next: nextOnSaving(m.date, plan.every, asOf),
    updated: today(),
  });
}

const PERIODS_TRIED = 12;

/* The start for the same next date at another interval. Where that date is a short month's last
   day, an earlier month with the item's own day is looked for, so the 31st is kept. */
function startFor(old: Repeat, every: Every): string {
  if (every === "week" || old.every === "week") return old.next;
  const wanted = `${old.next.slice(0, 7)}-${old.start.slice(8)}`;
  for (let k = 1; k <= PERIODS_TRIED; k++) {
    const start = addPeriods(wanted, every, -k);
    if (start.slice(8) === wanted.slice(8) && addPeriods(start, every, k) === old.next)
      return start;
  }
  return old.next;
}

/**
 * Writes an edited item: `m` holds its content, dated on its next date. The dates go on being
 * counted from the old start while the next date still fits it. One that had ended and goes on
 * again does so from `asOf`: what it missed since is not filled in.
 */
export function editItem(s: AppState, m: Move, plan: Plan, asOf: string): void {
  const at = s.repeats.findIndex((r) => r.id === plan.id);
  const old = s.repeats[at];
  if (!old) return;
  const { every } = plan;
  const fits = firstFrom({ start: old.start, every }, m.date) === m.date;
  const moved = m.date === old.next ? startFor(old, every) : m.date;
  const start = fits ? old.start : moved;
  const wakes = isEnded(old) && m.date < asOf && !(plan.end && m.date > plan.end);
  s.repeats[at] = {
    ...contentOf({ ...m, kind: m.kind as Repeat["kind"] }),
    ...planFields(plan),
    id: plan.id,
    start,
    next: wakes ? firstFrom({ start, every }, asOf) : m.date,
    ...(old.paused ? { paused: true as const } : {}),
    updated: today(),
  };
}
