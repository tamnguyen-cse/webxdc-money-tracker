/**
 * The data model, kept in localStorage under STORAGE_KEY and unchanged from the Prism build
 * (1.3.0), so data saved by it loads as it is.
 *
 * transactions: Txn[]. `amount` is always positive, in `cur` (the account's currency when
 *   saved); `kind` gives the direction. `orig` is the amount as entered in another currency
 *   and the rate used. Transfers never count as income or spending. `split` marks a
 *   transaction written by a split (your share of a bill, or a settle-up), edited only there.
 * groups: Group[], shared bills the Halvsies way, amounts in the group's `currency`. Person id
 *   "me" is you, in every group.
 * loans: Loan[], money lent, borrowed or invested outside banks, in the loan's `currency`. A
 *   loan keeps its terms and entries; balances and schedules are derived, never stored. The
 *   transactions it writes carry `loan` and are edited only there.
 * accounts: Account[] and moves: Move[], the model replacing transactions, loans and the Account
 *   list. A move is stored once, with a `from` and a `to`; balances are derived from moves.
 * settings: the main currency, the Category and Account lists, and the default account's id.
 * `expr` keeps the formula behind an amount ("12+8"); `archived` (ISO date) hides a record.
 */

import { type Cur, isCur } from "@/lib/money";

export const STORAGE_KEY = "money-tracker-v1";
export const ME = "me";

export const COLOURS = [
  "gray",
  "brown",
  "orange",
  "yellow",
  "green",
  "cyan",
  "blue",
  "purple",
  "pink",
  "red",
] as const;
export type Colour = (typeof COLOURS)[number];
export const colourOf = (c: unknown): Colour =>
  COLOURS.includes(c as Colour) ? (c as Colour) : "gray";

export type Kind = "expense" | "income" | "transfer";
export const KINDS: { value: Kind; label: string; colour: Colour }[] = [
  { value: "expense", label: "Expense", colour: "red" },
  { value: "income", label: "Income", colour: "green" },
  { value: "transfer", label: "Transfer", colour: "gray" },
];
export const kindInfo = (k: Kind) => KINDS.find((x) => x.value === k) ?? KINDS[0];

export type Orig = { cur: Cur; amount: number; rate: number };
export type Expr = { amount?: string };
export type SplitRef = { group: string; expense?: string; payment?: string };
export type LoanRef = { loan: string; entry: string; part: "base" | "interest" | "fees" };

export type Txn = {
  id: string;
  name: string;
  kind: Kind;
  amount: number;
  cur: Cur;
  date: string;
  category: string;
  account: string;
  notes: string;
  updated: string;
  orig?: Orig;
  split?: SplitRef;
  loan?: LoanRef;
  archived?: string;
  expr?: Expr;
};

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
  archived?: string;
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
  account: string;
  start: string;
  notes: string;
  updated: string;
  archived?: string;
  terms: Terms;
  entries: LoanEntry[];
};

export type EverydayType = "current" | "fund";
export type DealType = "loan" | "debt" | "investment";
export type AccountType = EverydayType | DealType;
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
};

export type MoveKind = "spend" | "income" | "move" | "adjust" | "lend" | "repay" | "charge";
export type Move = {
  id: string;
  kind: MoveKind;
  date: string;
  from?: string;
  to?: string;
  /** In the currency of `from`, or of `to` when there is no `from`. */
  amount: number;
  /** In the currency of `to`, set only when the two differ. */
  toAmount?: number;
  category?: string;
  name: string;
  notes: string;
  updated: string;
  spread?: boolean;
  orig?: Orig;
  expr?: Expr;
};

export type ListValue = { name: string; color: Colour; currency?: Cur };
export type Settings = {
  currency: Cur;
  categories: ListValue[];
  accounts: ListValue[];
  defaultAccount?: string;
};
export type ListKey = "categories" | "accounts";

export type AppState = {
  transactions: Txn[];
  groups: Group[];
  loans: Loan[];
  accounts: Account[];
  moves: Move[];
  settings: Settings;
  _settingsV?: number;
  _curV?: number;
  _loanV?: number;
};

