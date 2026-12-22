/**
 * Transactions written by another record (a split's expense or payment, a loan's entry). The
 * owner finds its transaction with `find`, stamps new ones with `stamp`, and passes null fields
 * to remove it. The write functions change the AppState they are given: call them on a copy.
 */

import { type AppState, type Orig, type Txn, accountCur, keepOrig, today, uid } from "@/lib/model";
import { type Cur, type Rates, fxRate, niceRate, roundCur, unitOf } from "@/lib/money";

export type LinkedFields = Pick<
  Txn,
  "name" | "kind" | "date" | "category" | "account" | "notes"
> & {
  amount: number;
  cur: Cur;
  orig: Orig | null;
};

/** fields = null removes the linked transaction; otherwise it is created or updated. */
export function writeLinkedTxn(
  state: AppState,
  find: (t: Txn) => boolean,
  stamp: Partial<Txn>,
  fields: LinkedFields | null,
): void {
  const t = state.transactions.find(find);
  if (!fields) {
    if (t) state.transactions = state.transactions.filter((x) => x !== t);
    return;
  }
  const { orig, ...rest } = fields;
  const rec: Txn = t ?? ({ id: uid(), ...stamp } as Txn);
  Object.assign(rec, rest, { updated: today() });
  keepOrig(rec, orig);
  if (!t) state.transactions.push(rec);
}

/** The rate `old` was converted at from `from` to `to`, or 0 when it carries none. */
function keptRate(old: Txn | undefined, from: Cur, to: Cur): number {
  if (!old?.orig || old.orig.cur !== from || old.cur !== to) return 0;
  return old.orig.rate;
}

/**
 * Money fields for a linked transaction worth `c` minor units of `from`, kept in the account's
 * currency: at the rate `old` already carries (a rename never re-prices it), else the latest;
 * with no rate on record it stays in `from`.
 */
export function linkedMoney(
  state: AppState,
  rates: Rates | null,
  from: Cur,
  old: Txn | undefined,
  c: number,
  account: string,
): Pick<LinkedFields, "amount" | "cur" | "orig"> {
  const amount = c / unitOf(from);
  const to = accountCur(state, account);
  if (to === from) return { amount, cur: from, orig: null };
  const rate = keptRate(old, from, to) || niceRate(fxRate(rates, from, to));
  if (!(typeof rate === "number" && rate > 0)) return { amount, cur: from, orig: null };
  return { amount: roundCur(amount * rate, to), cur: to, orig: { cur: from, amount, rate } };
}
