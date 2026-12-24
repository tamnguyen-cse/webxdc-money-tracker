/**
 * Currencies, amounts and the formula input. Every amount is stored in its own currency with
 * the code beside it. Sums are worked out in minor units (cents, or whole yen and dong) so they
 * never drift. Ten currencies: the nine most traded worldwide (BIS Triennial Survey, April
 * 2025) plus the Vietnamese dong.
 */

export const CURRENCIES = {
  EUR: "Euro",
  USD: "US dollar",
  JPY: "Japanese yen",
  GBP: "Pound sterling",
  CNY: "Chinese renminbi",
  CHF: "Swiss franc",
  AUD: "Australian dollar",
  CAD: "Canadian dollar",
  HKD: "Hong Kong dollar",
  VND: "Vietnamese dong",
} as const;

export type Cur = keyof typeof CURRENCIES;
export const CUR_CODES = Object.keys(CURRENCIES) as Cur[];

export const isCur = (c: unknown): c is Cur =>
  typeof c === "string" && Object.prototype.hasOwnProperty.call(CURRENCIES, c);

/** Three capital letters: a currency code, known here or not. An unknown one is kept as it is. */
export const isCode = (c: unknown): c is Cur => typeof c === "string" && /^[A-Z]{3}$/.test(c);

/** "EUR · Euro", or the code alone when it is unknown. */
export const curLabel = (c: Cur): string => (isCur(c) ? `${c} · ${CURRENCIES[c]}` : c);

const FORMATS = new Map<Cur, Intl.NumberFormat>();
function formatFor(cur: Cur): Intl.NumberFormat {
  let f = FORMATS.get(cur);
  if (!f) {
    f = new Intl.NumberFormat("en-US", { style: "currency", currency: cur });
    FORMATS.set(cur, f);
  }
  return f;
}

/** Minor units per whole unit: 100 for the euro, 1 for the yen and the dong. */
export const unitOf = (cur: Cur): number =>
  10 ** (formatFor(cur).resolvedOptions().maximumFractionDigits ?? 2);
export const minor = (n: number, cur: Cur): number => Math.round((+n || 0) * unitOf(cur));
export const roundCur = (n: number, cur: Cur): number => minor(n, cur) / unitOf(cur);

/** €12.50, −$3.00, ₫250,000 (a real minus sign). */
export function money(n: number, cur: Cur): string {
  const c = minor(n, cur);
  return (c < 0 ? "−" : "") + formatFor(cur).format(Math.abs(c) / unitOf(cur));
}
export const moneyMinor = (c: number, cur: Cur): string => money(c / unitOf(cur), cur);

/** A rate shown to six significant digits, or "" when there is none. */
export const niceRate = (r: number): number | "" => (r > 0 ? Number(r.toPrecision(6)) : "");

/** Exchange rates per 1 EUR, as fetched; see fx.ts. */
export type Rates = Partial<Record<Cur, number>>;

/** How many `to` one `from` buys, from EUR rates; NaN when either is missing. */
export function fxRate(rates: Rates | null, from: Cur, to: Cur): number {
  if (from === to) return 1;
  const per = (c: Cur) => (c === "EUR" ? 1 : (rates?.[c] ?? NaN));
  const a = per(from);
  const b = per(to);
  return a > 0 && b > 0 ? b / a : NaN;
}

/** Minor units of `cur` into minor units of `to`; NaN without a rate. */
export function convertMinor(rates: Rates | null, c: number, cur: Cur, to: Cur): number {
  const r = fxRate(rates, cur, to);
  return Number.isNaN(r) ? NaN : minor((c / unitOf(cur)) * r, to);
}

/* ---- the formula input: a number field that also takes 8+2, 7*3, 2*(3+4) ---- */

const CALC_BAD = /[^0-9+\-*/().,\s]/g;

/** Keeps only what a formula may hold; x, X and × become *, ÷ becomes /. */
export const calcClean = (text: string): string =>
  text.replace(/[xX×]/g, "*").replace(/÷/g, "/").replace(CALC_BAD, "");

/**
 * Evaluates + - * / with unary minus and parentheses; "," is a decimal point. Returns NaN for
 * anything malformed or non-finite (8+, (), 1/0). Never uses eval.
 */
export function calc(text: string): number {
  const src = text.replace(/\s+/g, "").replace(/,/g, ".");
  let i = 0;
  const peek = () => src[i];
  function atom(): number {
    if (peek() === "-") {
      i++;
      return -atom();
    }
    if (peek() === "+") {
      i++;
      return atom();
    }
    if (peek() === "(") {
      i++;
      const v = sum();
      if (peek() !== ")") return NaN;
      i++;
      return v;
    }
    const m = /^\d+\.?\d*|^\.\d+/.exec(src.slice(i));
    if (!m) return NaN;
    i += m[0].length;
    return Number(m[0]);
  }
  function product(): number {
    let v = atom();
    while (peek() === "*" || peek() === "/") {
      const op = src[i++];
      if (peek() === "*" || peek() === "/") return NaN;
      const r = atom();
      v = op === "*" ? v * r : v / r;
    }
    return v;
  }
  function sum(): number {
    let v = product();
    while (peek() === "+" || peek() === "-") {
      const op = src[i++];
      const r = product();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }
  if (!src) return NaN;
  const v = sum();
  if (i !== src.length || !Number.isFinite(v)) return NaN;
  return Math.round(v * 1e6) / 1e6;
}

export const hasOp = (text: string): boolean => /[+\-*/]/.test(text.trim().replace(/^-/, ""));

/** { n, expr }: n is the result (NaN when empty or malformed), expr the formula or "". */
export function readCalc(text: string): { n: number; expr: string } {
  const t = text.trim();
  const n = calc(t);
  return { n, expr: t && hasOp(t) && !Number.isNaN(n) ? t : "" };
}

/** "= €1.00": the text as `calc` reads it, where "1,000" is one; "" until it can be read. */
export function readAs(text: string, cur: Cur): string {
  const { n } = readCalc(text);
  return Number.isNaN(n) ? "" : `= ${money(n, cur)}`;
}

/** A comma reads as a decimal point, so a text holding one says what it was read as. */
export const commaRead = (text: string, cur: Cur): string =>
  text.includes(",") ? readAs(text, cur) : "";

/** True when the field holds text that cannot be worked out. */
export const calcInvalid = (text: string): boolean =>
  text.trim() !== "" && Number.isNaN(calc(text));
