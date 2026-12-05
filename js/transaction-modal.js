/* ============ TRANSACTION DIALOG ============ */
/* The currency an account keeps its money in; no account means the main currency. */
function accountCur(name) {
  const a = state.settings.accounts.find((x) => x.name === name);
  return (a && a.currency) || mainCur();
}
function txnDraft(t) {
  const account = t ? t.account || "" : names("accounts")[0] || "";
  const cur = t ? t.cur : accountCur(account);
  const d = Object.assign(
    {
      name: t ? t.name : "",
      kind: t ? t.kind : "expense",
      date: t ? t.date || "" : today(),
      category: t ? t.category || "" : "",
      account,
      cur,
      notes: t ? t.notes || "" : "",
    },
    moneyDraft(t, cur),
  );
  autoRate(d, cur);
  return d;
}
function openTxn(id) {
  const t = id ? txnById(id) : null;
  txnUI = { id: t ? t.id : null, draft: txnDraft(t) };
  renderModal();
}
async function deleteTxn(id) {
  const t = txnById(id);
  if (!t || t.split) return;
  if (!(await confirmDelete(t, t.name))) return;
  state.transactions = state.transactions.filter((x) => x.id !== id);
  saveState();
  closeModal();
}
function txnModalHtml() {
  const d = txnUI.draft;
  const acts =
    (txnUI.id ? '<button class="btn ghost danger" id="tx-del">Delete</button>' : "") +
    '<button class="btn primary" id="tx-save">Save</button>';
  const kinds = KINDS.map(([v, label, c]) => ({ value: v, html: pill(label, c) }));
  const h =
    '<div class="props">' +
    prop("Type", choicePicker("tx-kind", d.kind, kinds), "▾") +
    prop("Account", listPicker("tx-acc", "accounts", d.account), "▾") +
    moneyRows("tx", d, d.cur) +
    prop("Date", '<input id="tx-date" type="date" value="' + esc(d.date) + '" aria-label="Date">', "◷") +
    prop("Category", listPicker("tx-cat", "categories", d.category), "▾") +
    "</div>" +
    '<p class="hint">Kept in ' + d.cur + (d.account ? ", the currency of " + esc(d.account) : ", the main currency") +
    ".</p>" +
    '<h3 class="view-h">Notes</h3>' +
    '<textarea id="tx-notes" class="blk-text" rows="4" placeholder="Add notes…">' +
    esc(d.notes) +
    "</textarea>";
  return modalWrap({
    crumb: "Transactions / " + (txnUI.id ? "Edit" : "New"),
    title: d.name,
    titleId: "tx-name",
    placeholder: "What was it? (payee or description)",
    body: h,
    bar: acts,
  });
}
function txnInput(e) {
  const el = e.target;
  const d = txnUI.draft;
  if (el.id === "tx-name") d.name = titleText(el);
  else if (el.id === "tx-date") d.date = el.value;
  else if (el.id === "tx-notes") d.notes = el.value;
  else if (moneyInput("tx", d, el, d.cur)) renderModal();
}
const TXN_CHOICES = { "tx-kind": "kind", "tx-cat": "category" };
function txnChoice(key, value) {
  const d = txnUI.draft;
  if (TXN_CHOICES[key]) d[TXN_CHOICES[key]] = value;
  else if (key === "tx-acc") {
    d.account = value;
    const cur = accountCur(value);
    if (cur === d.cur) return;
    d.cur = cur; // the transaction follows its account's currency
    d.rateSet = false;
    autoRate(d, cur);
    renderModal();
  }
}
function txnClick(e) {
  const el = e.target;
  if (el.closest("#tx-del")) return deleteTxn(txnUI.id);
  if (!el.closest("#tx-save")) return;
  const d = txnUI.draft;
  if (!d.name.trim()) return tell("Say what it was first (the title).");
  const m = moneyResult("tx", d, d.cur);
  if (m.problem) return tell(m.problem);
  if (!d.date) return tell("Pick a date.");
  if (txnUI.id && !txnDirty()) return closeModal();
  const rec = txnUI.id ? txnById(txnUI.id) : { id: uid() };
  Object.assign(rec, {
    name: d.name.trim(),
    kind: d.kind,
    amount: m.amount,
    cur: d.cur,
    date: d.date,
    category: d.category,
    account: d.account,
    notes: d.notes,
    updated: today(),
  });
  keepOrig(rec, m.orig);
  keepExpr(rec, "amount", d.typedExpr);
  if (!txnUI.id) state.transactions.push(rec);
  ui.reveal = rec.id;
  saveState();
  closeModal();
}
function txnDirty() {
  const d = txnUI.draft;
  const t = txnUI.id && txnById(txnUI.id);
  if (!t) return !!(d.name.trim() || d.notes.trim() || d.typed);
  const was = txnDraft(t);
  return Object.keys(d).some((k) => (k === "name" ? d.name.trim() !== was.name : d[k] !== was[k]));
}
