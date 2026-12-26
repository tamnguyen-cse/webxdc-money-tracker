/**
 * The data model, kept in localStorage under STORAGE_KEY.
 *
 * accounts: Account[], where money is: wallets and funds, the deals (loan, debt, investment)
 *   with their person and terms, the assets with their latest market price, and the groups of
 *   assets (type "collection"), which an asset names in `collection`. A debt an asset was pawned
 *   for names it in `pawnOf`. A balance, an asset's status or a group's figure is never stored.
 * moves: Move[]. A movement is stored once, with a `from` and a `to`; `amount` is positive, in
 *   the currency of `from` (of `to` when there is no `from`), and `toAmount` is what arrives when
 *   the two differ. `orig` is the amount as entered in another currency and the rate used: written
 *   only on a split's expense now, and kept on the older moves that have one; on a
 *   deal's move it describes the deal's side. A completed split's transaction carries the
 *   split's id in `split` and its breakdown by category in `parts`. Upkeep is a `spend` that
 *   names its asset in `asset`, or its group when the group shares the cost; its `toAmount` is
 *   then the amount in the asset's or group's currency. A `lose` has the amount 0, as the loss is worked out.
 * groups: Group[], shared bills the Halvsies way, amounts in the group's `currency`. Person id
 *   "me" is you, in every group. `account` is the wallet or fund that covers one, `completed`
 *   the date it became read-only.
 * repeats: Repeat[], the repeating transactions. `start` is the date the later ones are counted
 *   from, `next` the first one not yet handled. A transaction an item made names it in `repeat`.
 * settings: the main currency, the Category list, and the default account's id.
 * `expr` keeps the formula behind an amount ("12+8"); `archived` (ISO date) hides a record.
 */

import { type Cur, isCode } from "@/lib/money";
import { type Colour, colourOf } from "@/ui/colours";

export const STORAGE_KEY = "money-tracker-v2";
export const ME = "me";

export type Orig = { cur: Cur; amount: number; rate: number };
export type Expr = { amount?: string };

export type SplitMode = "even" | "shares" | "exact";
export type Person = { id: string; name: string };
export type Expense = {
  id: string;
  title: string;
  amount: number;
  date: string;
  payer: string;
  category: string;
  mode: SplitMode;
  parts: Record<string, number>;
  notes: string;
  orig?: Orig;
  expr?: Expr;
};
export type Payment = { id: string; date: string; from: string; to: string; amount: number };
export type Group = {
  id: string;
  name: string;
  notes: string;
  currency: Cur;
  people: Person[];
  expenses: Expense[];
  payments: Payment[];
  updated: string;
  /** The wallet or fund that covers it. */
  account?: string;
  /** The date it was completed; it is read-only from then on. */
  completed?: string;
};

export type LoanKind = "lent" | "borrowed" | "invested";
export type Period = "month" | "quarter" | "half" | "year";
export const PERIODS: { value: Period; label: string; perYear: number }[] = [
  { value: "month", label: "Month", perYear: 12 },
  { value: "quarter", label: "Quarter", perYear: 4 },
  { value: "half", label: "Half year", perYear: 2 },
  { value: "year", label: "Year", perYear: 1 },
];
export type Earn = "none" | "rate" | "fixed" | "total";
export type Payback = "period" | "equal" | "due" | "whenever";
export type Terms = {
  earn: Earn;
  payback: Payback;
  rate?: number;
  fixed?: number;
  total?: number;
  period?: Period;
  term?: number;
  style?: "flat" | "declining";
  due?: string;
  compound?: Period;
};
export type LoanEntryKind = "lend" | "repay" | "charge";
export type LoanEntry = {
  id: string;
  date: string;
  kind: LoanEntryKind;
  amount: number;
  notes: string;
  spread?: boolean;
  orig?: Orig;
  expr?: Expr;
};
export type Loan = {
  id: string;
  kind: LoanKind;
  person: string;
  name?: string;
  currency: Cur;
  start: string;
  notes: string;
  updated: string;
  archived?: string;
  terms: Terms;
  entries: LoanEntry[];
  /** The id of the asset a debt was pawned for. */
  pawnOf?: string;
  /** The date that asset was not redeemed: nothing more is owed. Worked out, never stored. */
  closed?: string;
};