export const DEFAULT_CATEGORIES: [string, Colour][] = [
  ["Groceries", "green"],
  ["Housing", "brown"],
  ["Bills", "yellow"],
  ["Transport", "blue"],
  ["Eating out", "orange"],
  ["Shopping", "pink"],
  ["Health", "red"],
  ["Fun", "purple"],
  ["Shared", "gray"],
  ["Salary", "green"],
  ["TNG Tech draw", "blue"],
  ["Other income", "cyan"],
];
export const DEFAULT_ACCOUNTS: [string, Colour][] = [
  ["Main account", "blue"],
  ["Savings", "green"],
  ["Cash", "yellow"],
  ["Card", "purple"],
];

/* Loose input: whatever localStorage, the seed or a backup file holds. */
type Loose = Record<string, unknown>;
const arr = (v: unknown): Loose[] => (Array.isArray(v) ? (v as Loose[]) : []);
const obj = (v: unknown): Loose => (v && typeof v === "object" ? (v as Loose) : {});

function cleanList(list: unknown): ListValue[] {
  return arr(list)
    .filter((t) => t && String(t.name ?? "").trim())
    .map((t) => ({
      name: String(t.name).trim(),
      color: colourOf(t.color),
      ...(isCur(t.currency) ? { currency: t.currency } : {}),
    }));
}

const seedList = (list: [string, Colour][]) => list.map(([name, color]) => ({ name, color }));

/* The Category and Account values live in settings. New data gets the defaults once; after
   that an emptied list stays empty. Marked by _settingsV. */
function migrateSettings(s: Loose): Loose {
  if (s._settingsV) return s;
  const settings = obj(s.settings);
  if (!Array.isArray(settings.categories)) settings.categories = seedList(DEFAULT_CATEGORIES);
  if (!Array.isArray(settings.accounts)) {
    settings.accounts = seedList(DEFAULT_ACCOUNTS).map((a) => ({ ...a, currency: "EUR" }));
  }
  return { ...s, settings, _settingsV: 1 };
}

/* 2026-11-21: amounts carry a currency. Everything entered before was in euro. Marked by _curV. */
function migrateCurrency(s: Loose): Loose {
  if (s._curV) return s;
  const settings = obj(s.settings);
  if (!isCur(settings.currency)) settings.currency = "EUR";
  for (const a of arr(settings.accounts)) if (!isCur(a.currency)) a.currency = "EUR";
  for (const t of arr(s.transactions)) if (!isCur(t.cur)) t.cur = "EUR";
  for (const g of arr(s.groups)) if (!isCur(g.currency)) g.currency = "EUR";
  return { ...s, settings, _curV: 1 };
}

const LOAN_CATEGORIES: [string, Colour][] = [
  ["Interest", "green"],
  ["Fees", "orange"],
];

/* Loans: the Interest and Fees categories their transactions use are added once, unless a
   category of that name exists. Marked by _loanV. */
function migrateLoans(s: Loose): Loose {
  if (s._loanV) return s;
  const settings = obj(s.settings);
  const categories = arr(settings.categories);
  for (const [name, color] of LOAN_CATEGORIES) {
    if (!categories.some((c) => c.name === name)) categories.push({ name, color });
  }
  settings.categories = categories;
  return { ...s, settings, _loanV: 1 };
}

const NO_TERMS: Terms = { earn: "none", payback: "whenever" };
const cleanTerms = (t: unknown): Terms =>
  t && typeof t === "object" ? (t as Terms) : { ...NO_TERMS };

const records = (v: unknown): Loose[] => arr(v).filter((r) => typeof r?.id === "string" && r.id);

const DEAL_TYPES = new Set<unknown>(["loan", "debt", "investment"]);
const ACCOUNT_TYPES = new Set<unknown>(["current", "fund", ...DEAL_TYPES]);

