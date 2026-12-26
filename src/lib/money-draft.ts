/**
 * An amount as an editor holds it. Every record's amount is typed in the record's own currency, as
 * text that may be a formula (`amountText`, `amountResult`). Only a split's expense can be paid in
 * another one (`MoneyDraft`): it is converted on Save at a rate the editor shows and lets you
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

/** What a saved record says of its amount. */
export type Kept = { amount: number; orig?: Orig; expr?: { amount?: string } };

/**
 * A saved amount as its field opens. One entered in another currency, before every record kept to
 * one, shows as it was kept: its formula described the other amount.
 */
export function amountText(rec: Kept | null | undefined): string {
  if (!rec) return "";
  const formula = rec.orig ? "" : rec.expr?.amount;
  return formula || (rec.amount ? String(rec.amount) : "");
}

export type MoneyDraft = {
  /** The amount field's text, as typed. */
  text: string;
  inCur: Cur;
  /** The rate field's text; "" while there is none. */
  rate: string;
  /** Set once the user typed a rate, so it stops following the cached one. */
  rateSet: boolean;
};

export function moneyDraft(rec: Kept | null | undefined, cur: Cur, rates: Rates | null) {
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

/* The amount a field holds, before it is anything's; `problem` when it is not one. */
function typedResult(text: string): MoneyResult {
  if (calcInvalid(text)) return failed("The amount can't be worked out — fix the formula.");
  const { n, expr } = readCalc(text);
  return n > 0
    ? { problem: "", amount: n, orig: null, expr }
    : failed("Enter an amount above zero.");
}

/**
 * What Save writes for an amount typed in `cur`, or the problem to show. `was` is the saved record,
 * in the same currency: what it was entered as stays true only while its amount does.
 */
export function amountResult(text: string, cur: Cur, was?: Kept): MoneyResult {
  const typed = typedResult(text);
  if (typed.problem) return typed;
  const amount = roundCur(typed.amount, cur);
  if (!amount) return failed(`The amount rounds to zero in ${cur}.`);
  if (was?.orig && was.amount === amount) {
    return { problem: "", amount, orig: was.orig, expr: was.expr?.amount ?? "" };
  }
  return { ...typed, amount };
}

/** What Save writes in `cur` for an amount that may be paid in another, or the problem to show. */
export function moneyResult(d: MoneyDraft, cur: Cur): MoneyResult {
  if (d.inCur === cur) return amountResult(d.text, cur);
  const typed = typedResult(d.text);
  if (typed.problem) return typed;
  const amount = draftAmount(d, cur);
  if (Number.isNaN(amount)) {
    return failed(`There is no ${d.inCur} → ${cur} rate yet — type the rate your bank used.`);
  }
  if (!amount) return failed(`The amount rounds to zero in ${cur}.`);
  return { ...typed, amount, orig: { cur: d.inCur, amount: typed.amount, rate: +d.rate } };
}
