/* ============ CURRENCY ============
   Ten currencies: the nine most traded worldwide (BIS Triennial Survey, April 2025) plus the
   Vietnamese dong. Every amount is stored in its own currency with the code beside it:
   a transaction in its account's currency (`cur`), a split's expenses and payments in the
   split's currency. When money is entered in another currency it is converted on Save at a
   rate the editor shows and lets you change (your bank's rate is the true one), and the
   typed amount is kept in `orig: { cur, amount, rate }`, so a past amount never moves when
   rates do. Totals across currencies (Summary, list totals) convert at the latest rate on
   record; anything with no rate yet is left out and the screen says so, rather than show a
   made-up number. */
const CURRENCIES = {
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
};
const CUR_CODES = Object.keys(CURRENCIES);
const isCur = (c) => Object.prototype.hasOwnProperty.call(CURRENCIES, c);
const FMT = {};
function fmtFor(cur) {
  if (!FMT[cur]) FMT[cur] = new Intl.NumberFormat("en-US", { style: "currency", currency: cur });
  return FMT[cur];
}
/* Minor units per whole unit: 100 for the euro, 1 for the yen and the dong. */
const unitOf = (cur) => 10 ** fmtFor(cur).resolvedOptions().maximumFractionDigits;
const minor = (n, cur) => Math.round((+n || 0) * unitOf(cur));
const roundCur = (n, cur) => minor(n, cur) / unitOf(cur);
/* €12.50, −$3.00, ₫250,000 (a real minus sign). */
function money(n, cur) {
  const c = minor(n, cur);
  return (c < 0 ? "−" : "") + fmtFor(cur).format(Math.abs(c) / unitOf(cur));
}
const moneyMinor = (c, cur) => money(c / unitOf(cur), cur);
const mainCur = () => state.settings.currency;
/* A transaction's amount with its direction: −€12.50 spent, +€2,000.00 in, €50.00 moved. */
function signed(t) {
  const m = money(t.amount, t.cur);
  if (t.kind === "expense") return "−" + m;
  if (t.kind === "income") return "+" + m;
  return m;
}
/* "paid $50.00 at 1 USD = 0.8621 EUR" for an amount entered in another currency. */
function origLine(rec, cur) {
  const o = rec.orig;
  return o ? "paid " + money(o.amount, o.cur) + " at 1 " + o.cur + " = " + o.rate + " " + cur : "";
}

/* ---- exchange rates: fetched like wise-cart's, cached per browser ---- */
const FX_KEY = "money-tracker-fx";
const FX_MAX_AGE_MS = 12 * 3600 * 1000; // the sources publish once a day
/* Tried in order; each read() returns { rates: { USD, … } (per 1 EUR), date } or null. */
const FX_SOURCES = [
  {
    name: "open.er-api.com",
    url: "https://open.er-api.com/v6/latest/EUR",
    read: (d) =>
      d && d.result === "success" && d.rates
        ? { rates: d.rates, date: new Date(d.time_last_update_unix * 1000).toISOString().slice(0, 10) }
        : null,
  },
  {
    name: "fawazahmed0/currency-api",
    url: "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.json",
    read: (d) =>
      d && d.eur
        ? { rates: Object.fromEntries(Object.entries(d.eur).map(([k, v]) => [k.toUpperCase(), v])), date: d.date }
        : null,
  },
];
/* Only our currencies, only positive numbers. */
function pickRates(all) {
  const out = {};
  CUR_CODES.forEach((c) => {
    if (c !== "EUR" && +all[c] > 0) out[c] = +all[c];
  });
  return out;
}
/* fx = { rates: { USD, … } per 1 EUR, date, source, fetched } — the last good fetch, or null */
function loadFx() {
  try {
    const f = JSON.parse(localStorage.getItem(FX_KEY));
    return f && f.rates && Object.keys(pickRates(f.rates)).length ? f : null;
  } catch (e) {
    return null;
  }
}
let fx = loadFx();
let fxNote = "";
/* How many `to` one `from` buys, from the cached EUR rates; NaN when either is missing. */
function fxRate(from, to) {
  if (from === to) return 1;
  const per = (c) => (c === "EUR" ? 1 : fx && fx.rates[c]);
  const a = per(from);
  const b = per(to);
  return a > 0 && b > 0 ? b / a : NaN;
}
const niceRate = (r) => (r > 0 ? Number(r.toPrecision(6)) : "");
/* Minor units of `cur` → minor units of `to` at the latest rate; NaN without one. */
function convertMinor(c, cur, to) {
  const r = fxRate(cur, to);
  return isNaN(r) ? NaN : minor((c / unitOf(cur)) * r, to);
}
/* Fetch today's EUR rates unless the cached ones are fresh; on any failure keep the cache
   and say so. `force` is the Settings page's Refresh button. */
