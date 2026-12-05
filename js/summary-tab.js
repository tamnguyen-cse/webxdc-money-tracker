/* ============ SUMMARY TAB ============
   Income and spending per month from Transactions (archived ones included — the money
   still moved). Transfers are left out: they move money, they don't earn or spend it.
   Everything is shown in one currency (the main one unless the toolbar picks another), at the
   latest rates on record. */
const sumCur = () => (isCur(ui.sumCur) ? ui.sumCur : mainCur());
/* { income, expense, missing } in minor units of `cur`, plus the month's list. */
function monthTotals(m, cur) {
  const list = state.transactions.filter((t) => (t.date || "").startsWith(m));
  return Object.assign(totalsIn(list, cur), { list });
}
function summaryMonth() {
  const months = txnMonths();
  if (ui.sumMonth && months.includes(ui.sumMonth)) return ui.sumMonth;
  return months[0] || today().slice(0, 7);
}
function last12(m) {
  const out = [];
  let y = +m.slice(0, 4);
  let mo = +m.slice(5, 7);
  for (let i = 0; i < 12; i++) {
    out.unshift(y + "-" + String(mo).padStart(2, "0"));
    mo--;
    if (!mo) {
      mo = 12;
      y--;
    }
  }
  return out;
}
function categoryBars(list, cur) {
  const by = {};
  list
    .filter((t) => t.kind === "expense")
    .forEach((t) => {
      const v = convertMinor(minor(t.amount, t.cur), t.cur, cur);
      if (isNaN(v)) return; // counted in the "left out" note
      const c = t.category || "Uncategorised";
      by[c] = (by[c] || 0) + v;
    });
  const rows = Object.entries(by).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return '<p class="hint">No spending this month.</p>';
  const max = rows[0][1];
  return (
    '<div class="catbars">' +
    rows
      .map(
        ([c, v]) =>
          '<div class="catbar"><span class="catbar-k">' + (catPill(c) || esc(c)) +
          '</span><span class="catbar-track"><span class="catbar-fill tag-' + colourIn("categories", c) +
          '" style="width:' + Math.max(2, Math.round((v / max) * 100)) + '%"></span></span>' +
          '<span class="num">' + moneyMinor(v, cur) + "</span></div>",
      )
      .join("") +
    "</div>"
  );
}
function barChart(bars) {
  if (!bars.some((b) => b.y)) return '<div class="hint">No spending yet.</div>';
  const W = 560;
  const H = 170;
  const P = 30;
  const max = Math.max(...bars.map((b) => b.y), 1);
  const bw = Math.min((W - 2 * P) / bars.length, 96);
  const x0 = P + (W - 2 * P - bw * bars.length) / 2;
  let s = '<svg viewBox="0 0 ' + W + " " + H + '" width="100%">';
  s += '<line x1="' + P + '" y1="' + (H - P) + '" x2="' + (W - P) + '" y2="' + (H - P) + '"/>';
  bars.forEach((b, i) => {
    const bh = (b.y * (H - 2 * P)) / max;
    s +=
      '<rect x="' + (x0 + i * bw + 3) + '" y="' + (H - P - bh) + '" width="' + (bw - 6) +
      '" height="' + bh + '" rx="3"><title>' + esc(b.label) + "</title></rect>";
    s +=
      '<text x="' + (x0 + i * bw + bw / 2) + '" y="' + (H - P + 14) +
      '" font-size="9" text-anchor="middle">' + esc(b.x) + "</text>";
  });
  return '<div class="svg-wrap">' + s + "</svg></div>";
}
function monthTable(months, cur) {
  const fmt = (c) => moneyMinor(c, cur);
  const rows = months
    .slice()
    .reverse()
    .map((m) => {
      const t = monthTotals(m, cur);
      if (!t.list.length) return "";
      const net = t.income - t.expense;
      return (
        "<tr><td>" + monthName(m) + '</td><td class="num">' + fmt(t.income) + '</td><td class="num">' +
        fmt(t.expense) + '</td><td class="num ' + (net < 0 ? "amt-expense" : "amt-income") + '">' +
        fmt(net) + "</td></tr>"
      );
    })
    .join("");
  if (!rows) return "";
  return (
    '<table class="ptable vtable"><thead><tr><th>Month</th><th class="num">In</th>' +
    '<th class="num">Out</th><th class="num">Net</th></tr></thead><tbody>' + rows + "</tbody></table>"
  );
}
/* Every transaction by its date, for the Summary calendar; a row opens its view. */
function txnDays() {
  const days = {};
  state.transactions.forEach((t) => {
    if (!t.date) return;
    (days[t.date] = days[t.date] || []).push({
      label: t.name,
      right: signed(t),
      attrs: 'data-tx="' + esc(t.id) + '"',
    });
  });
  return days;
}
function openSplitsCard() {
  const open = live(state.groups).filter((g) => balances(g)[ME]);
  if (!open.length) return "";
  return (
    '<div class="card"><div class="stat-t">Open splits</div>' +
    open
      .map(
        (g) =>
          '<p class="hint"><a href="#" class="vlink" data-open-gr="' + g.id + '">' + esc(g.name) +
          "</a> — " + esc(myLine(g)) + "</p>",
      )
      .join("") +
    "</div>"
  );
}
function renderSummary() {
  const m = summaryMonth();
  const cur = sumCur();
  const fmt = (c) => moneyMinor(c, cur);
  const months = txnMonths();
  setTools(
    '<div class="filters">' +
      selectHtml("sm-month", "Month", m, (months.length ? months : [m]).map((x) => [x, monthName(x)])) +
      selectHtml("sm-cur", "Show in", cur, CUR_CODES.map((c) => [c, "In " + c])) +
      "</div>",
  );
  const t = monthTotals(m, cur);
  const net = t.income - t.expense;
  const rate = t.income ? Math.round((net / t.income) * 100) + "%" : "—";
  const span = last12(m);
  const bars = span.map((x) => {
    const y = monthTotals(x, cur).expense;
    return { x: MONTHS[+x.slice(5, 7) - 1], y, label: monthName(x) + ": " + fmt(y) + " spent" };
  });
  $("#sec-summary").innerHTML =
    '<div class="statgrid">' +
    '<div class="stat"><b class="amt-income">' + fmt(t.income) + "</b><span>income</span></div>" +
    '<div class="stat"><b class="amt-expense">' + fmt(t.expense) + "</b><span>spent</span></div>" +
    '<div class="stat"><b>' + fmt(net) + "</b><span>net</span></div>" +
    '<div class="stat"><b>' + rate + "</b><span>saved of income</span></div>" +
    "</div>" +
    (t.missing
      ? '<p class="hint warn">' + plural(t.missing, "transaction") + " this month left out: no " +
        "exchange rate to " + cur + " yet. Refresh rates in Settings when online.</p>"
      : "") +
    '<div class="card"><div class="stat-t">Spending by category · ' + monthName(m) + "</div>" +
    categoryBars(t.list, cur) + "</div>" +
    '<div class="card"><div class="stat-t">Spending · 12 months to ' + monthName(m) + "</div>" +
    barChart(bars) + monthTable(span, cur) + "</div>" +
    '<div class="card"><div class="stat-t">Transactions by day</div>' +
    historyCalendar("summary", txnDays(), "transaction") + "</div>" +
    openSplitsCard();
}
function bindSummary() {
  $("#sec-summary").addEventListener("click", (e) => {
    const tx = e.target.closest(".hist-row[data-tx]");
    if (tx) return openView("txn", tx.dataset.tx);
    const a = e.target.closest("[data-open-gr]");
    if (!a) return;
    e.preventDefault();
    openView("group", a.dataset.openGr);
  });
  // a focused day-list row opens like a click (the page shortcuts only know .rowcard)
  $("#sec-summary").addEventListener("keydown", (e) => {
    const tx = e.target.closest && e.target.closest(".hist-row[data-tx]");
    if (!tx || (e.key !== "Enter" && e.key !== "e")) return;
    e.preventDefault();
    openView("txn", tx.dataset.tx);
  });
}
