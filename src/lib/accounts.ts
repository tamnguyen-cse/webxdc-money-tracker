/**
 * Accounts: balances worked out from the moves (never stored), the default account for daily
 * spending, and what may be archived or deleted. Balances are minor units of each account's own
 * currency.
 *
 * The write functions change the AppState they are given: call them on a copy.
 */

import { type Account, type AppState, type Move, today } from "@/lib/model";
import { isCode, minor, moneyMinor, unitOf } from "@/lib/money";
import { coveredSplits } from "@/lib/splits";

/* Later than any date a move can carry, to count the future ones too. */
const ALL_DATES = "9999-12-31";

export const isEveryday = (a: Account): boolean => a.type === "wallet" || a.type === "fund";

export const accountById = (s: AppState, id?: string): Account | undefined =>
  s.accounts.find((a) => a.id === id);

export const accountName = (s: AppState, id?: string): string =>
  accountById(s, id)?.name ?? "Removed account";

/** A move's amount on one side, in that account's minor units; 0 if the account is unknown. */
export function sideMinor(s: AppState, m: Move, side: "from" | "to"): number {
  const cur = accountById(s, m[side])?.currency;
  if (!isCode(cur)) return 0;
  return minor(side === "to" ? (m.toAmount ?? m.amount) : m.amount, cur);
}

/** Every wallet and fund's balance, archived ones included, from moves dated up to `asOf`. */
export function balances(s: AppState, asOf: string): Map<string, number> {
  const out = new Map(s.accounts.filter(isEveryday).map((a) => [a.id, 0]));
  const add = (id: string | undefined, c: () => number) => {
    const sum = id === undefined ? undefined : out.get(id);
    if (id !== undefined && sum !== undefined) out.set(id, sum + c());
  };
  for (const m of s.moves) {
    if (m.date > asOf) continue;
    add(m.from, () => -sideMinor(s, m, "from"));
    add(m.to, () => sideMinor(s, m, "to"));
  }
  return out;
}

export const balanceOf = (s: AppState, id: string, asOf: string): number =>
  balances(s, asOf).get(id) ?? 0;

/** The wallets and funds in use, or with `shelf` the archived ones. */
export const everydayAccounts = (s: AppState, shelf = false): Account[] =>
  s.accounts.filter((a) => isEveryday(a) && !!a.archived === shelf);

/** What a record may choose: the wallets and funds in use, plus the one it already has. */
export const selectable = (s: AppState, current?: string): Account[] =>
  s.accounts.filter((a) => isEveryday(a) && (!a.archived || a.id === current));

export function defaultAccountId(s: AppState): string {
  const a = accountById(s, s.settings.defaultAccount);
  return a && isEveryday(a) && !a.archived ? a.id : "";
}

/** The first wallet or fund becomes the default. */
export function addAccount(s: AppState, a: Account): void {
  const first = isEveryday(a) && !a.archived && !s.accounts.some(isEveryday);
  s.accounts.push(a);
  if (first) s.settings.defaultAccount = a.id;
}

/** Records the difference between the balance on `date` and `target` (whole units). */
export function setBalance(
  s: AppState,
  id: string,
  target: number,
  date: string,
  moveId: string,
): void {
  const a = accountById(s, id);
  if (!a) return;
  const diff = minor(target, a.currency) - balanceOf(s, id, date);
  if (!diff) return;
  s.moves.push({
    id: moveId,
    kind: "adjust",
    date,
    ...(diff > 0 ? { to: id } : { from: id }),
    amount: Math.abs(diff) / unitOf(a.currency),
    name: "Balance set",
    notes: "",
    updated: today(),
  });
}

/* A move or a repeating item with an amount in the account's, asset's or group's currency. */
const names = (r: Pick<Move, "from" | "to" | "asset">, id: string): boolean =>
  r.from === id || r.to === id || r.asset === id;

/**
 * True once an amount somewhere is in its currency: a move, a repeating item, a pawn debt, or an
 * asset of the group.
 */
export const currencyLocked = (s: AppState, id: string): boolean =>
  s.moves.some((m) => names(m, id)) ||
  s.repeats.some((r) => names(r, id)) ||
  s.accounts.some((a) => a.pawnOf === id || a.collection === id);

/* "" or why an account that covers a split in progress has to stay. */
function coverProblem(s: AppState, id: string): string {
  const covered = coveredSplits(s, id);
  if (!covered.length) return "";
  const what =
    covered.length === 1
      ? `the split “${covered[0]?.name}”`
      : `${covered.length} splits in progress`;
  return `It covers ${what}. Choose another account there first.`;
}

/** "" or why the account cannot be archived: money is on it today or will be, or it covers. */
export function archiveProblem(s: AppState, id: string): string {
  const a = accountById(s, id);
  const left = balanceOf(s, id, today()) || balanceOf(s, id, ALL_DATES);
  if (!a) return "";
  if (!left) return coverProblem(s, id);
  return `Its balance is ${moneyMinor(left, a.currency)}. Move it or set it to zero first.`;
}

export function deleteProblem(s: AppState, id: string): string {
  if (!currencyLocked(s, id)) return coverProblem(s, id);
  const repeatsOnly = !s.moves.some((m) => names(m, id)) && s.repeats.some((r) => names(r, id));
  const why = repeatsOnly ? "A repeating transaction uses it" : "It has transactions";
  return accountById(s, id)?.archived
    ? `${why}, so it stays in the archive.`
    : `${why}, so it can only be archived.`;
}

function dropDefault(s: AppState, id: string): void {
  if (s.settings.defaultAccount === id) delete s.settings.defaultAccount;
}

export function archiveAccount(s: AppState, id: string, on: string): void {
  const a = accountById(s, id);
  if (!a) return;
  a.archived = on;
  dropDefault(s, id);
}

export function removeAccount(s: AppState, id: string): void {
  s.accounts = s.accounts.filter((a) => a.id !== id);
  dropDefault(s, id);
}