export type EverydayType = "wallet" | "fund";
export type DealType = "loan" | "debt" | "investment";
export type AccountType = EverydayType | DealType | "asset" | "collection";
export type Account = {
  id: string;
  type: AccountType;
  name: string;
  color: Colour;
  currency: Cur;
  purpose: string;
  updated: string;
  archived?: string;
  /** A fund's. */
  target?: number;
  targetDate?: string;
  /** A deal's. */
  person?: string;
  start?: string;
  terms?: Terms;
  /** A debt's: the id of the asset it was pawned for. */
  pawnOf?: string;
  /** An asset's latest market price, in whole units. */
  market?: { price: number; date: string };
  /** An asset's: the id of its group, which may not have arrived by sync. */
  collection?: string;
};

/** One category's part of a completed split's transaction, in whole units; "" is uncategorised. */
export type SharePart = { category: string; amount: number };

export type MoveKind =
  | "spend"
  | "income"
  | "move"
  | "adjust"
  | "lend"
  | "repay"
  | "charge"
  | "buy"
  | "sell"
  | "lose";
export type Move = {
  id: string;
  kind: MoveKind;
  date: string;
  from?: string;
  to?: string;
  /** In the currency of `from`, or of `to` when there is no `from`. */
  amount: number;
  /** In the currency of `to` (of `asset` on upkeep), set only when the two differ. */
  toAmount?: number;
  category?: string;
  /** The id of the asset a `spend` was upkeep of, or of the group that shares the cost. */
  asset?: string;
  /** The id of the completed split it came from. */
  split?: string;
  /** The id of the repeating item that made it. */
  repeat?: string;
  /** Its breakdown by category, in place of `category`. */
  parts?: SharePart[];
  name: string;
  notes: string;
  updated: string;
  spread?: boolean;
  orig?: Orig;
  expr?: Expr;
};

export type Every = "week" | "month" | "quarter" | "year";
export const EVERIES: { value: Every; label: string }[] = [
  { value: "week", label: "Weekly" },
  { value: "month", label: "Monthly" },
  { value: "quarter", label: "Quarterly" },
  { value: "year", label: "Yearly" },
];

/** What a transaction holds, how often it comes, and its next date. */
export type Repeat = Pick<
  Move,
  "id" | "name" | "notes" | "from" | "to" | "amount" | "toAmount" | "category" | "asset" | "updated"
> & {
  kind: "spend" | "income" | "move";
  every: Every;
  start: string;
  next: string;
  /** The last date it may fall on. */
  end?: string;
  /** Its amount is typed each time; `amount` is the last one. */
  varies?: true;
  paused?: true;
};

export type ListValue = { name: string; color: Colour };
export type Settings = { currency: Cur; categories: ListValue[]; defaultAccount?: string };

export type AppState = {
  accounts: Account[];
  moves: Move[];
  groups: Group[];
  repeats: Repeat[];
  settings: Settings;
};

export const DEFAULT_CATEGORIES: [string, Colour][] = [
  ["Groceries", "green"],
  ["Housing", "brown"],
  ["Bills", "yellow"],
  ["Transport", "blue"],
  ["Eating out", "orange"],
  ["Party", "pink"],
  ["Shopping", "pink"],
  ["Health", "red"],
  ["Fun", "purple"],
  ["Maintenance", "brown"],
  ["Repair", "orange"],
  ["Tax", "red"],
  ["Salary", "green"],
  ["Contribution", "cyan"],
  ["Other income", "cyan"],
  ["Interest", "green"],
  ["Fees", "orange"],
  ["Asset gain", "green"],
  ["Asset loss", "red"],
];

/** The categories a repayment or an asset's end books under: they are always in the list. */
export const SYSTEM_CATEGORIES = ["Interest", "Fees", "Asset gain", "Asset loss"] as const;

/* Loose input: whatever localStorage, the seed or a backup file holds. */
type Loose = Record<string, unknown>;
const arr = (v: unknown): Loose[] => (Array.isArray(v) ? (v as Loose[]) : []);
const obj = (v: unknown): Loose => (v && typeof v === "object" ? (v as Loose) : {});
const isObject = (v: unknown): boolean => !!v && typeof v === "object" && !Array.isArray(v);
const objects = (v: unknown): Loose[] => arr(v).filter(isObject);

