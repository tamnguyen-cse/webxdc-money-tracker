/**
 * The account side of a deal's entry while it is edited: what the Account row offers, what the
 * account amount is, and which balances a delete would change.
 */

import { accountById, balances, defaultAccountId, everydayAccounts } from "@/lib/accounts";
import type { EntrySide } from "@/lib/deals";
import { type AppState, today } from "@/lib/model";
import { type MoneyDraft, crossAmount, moneyResult, typedAmount } from "@/lib/money-draft";
import { type Cur, type Rates, calcInvalid, readCalc, roundCur } from "@/lib/money";

/** The account of a new entry before one is chosen, when there is no default to start on. */
export const NOT_CHOSEN = "?";

/** The default account; without one the user is asked, unless there is nothing to choose. */
export const startAccount = (s: AppState): string =>
  defaultAccountId(s) || (everydayAccounts(s).length ? NOT_CHOSEN : "");

/** The account of an entry as the pane holds it: `account` is "" for none. */
export type SideDraft = {
  account: string;
  /** The amount in the account's currency; null while it follows the entry's amount. */
  typed: string | null;
};

/** What a saved entry used: its side, and the entry's own amount. */
export type SavedSide = EntrySide & { entryAmount: number };

/** What the account amount is worked out from. */
export type SideInput = {
  /** The entry's amount fields. */
  money: MoneyDraft;
  /** The deal's currency. */
  cur: Cur;
  rates: Rates | null;
  /** Only an entry being edited has one. */
  saved?: SavedSide | undefined;
};

/** An edited entry's side: nothing typed yet, so `sideResult` works from what was saved. */
export const savedSideDraft = (saved: SavedSide): SideDraft => ({
  account: saved.account,
  typed: null,
});

/** The side after another account is chosen: a typed amount lasts while the currency does. */
export function pickAccount(
  s: AppState,
  side: SideDraft,
  account: string,
  input: SideInput,
): SideDraft {
  const { saved } = input;
  if (saved && account === saved.account) return savedSideDraft(saved);
  const cur = accountById(s, account)?.currency;
  const keep = cur !== undefined && cur === accountById(s, side.account)?.currency;
  return { account, typed: keep ? side.typed : null };
}

/** `cur` and `text` are set only when the pane shows the account amount's own field. */
export type SideResult = { side: EntrySide; problem: string; cur: Cur | null; text: string };

const hidden = (account: string, amount: number, problem = ""): SideResult => ({
  side: { account, amount },
  problem,
  cur: null,
  text: "",
});

/* Its currency is unknown, so only an unchanged amount can be written beside it. */
function unarrived(account: string, amount: number, saved: SavedSide): SideResult {
  if (amount === saved.entryAmount) return hidden(account, saved.amount);
  return hidden(
    account,
    saved.amount,
    "Its account hasn't arrived on this device yet, so the amount can't be changed here.",
  );
}

/* A saved entry keeps its own rate, so a later one never moves it. */
function followed(amount: number, cur: Cur, input: SideInput, saved?: SavedSide): number {
  if (!saved) return crossAmount(amount, input.cur, cur, input.rates);
  if (amount === saved.entryAmount) return saved.amount;
  return roundCur((amount * saved.amount) / saved.entryAmount, cur);
}

/* A saved rate holds for every account in the saved one's currency. An account that has not
   arrived has no currency to compare, so only its id can match it. */
function savedFor(s: AppState, account: string, saved?: SavedSide): SavedSide | undefined {
  if (!saved || account === saved.account) return saved;
  const cur = accountById(s, account)?.currency;
  return cur && cur === accountById(s, saved.account)?.currency ? saved : undefined;
}

const amountNeeded = (cur: Cur) => `Type the amount in ${cur}.`;

/** What the field shows and what Save writes for the account. */
export function sideResult(s: AppState, draft: SideDraft, input: SideInput): SideResult {
  const { account, typed } = draft;
  const { money, cur: dealCur } = input;
  const { amount } = moneyResult(money, dealCur);
  if (account === NOT_CHOSEN) {
    return hidden(account, 0, "Choose an account, or Not from an account.");
  }
  if (!account) return hidden(account, 0);
  const saved = savedFor(s, account, input.saved);
  const cur = accountById(s, account)?.currency;
  if (!cur) return saved ? unarrived(account, amount, saved) : hidden(account, amount);
  if (cur === dealCur) return hidden(account, amount);
  // what was typed in the account's own currency is what left or reached it
  if (money.inCur === cur) {
    const typedIn = roundCur(typedAmount(money), cur);
    return hidden(account, typedIn, typedIn > 0 ? "" : amountNeeded(cur));
  }
  const follows = followed(amount, cur, input, saved);
  const text = typed ?? (follows > 0 ? String(follows) : "");
  const value = calcInvalid(text) ? NaN : roundCur(readCalc(text).n, cur);
  const problem = value > 0 ? "" : amountNeeded(cur);
  return { side: { account, amount: value }, problem, cur, text };
}

/* Later than any date a move can carry, to count the future ones too. */
const ALL_DATES = "9999-12-31";

/* A removed move may name an account that has not arrived, which has no balance to compare. */
function namesUnarrived(s: AppState, after: AppState): boolean {
  const kept = new Set(after.moves.map((m) => m.id));
  return s.moves
    .filter((m) => !kept.has(m.id))
    .some((m) => [m.from, m.to].some((id) => id && !accountById(s, id)));
}

/**
 * "the balance of Bank changes": the currents and funds that `edit` would move, today or
 * later; "" when none would.
 */
export function balanceChange(s: AppState, edit: (draft: AppState) => void): string {
  const after = structuredClone(s);
  edit(after);
  const pairs = [today(), ALL_DATES].map((d) => [balances(s, d), balances(after, d)] as const);
  const names = s.accounts
    .filter((a) => pairs.some(([was, now]) => was.get(a.id) !== now.get(a.id)))
    .map((a) => a.name);
  if (namesUnarrived(s, after)) names.push("Removed account");
  const last = names.pop();
  if (last === undefined) return "";
  if (!names.length) return `the balance of ${last} changes`;
  return `the balances of ${names.join(", ")} and ${last} change`;
}
