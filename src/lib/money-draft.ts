/**
 * The amount block of an editor: the amount as typed (a formula is fine), the currency it was
 * paid in, the rate, and the result in the currency the record is kept in. When money is
 * entered in another currency it is converted on Save at a rate the editor shows and lets you
 * change, and the typed amount is kept in `orig`, so a past amount never moves when rates do.
 */

import type { Orig } from "@/lib/model";
import {
  type Cur,
  type Rates,
  calcInvalid,
  fxRate,
  money,
  niceRate,
  readCalc,
  roundCur,
} from "@/lib/money";

export type MoneyDraft = {
  /** The amount field's text, as typed. */
  text: string;
  inCur: Cur;
  /** The rate field's text; "" while there is none. */
  rate: string;
  /** Set once the user typed a rate, so it stops following the cached one. */
  rateSet: boolean;
};

type WithMoney = { amount: number; orig?: Orig; expr?: { amount?: string } };

export function moneyDraft(rec: WithMoney | null | undefined, cur: Cur, rates: Rates | null) {
  const o = rec?.orig;
  const typed = o ? o.amount : (rec?.amount ?? 0);
  const d: MoneyDraft = {
    text: rec?.expr?.amount || (typed ? String(typed) : ""),
    inCur: o ? o.cur : cur,
    rate: o ? String(o.rate) : "",
    rateSet: !!o,
  };
  return autoRate(d, cur, rates);
}

/** Follows the cached rate until the user types one. */
export function autoRate(d: MoneyDraft, cur: Cur, rates: Rates | null): MoneyDraft {
  if (d.rateSet) return d;
  return { ...d, rate: d.inCur === cur ? "" : String(niceRate(fxRate(rates, d.inCur, cur))) };
}

/**
 * `amount` of `from` in `to`, rounded to its minor unit; NaN while the rate or the amount is not
 * known, so a missing one never reads as zero.
 */
export function crossAmount(amount: number, from: Cur, to: Cur, rates: Rates | null): number {
  const value = amount * fxRate(rates, from, to);
  return Number.isNaN(value) ? NaN : roundCur(value, to);
}

export const typedAmount = (d: MoneyDraft) => Math.max(0, readCalc(d.text).n || 0);

/** The amount in `cur`, rounded to its minor unit; NaN while a needed rate is missing. */
export function draftAmount(d: MoneyDraft, cur: Cur): number {
  const typed = typedAmount(d);
  if (d.inCur === cur) return roundCur(typed, cur);
  return +d.rate > 0 ? roundCur(typed * +d.rate, cur) : NaN;
}

export function convLine(d: MoneyDraft, cur: Cur): string {
  if (d.inCur === cur) return "";
  const a = draftAmount(d, cur);
  return Number.isNaN(a) ? "Type the rate to convert." : `= ${money(a, cur)} kept in ${cur}`;
}

/** `problem` is "" when the amount can be saved; otherwise the rest is not to be used. */
export type MoneyResult = { problem: string; amount: number; orig: Orig | null; expr: string };

const failed = (problem: string): MoneyResult => ({ problem, amount: NaN, orig: null, expr: "" });

/** What Save writes in `cur`, or the problem to show. */
export function moneyResult(d: MoneyDraft, cur: Cur): MoneyResult {
  if (calcInvalid(d.text)) return failed("The amount can't be worked out — fix the formula.");
  const typed = typedAmount(d);
  if (!(typed > 0)) return failed("Enter an amount above zero.");
  const amount = draftAmount(d, cur);
  if (Number.isNaN(amount)) {
    return failed(`There is no ${d.inCur} → ${cur} rate yet — type the rate your bank used.`);
  }
  if (!amount) return failed(`The amount rounds to zero in ${cur}.`);
  const orig = d.inCur === cur ? null : { cur: d.inCur, amount: typed, rate: +d.rate };
  return { problem: "", amount, orig, expr: readCalc(d.text).expr };
}