function cleanList(list: unknown): ListValue[] {
  return arr(list)
    .filter((t) => t && String(t.name ?? "").trim())
    .map((t) => ({ name: String(t.name).trim(), color: colourOf(t.color) }));
}

const defaultCategory = ([name, color]: [string, Colour]): ListValue => ({ name, color });

/* New data gets the defaults; after that the list stays as it is, emptied too, except for the
   ones the app writes. */
function categoriesOf(list: unknown): ListValue[] {
  if (!Array.isArray(list)) return DEFAULT_CATEGORIES.map(defaultCategory);
  const own = cleanList(list);
  const system = DEFAULT_CATEGORIES.filter(
    ([name]) =>
      (SYSTEM_CATEGORIES as readonly string[]).includes(name) && !own.some((c) => c.name === name),
  );
  return [...own, ...system.map(defaultCategory)];
}

const NO_TERMS: Terms = { earn: "none", payback: "whenever" };
const cleanTerms = (t: unknown): Terms =>
  t && typeof t === "object" ? (t as Terms) : { ...NO_TERMS };

const records = (v: unknown): Loose[] => arr(v).filter((r) => typeof r?.id === "string" && r.id);

const DEAL_TYPES = new Set<unknown>(["loan", "debt", "investment"]);
const ACCOUNT_TYPES = new Set<unknown>(["wallet", "fund", "asset", "collection", ...DEAL_TYPES]);

const isPrice = (v: unknown): boolean => {
  const { price, date } = obj(v);
  return (
    Number.isFinite(price) &&
    (price as number) > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(String(date ?? ""))
  );
};

/* A type this copy does not know is left untouched, so it never damages one added later. */
function cleanAccount(a: Loose, main: Cur): Loose {
  if (!ACCOUNT_TYPES.has(a.type)) return a;
  const name = String(a.name ?? "");
  const out: Loose = {
    ...a,
    name,
    color: colourOf(a.color),
    currency: isCode(a.currency) ? a.currency : main,
    purpose: String(a.purpose ?? ""),
  };
  if (!isPrice(a.market)) delete out.market;
  if (typeof a.pawnOf !== "string") delete out.pawnOf;
  if (typeof a.collection !== "string") delete out.collection;
  if (!DEAL_TYPES.has(a.type)) return out;
  return { ...out, person: String(a.person ?? name), terms: cleanTerms(a.terms) };
}

const isPart = (p: unknown): boolean =>
  typeof obj(p).category === "string" && Number.isFinite(obj(p).amount);

function isBreakdown(parts: unknown, amount: unknown): boolean {
  if (!Array.isArray(parts) || !parts.every(isPart)) return false;
  const sum = (parts as SharePart[]).reduce((total, p) => total + p.amount, 0);
  return Math.abs(sum - Number(amount)) < 0.005;
}

/* A breakdown is kept whole or not at all: without it the move books its full amount. */
function cleanMove(m: Loose): Loose {
  const out: Loose = {
    ...m,
    date: String(m.date ?? ""),
    name: String(m.name ?? ""),
    notes: String(m.notes ?? ""),
  };
  if (!isBreakdown(out.parts, out.amount)) delete out.parts;
  if (typeof out.asset !== "string") delete out.asset;
  if (out.kind === "lose" && !Number.isFinite(out.amount)) out.amount = 0;
  return out;
}

function cleanGroup(g: Loose, main: Cur): Loose {
  const people = objects(g.people) as unknown as Person[];
  if (!people.some((p) => p.id === ME)) people.unshift({ id: ME, name: "You" });
  return {
    ...g,
    people,
    expenses: objects(g.expenses),
    payments: objects(g.payments),
    currency: isCode(g.currency) ? g.currency : main,
  };
}

/* One whose dates or interval cannot be read stays as it is: `repeatsOf` leaves it out. */
const cleanRepeat = (r: Loose): Loose => ({
  ...r,
  name: String(r.name ?? ""),
  notes: String(r.notes ?? ""),
});

