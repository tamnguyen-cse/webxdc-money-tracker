/* ============ TRANSACTIONS TAB ============ */
function txnMonths() {
  const set = new Set(state.transactions.map((t) => (t.date || "").slice(0, 7)).filter(Boolean));
  return [...set].sort().reverse();
}
function txnList() {
  const q = (ui.q || "").trim().toLowerCase();
  let list = shelfList(state.transactions);
  if (ui.kind) list = list.filter((t) => t.kind === ui.kind);
  if (ui.cat) list = list.filter((t) => t.category === ui.cat);
  if (ui.month) list = list.filter((t) => (t.date || "").startsWith(ui.month));
  if (q)
    list = list.filter((t) =>
      [t.name, t.notes, t.category, t.account].join(" ").toLowerCase().includes(q),
    );
  return list.sort(
    (a, b) => (b.date || "").localeCompare(a.date || "") || a.name.localeCompare(b.name),
  );
}
function txnMeta(t) {
  const parts = [t.date || "no date"];
  if (t.account) parts.push(t.account);
  if (t.orig) parts.push(origLine(t, t.cur));
  if (t.split) parts.push("from a split");
  if (t.archived) parts.push("archived " + t.archived);
  return parts.join(" · ");
}
function txnTools() {
  const cats = [...new Set(state.transactions.map((t) => t.category).filter(Boolean))].sort();
  return (
    '<input id="q" class="q" type="search" placeholder="Search…" value="' + esc(ui.q) + '">' +
    '<div class="filters">' +
    shelfSelect(state.transactions) +
    selectHtml("f-kind", "Type", ui.kind, [["", "All types"]].concat(KINDS.map((k) => [k[0], k[1]]))) +
    selectHtml("f-cat", "Category", ui.cat, [["", "All categories"]].concat(cats.map((c) => [c, c]))) +
    selectHtml(
      "f-month",
      "Month",
      ui.month,
      [["", "All months"]].concat(txnMonths().map((m) => [m, monthName(m)])),
    ) +
    colsSelect() +
    "</div>" +
    (shelfOn() ? "" : '<button class="btn primary" id="tx-new">+ New transaction</button>')
  );
}
function txnCard(t) {
  return (
    '<div class="card rowcard" tabindex="0" data-tx="' + t.id + '">' +
    '<div class="row-name">' + esc(t.name) + "</div>" +
    '<div class="row-amt amt-' + esc(t.kind) + '">' + signed(t) + "</div>" +
    '<div class="pills">' + kindPill(t.kind) + catPill(t.category) + "</div>" +
    '<div class="hint">' + esc(txnMeta(t)) + "</div>" +
    (t.notes ? '<div class="row-notes">' + esc(t.notes) + "</div>" : "") +
    (t.split
      ? ""
      : '<button class="iconbtn row-del" data-tx="' + t.id + '" title="' +
        (t.archived ? "Delete forever" : "Delete") + '">✕</button>') +
    "</div>"
  );
}
function renderTxnsList() {
  const list = txnList();
  const filtered = ui.q || ui.kind || ui.cat || ui.month;
  let h = "";
  if (!list.length)
    h +=
      '<div class="card hint">' +
      (filtered
        ? "Nothing matches these filters."
        : shelfOn()
          ? "Nothing archived."
          : "Nothing here yet — add the first transaction.") +
      "</div>";
  else if (filtered) h += '<p class="hint list-sum">' + esc(listTotals(list)) + "</p>";
  const { rows, pager } = paginate("txns", list);
  h += '<div class="grid" data-page-grid="txns"' + (ui.cols ? ' data-cols="' + ui.cols + '"' : "") + ">";
  rows.forEach((t) => (h += txnCard(t)));
  const sec = $("#sec-txns");
  sec.innerHTML = h + "</div>" + pager;
  if (fitPage("txns", sec.querySelector(".grid"))) renderTxnsList(); // page size follows the columns
}
function renderTxns() {
  setTools(txnTools());
  renderTxnsList();
}
/* Totals of a list of transactions in `to` (minor units), at the latest rates; `missing`
   counts the ones in a currency with no rate on record yet. */
function totalsIn(list, to) {
  const out = { income: 0, expense: 0, missing: 0 };
  list.forEach((t) => {
    if (t.kind !== "income" && t.kind !== "expense") return;
    const c = convertMinor(minor(t.amount, t.cur), t.cur, to);
    if (isNaN(c)) out.missing++;
    else out[t.kind] += c;
  });
  return out;
}
const missingNote = (n) => (n ? " · " + plural(n, "transaction") + " left out (no exchange rate yet)" : "");
/* "12 shown · in €2,400.00 · out €830.20" — over the filtered list, in the main currency. */
function listTotals(list) {
  const t = totalsIn(list, mainCur());
  return (
    plural(list.length, "transaction") + " shown · in " + moneyMinor(t.income, mainCur()) +
    " · out " + moneyMinor(t.expense, mainCur()) + missingNote(t.missing)
  );
}
/* Gallery layout picker: Auto fills 260px cards; the others fix the column count (css/phone.css
   caps Gallery at 2 on phones). A per-browser view preference like the theme, so it has its
   own localStorage key and never reaches state or a backup. */
const COLS_KEY = "money-tracker-cols";
const VIEWS = [
  ["", "Auto", "As many columns as fit"],
  ["1", "List", "1 column"],
  ["2", "Cards", "2 columns"],
  ["3", "Gallery", "3 columns"],
];
function loadCols() {
  try {
    const v = localStorage.getItem(COLS_KEY) || "";
    return VIEWS.some(([k]) => k === v) ? v : "";
  } catch (e) {
    return "";
  }
}
function colsSelect() {
  return (
    '<select id="cols" title="Layout">' +
    VIEWS.map(
      ([v, name, hint]) =>
        '<option value="' + v + '" title="' + hint + '"' + (v === ui.cols ? " selected" : "") +
        ">View: " + name + "</option>",
    ).join("") +
    "</select>"
  );
}
function chooseCols(v) {
  ui.cols = v;
  try {
    if (v) localStorage.setItem(COLS_KEY, v);
    else localStorage.removeItem(COLS_KEY);
  } catch (e) {
    console.warn("Layout not saved (storage unavailable):", e);
  }
  render();
}