/* A type this copy does not know is left untouched, so it never damages one added later. */
function cleanAccount(a: Loose, main: Cur): Loose {
  if (!ACCOUNT_TYPES.has(a.type)) return a;
  const name = String(a.name ?? "");
  const out = {
    ...a,
    name,
    color: colourOf(a.color),
    currency: isCur(a.currency) ? a.currency : main,
    purpose: String(a.purpose ?? ""),
  };
  if (!DEAL_TYPES.has(a.type)) return out;
  return { ...out, person: String(a.person ?? name), terms: cleanTerms(a.terms) };
}

const cleanMove = (m: Loose): Loose => ({
  ...m,
  date: String(m.date ?? ""),
  name: String(m.name ?? ""),
  notes: String(m.notes ?? ""),
});

function normalize(s: Loose): AppState {
  const raw = obj(s.settings);
  const currency: Cur = isCur(raw.currency) ? raw.currency : "EUR";
  const settings: Settings = {
    currency,
    categories: cleanList(raw.categories),
    accounts: cleanList(raw.accounts),
    ...(typeof raw.defaultAccount === "string" ? { defaultAccount: raw.defaultAccount } : {}),
  };
  const transactions = arr(s.transactions).map((t) => ({
    ...t,
    cur: isCur(t.cur) ? t.cur : currency,
  })) as unknown as Txn[];
  const groups = arr(s.groups).map((g) => {
    const people = arr(g.people) as unknown as Person[];
    if (!people.some((p) => p.id === ME)) people.unshift({ id: ME, name: "You" });
    return {
      ...g,
      people,
      expenses: arr(g.expenses),
      payments: arr(g.payments),
      currency: isCur(g.currency) ? g.currency : currency,
    };
  }) as unknown as Group[];
  const loans = arr(s.loans).map((l) => ({
    ...l,
    currency: isCur(l.currency) ? l.currency : currency,
    terms: cleanTerms(l.terms),
    entries: arr(l.entries),
  })) as unknown as Loan[];
  const accounts = records(s.accounts).map((a) =>
    cleanAccount(a, currency),
  ) as unknown as Account[];
  const moves = records(s.moves).map(cleanMove) as unknown as Move[];
  const out: AppState = { transactions, groups, loans, accounts, moves, settings };
  if (s._settingsV) out._settingsV = Number(s._settingsV);
  if (s._curV) out._curV = Number(s._curV);
  if (s._loanV) out._loanV = Number(s._loanV);
  return out;
}

/**
 * Brings outside data (first load, the seed, Restore a backup) up to the current model. Add one
 * migration per data-model change, each guarded by its own version flag, and chain it here.
 */
export function upgrade(input: unknown): AppState {
  const s = structuredClone(obj(input));
  return normalize(migrateLoans(migrateCurrency(migrateSettings(s))));
}

/** True when a parsed value is this app's data (it has a transactions list). */
export const looksLikeData = (v: unknown): boolean =>
  !!v && typeof v === "object" && Array.isArray((v as Loose).transactions);

/**
 * Reads the app's data. Nothing stored: the seed (data/seed.js) on a fresh install.
 *
 * @throws Error when something is stored but it is not this app's data.
 */
export function loadState(storage: Pick<Storage, "getItem">, seed: unknown): AppState {
  const text = storage.getItem(STORAGE_KEY);
  if (text === null) return upgrade(looksLikeData(seed) ? seed : { transactions: [], groups: [] });
  const value: unknown = JSON.parse(text);
  if (!looksLikeData(value)) {
    throw new Error(`Stored data under "${STORAGE_KEY}" has no transactions list`);
  }
  return upgrade(value);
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

/** The currency an account keeps its money in; no account means the main currency. */
export function accountCur(state: AppState, name: string): Cur {
  return state.settings.accounts.find((a) => a.name === name)?.currency ?? state.settings.currency;
}

export const listNames = (state: AppState, key: ListKey): string[] =>
  state.settings[key].map((t) => t.name);

export const colourIn = (state: AppState, key: ListKey, name: string): Colour =>
  state.settings[key].find((t) => t.name === name)?.color ?? "gray";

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