/** Outside data (stored, the seed, a backup file) made safe to read; the input is not changed. */
export function parseState(input: unknown): AppState {
  const s = structuredClone(obj(input));
  const raw = obj(s.settings);
  const currency: Cur = isCode(raw.currency) ? raw.currency : "EUR";
  const settings: Settings = {
    currency,
    categories: categoriesOf(raw.categories),
    ...(typeof raw.defaultAccount === "string" ? { defaultAccount: raw.defaultAccount } : {}),
  };
  const accounts = records(s.accounts).map((a) => cleanAccount(a, currency));
  const moves = records(s.moves).map(cleanMove);
  const groups = arr(s.groups).map((g) => cleanGroup(g, currency));
  const repeats = records(s.repeats).map(cleanRepeat);
  return { accounts, moves, groups, repeats, settings } as unknown as AppState;
}

/** True when a parsed value is this app's data (it has accounts and moves lists). */
export const looksLikeData = (v: unknown): boolean =>
  Array.isArray(obj(v).accounts) && Array.isArray(obj(v).moves);

/** True for a backup made before accounts: it has transactions and no accounts. */
export const isOldBackup = (v: unknown): boolean =>
  Array.isArray(obj(v).transactions) && !Array.isArray(obj(v).accounts);

/** A backup file's data, or the title and detail of why it can't be restored. */
export function readBackup(v: unknown): AppState | [string, string] {
  if (isOldBackup(v)) {
    return [
      "This backup is from an older version.",
      "It can't be restored here. Nothing was changed.",
    ];
  }
  const not = "The file is not a Money Tracker backup.";
  if (!looksLikeData(v)) return [not, "It has no list of accounts."];
  try {
    return parseState(v);
  } catch (error) {
    console.warn("Backup could not be read:", error);
    return [not, "Some of its records can't be read. Nothing was changed."];
  }
}

/**
 * Reads the app's data. Nothing stored: the seed (data/seed.js) on a fresh install.
 *
 * @throws Error when something is stored but it is not this app's data.
 */
export function loadState(storage: Pick<Storage, "getItem">, seed: unknown): AppState {
  const text = storage.getItem(STORAGE_KEY);
  if (text === null) return parseState(looksLikeData(seed) ? seed : { accounts: [], moves: [] });
  const value: unknown = JSON.parse(text);
  if (!looksLikeData(value)) {
    throw new Error(`Stored data under "${STORAGE_KEY}" has no accounts list and moves list`);
  }
  return parseState(value);
}

export function saveState(storage: Pick<Storage, "setItem">, state: AppState): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/** A unique enough id for one device's records. */
export const uid = (): string => "x" + Math.random().toString(36).slice(2, 9);

/** Today on this device's clock, as YYYY-MM-DD. */
export function today(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** "1 entry", "2 entries": a consonant + y takes -ies, everything else -s. */
export function plural(n: number, word: string): string {
  if (n === 1) return `${n} ${word}`;
  return `${n} ${/[^aeiou]y$/.test(word) ? word.slice(0, -1) + "ies" : word + "s"}`;
}

/** "3 accounts · 12 transactions · 2 splits", with what else there is when there is any. */
export function countsLine(s: AppState): string {
  const count = (type: AccountType) => s.accounts.filter((a) => a.type === type).length;
  const assets = count("asset");
  const collections = count("collection");
  return [
    plural(s.accounts.length - assets - collections, "account"),
    assets ? plural(assets, "asset") : "",
    collections ? plural(collections, "group") : "",
    plural(s.moves.length, "transaction"),
    s.repeats.length ? `${s.repeats.length} repeating` : "",
    plural(s.groups.length, "split"),
  ]
    .filter(Boolean)
    .join(" · ");
}

export const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
/** "2026-11" → "Nov 2026" */
export const monthName = (m: string): string => `${MONTHS[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;

export const live = <T extends { archived?: string }>(list: T[]): T[] =>
  list.filter((x) => !x.archived);

export const colourIn = (state: AppState, category: string): Colour =>
  state.settings.categories.find((c) => c.name === category)?.color ?? "gray";

/** Keep record.expr in step with a field: a formula is stored, anything else removes it. */
export function keepExpr(rec: { expr?: Expr }, expr: string): void {
  if (expr) rec.expr = { ...rec.expr, amount: expr };
  else if (rec.expr) {
    delete rec.expr.amount;
    if (!Object.keys(rec.expr).length) delete rec.expr;
  }
}

export function keepOrig(rec: { orig?: Orig }, orig: Orig | null): void {
  if (orig) rec.orig = orig;
  else delete rec.orig;
}