async function refreshFx(force) {
  if (!force && fx && Date.now() - Date.parse(fx.fetched) < FX_MAX_AGE_MS) return;
  const errors = [];
  for (const src of FX_SOURCES) {
    try {
      const r = await fetch(src.url, { cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const got = src.read(await r.json());
      const rates = got ? pickRates(got.rates) : {};
      if (Object.keys(rates).length < CUR_CODES.length - 1) throw new Error("rates missing in the reply");
      fx = { rates, date: got.date, source: src.name, fetched: new Date().toISOString() };
      fxNote = "";
      try {
        localStorage.setItem(FX_KEY, JSON.stringify(fx));
      } catch (e) {
        fxNote = "rates not cached (storage unavailable)";
      }
      render();
      return;
    } catch (e) {
      errors.push(src.name + ": " + (e && e.message ? e.message : e));
    }
  }
  console.warn("Exchange rates not refreshed —", errors.join("; "));
  fxNote = fx ? "offline — using the cached rates" : "could not fetch rates (offline?)";
  if (ui.tab === "settings") {
    const line = $("#dt-fx-line");
    if (line) line.textContent = fxLine() + (fxNote ? " · " + fxNote : "");
    else render();
  }
}
function bindFx() {
  window.addEventListener("online", () => refreshFx(false));
  refreshFx(false);
}
function curOptions(value) {
  return CUR_CODES.map(
    (c) =>
      '<option value="' + c + '"' + (c === value ? " selected" : "") + ">" + c + " · " +
      esc(CURRENCIES[c]) + "</option>",
  ).join("");
}

/* ---- the amount block of an editor: typed amount, its currency, the rate, the result ----
   d: { typed, typedExpr, inCur, rate, rateSet } — rateSet once the user typed a rate, so it
   stops following the cached one. `cur` is the currency the record is kept in. */
function moneyDraft(rec, cur) {
  const o = rec && rec.orig;
  return {
    typed: o ? o.amount : (rec && rec.amount) || 0,
    typedExpr: (rec && rec.expr && rec.expr.amount) || "",
    inCur: o ? o.cur : cur,
    rate: o ? o.rate : "",
    rateSet: !!o,
  };
}
function autoRate(d, cur) {
  if (!d.rateSet) d.rate = d.inCur === cur ? "" : niceRate(fxRate(d.inCur, cur));
}
/* The amount in `cur`, rounded to its minor unit; NaN while a needed rate is missing. */
function draftAmount(d, cur) {
  if (d.inCur === cur) return roundCur(d.typed, cur);
  return +d.rate > 0 ? roundCur(d.typed * d.rate, cur) : NaN;
}
function convLine(d, cur) {
  if (d.inCur === cur) return "";
  const a = draftAmount(d, cur);
  return isNaN(a) ? "Type the rate to convert." : "= " + money(a, cur) + " kept in " + cur;
}
function moneyRows(p, d, cur) {
  const rows =
    prop(
      "Amount",
      '<span class="money-in">' +
        calcInput({ id: p + "-amount", value: d.typed || "", expr: d.typedExpr, label: "Amount", placeholder: "0.00" }) +
        '<select id="' + p + '-incur" aria-label="Currency of the amount">' + curOptions(d.inCur) + "</select></span>",
      "¤",
    ) +
    (d.inCur === cur
      ? ""
      : prop(
          "Rate",
          '<span class="money-in"><span class="hint">1 ' + d.inCur + " =</span>" +
            '<input id="' + p + '-rate" type="number" step="any" min="0" inputmode="decimal" value="' +
            esc(d.rate) + '" aria-label="Exchange rate" placeholder="rate"><span class="hint">' + cur +
            "</span></span>",
          "⇄",
        ) +
        prop("Converted", '<span class="hint" id="' + p + '-conv">' + esc(convLine(d, cur)) + "</span>", "="));
  return rows;
}
/* Handles the block's fields; true when the editor must be redrawn (a row came or went). */
function moneyInput(p, d, el, cur) {
  if (el.id === p + "-amount") {
    const { n, expr } = readCalc(el);
    d.typed = Math.max(0, n || 0);
    d.typedExpr = expr;
  } else if (el.id === p + "-rate") {
    d.rate = +el.value > 0 ? +el.value : "";
    d.rateSet = true;
  } else if (el.id === p + "-incur") {
    d.inCur = el.value;
    d.rateSet = false;
    autoRate(d, cur);
    return true;
  } else return false;
  const conv = document.getElementById(p + "-conv");
  if (conv) conv.textContent = convLine(d, cur);
  return false;
}
/* What Save writes: { amount, orig? } in `cur`, or { problem } to tell the user. */
function moneyResult(p, d, cur) {
  if (document.querySelector("#" + p + "-amount[aria-invalid]"))
    return { problem: "The amount can't be worked out — fix the formula first." };
  if (!(d.typed > 0)) return { problem: "Enter an amount above zero." };
  const amount = draftAmount(d, cur);
  if (isNaN(amount))
    return { problem: "There is no " + d.inCur + " → " + cur + " rate yet — type the rate your bank used." };
  if (!amount) return { problem: "The amount rounds to zero in " + cur + "." };
  const orig = d.inCur === cur ? null : { cur: d.inCur, amount: d.typed, rate: +d.rate };
  return { amount, orig };
}
function keepOrig(rec, orig) {
  if (orig) rec.orig = orig;
  else delete rec.orig;
}
