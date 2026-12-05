/* ---- expense editor: amount, payer, split ---- */
function evenParts(g) {
  return Object.fromEntries(g.people.map((p) => [p.id, 1]));
}
function openExpense(groupId, id) {
  const g = groupById(groupId);
  const e = id ? g.expenses.find((x) => x.id === id) : null;
  viewUI = null; // the split's view comes back when the editor closes (closeModal)
  expUI = {
    group: g.id,
    id: e ? e.id : null,
    draft: Object.assign(
      e
        ? {
            title: e.title,
            date: e.date,
            payer: e.payer,
            category: e.category || "",
            mode: e.mode,
            parts: Object.assign(Object.fromEntries(g.people.map((p) => [p.id, 0])), e.parts),
            notes: e.notes || "",
          }
        : {
            title: "",
            date: today(),
            payer: ME,
            category: "Shared",
            mode: "even",
            parts: evenParts(g),
            notes: "",
          },
      moneyDraft(e, g.currency),
    ),
  };
  renderModal();
}
const expGroup = () => groupById(expUI.group);
/* The draft as an expense for shareCents(): its amount in the split's currency (0 while a
   needed rate is missing). */
function draftExp(d) {
  return { mode: d.mode, parts: d.parts, amount: draftAmount(d, expGroup().currency) || 0 };
}
function splitControl(d, p) {
  const v = d.parts[p.id] || 0;
  const a = 'data-p="' + esc(p.id) + '" aria-label="' + esc(p.name) + '"';
  if (d.mode === "even")
    return '<input type="checkbox" class="sp-in" ' + a + (v > 0 ? " checked" : "") + ">";
  if (d.mode === "shares")
    return '<input type="number" class="sp-in" min="0" step="1" inputmode="numeric" ' + a + ' value="' + (v || "") + '" placeholder="0">';
  return calcInput({ value: v || "", placeholder: "0.00", attrs: a }).replace(
    'class="calc"',
    'class="calc sp-in"',
  );
}
function splitRowsHtml(d) {
  const g = expGroup();
  const head =
    d.mode === "even"
      ? "Tick who shares it."
      : d.mode === "shares"
        ? "Give someone 2 shares if they cover two people."
        : "Type each person's amount; they must add up to the bill.";
  const rows = g.people
    .map(
      (p) =>
        "<tr><td>" + esc(p.name) + '</td><td class="sp-ctl">' + splitControl(d, p) +
        '</td><td class="num sp-share" data-p="' + esc(p.id) + '"></td></tr>',
    )
    .join("");
  return (
    '<div id="sp-sec"><h3 class="view-h">Split</h3><p class="hint">' + head + "</p>" +
    '<table class="ptable sp-table"><tbody>' + rows + "</tbody></table>" +
    '<p class="hint" id="sp-sum"></p></div>'
  );
}
/* Fills in the share column and the total line without re-rendering the inputs. */
function paintSplit() {
  if (!expUI) return;
  const d = expUI.draft;
  const cur = expGroup().currency;
  const x = draftExp(d);
  const sh = shareCents(expGroup(), x);
  document.querySelectorAll(".sp-share").forEach((el) => {
    const c = sh[el.dataset.p] || 0;
    el.textContent = c ? moneyMinor(c, cur) : "—";
  });
  const line = $("#sp-sum");
  if (!line) return;
  const total = sum(Object.values(sh));
  const left = minor(x.amount, cur) - total;
  const fmt = (c) => moneyMinor(c, cur);
  line.textContent =
    d.mode === "exact" && left
      ? (left > 0 ? fmt(left) + " still to assign" : fmt(-left) + " too much") + " of " +
        money(x.amount, cur)
      : "Shares add up to " + fmt(total) + ".";
  line.classList.toggle("warn", d.mode === "exact" && !!left);
}
function expenseModalHtml() {
  const d = expUI.draft;
  const g = expGroup();
  const people = g.people.map((p) => ({ value: p.id, html: pill(p.name, p.id === ME ? "blue" : "gray") }));
  const modes = SPLIT_MODES.map(([v, label]) => ({ value: v, html: esc(label) }));
  const h =
    '<div class="props">' +
    moneyRows("ex", d, g.currency) +
    prop("Date", '<input id="ex-date" type="date" value="' + esc(d.date) + '" aria-label="Date">', "◷") +
    prop("Paid by", choicePicker("ex-payer", d.payer, people), "☺") +
    prop("Split", choicePicker("ex-mode", d.mode, modes), "÷") +
    prop("Category", listPicker("ex-cat", "categories", d.category), "▾") +
    "</div>" +
    '<p class="hint">The split keeps its money in ' + g.currency + ".</p>" +
    splitRowsHtml(d) +
    '<p class="hint">Your share goes to Transactions under this category.</p>' +
    '<h3 class="view-h">Notes</h3>' +
    '<textarea id="ex-notes" class="blk-text" rows="3" placeholder="Add notes…">' + esc(d.notes) + "</textarea>";
  return modalWrap({
    crumb: g.name + " / " + (expUI.id ? "Edit expense" : "New expense"),
    title: d.title,
    titleId: "ex-title",
    placeholder: "What was it? (e.g. Dinner)",
    body: h,
    bar:
      (expUI.id ? '<button class="btn ghost danger" id="ex-del">Delete</button>' : "") +
      '<button class="btn primary" id="ex-save">Save</button>',
  });
}
function expenseInput(e) {
  const el = e.target;
  const d = expUI.draft;
  const cur = expGroup().currency;
  if (el.id === "ex-title") d.title = titleText(el);
  else if (el.id === "ex-date") d.date = el.value;
  else if (el.id === "ex-notes") d.notes = el.value;
  else if (el.classList.contains("sp-in")) {
    const p = el.dataset.p;
    if (d.mode === "even") d.parts[p] = el.checked ? 1 : 0;
    else if (d.mode === "shares") d.parts[p] = Math.max(0, Math.floor(+el.value) || 0);
    else d.parts[p] = Math.max(0, roundCur(readCalc(el).n || 0, cur));
  } else if (moneyInput("ex", d, el, cur)) return renderModal();
  paintSplit();
}
function expenseChoice(key, value) {
  const d = expUI.draft;
  if (key === "ex-payer") d.payer = value;
  else if (key === "ex-cat") d.category = value;
  else if (key === "ex-mode" && value !== d.mode) {
    // switching keeps who is in; exact starts from the even split of the current amount
    const inIds = Object.keys(d.parts).filter((id) => +d.parts[id] > 0);
    const g = expGroup();
    const evenSh = shareCents(g, Object.assign(draftExp(d), { mode: "even" }));
    d.mode = value;
    Object.keys(d.parts).forEach((id) => {
      const on = inIds.includes(id);
      d.parts[id] = !on ? 0 : value === "exact" ? (evenSh[id] || 0) / unitOf(g.currency) : 1;
    });
    const sec = $("#sp-sec");
    if (sec) {
      sec.replaceWith(htmlToEl(splitRowsHtml(d)));
      paintSplit();
    } else renderModal();
  }
}
async function deleteExpense() {
  const g = expGroup();
  const e = g.expenses.find((x) => x.id === expUI.id);
  if (!e) return;
  const linked = linkedTxn({ group: g.id, expense: e.id });
  const msg =
    'Delete "' + e.title + '" (' + money(e.amount, g.currency) + ")?" +
    (linked ? "\n\nYour share in Transactions goes with it." : "") + "\n\nThis cannot be undone.";
  if (!(await ask(msg, "Delete", true))) return;
  g.expenses = g.expenses.filter((x) => x !== e);
  writeLinked({ group: g.id, expense: e.id }, null);
  g.updated = today();
  saveState();
  closeModal();
}
function expenseProblem(d, m) {
  if ($(".sp-in[aria-invalid]")) return "An amount can't be worked out — fix the formula first.";
  if (!d.title.trim()) return "Say what it was first (the title).";
  if (m.problem) return m.problem;
  if (!d.date) return "Pick a date.";
  const cur = expGroup().currency;
  const sh = shareCents(expGroup(), { mode: d.mode, parts: d.parts, amount: m.amount });
  const got = sum(Object.values(sh));
  if (!Object.keys(sh).length) return "Put at least one person in the split.";
  if (d.mode === "exact" && got !== minor(m.amount, cur))
    return "The exact amounts add up to " + moneyMinor(got, cur) + ", not " + money(m.amount, cur) + ".";
  return "";
}
function expenseClick(e) {
  const el = e.target;
  if (el.closest("#ex-del")) return deleteExpense();
  if (!el.closest("#ex-save")) return;
  const d = expUI.draft;
  const g = expGroup();
  const m = moneyResult("ex", d, g.currency);
  const problem = expenseProblem(d, m);
  if (problem) return tell(problem);
  const rec = expUI.id ? g.expenses.find((x) => x.id === expUI.id) : { id: uid() };
  const parts = Object.fromEntries(Object.entries(d.parts).filter(([, v]) => +v > 0));
  Object.assign(rec, {
    title: d.title.trim(),
    amount: m.amount,
    date: d.date,
    payer: d.payer,
    category: d.category,
    mode: d.mode,
    parts,
    notes: d.notes,
  });
  keepOrig(rec, m.orig);
  keepExpr(rec, "amount", d.typedExpr);
  if (!expUI.id) g.expenses.push(rec);
  g.updated = today();
  syncExpenseTxn(g, rec);
  saveState();
  closeModal();
}
function expenseDirty() {
  const d = expUI.draft;
  const g = expGroup();
  const e = expUI.id && g.expenses.find((x) => x.id === expUI.id);
  if (!e) return !!(d.title.trim() || d.typed || d.notes.trim());
  const parts = Object.fromEntries(Object.entries(d.parts).filter(([, v]) => +v > 0));
  const was = moneyDraft(e, g.currency);
  return (
    d.title.trim() !== e.title ||
    ["typed", "inCur", "rate"].some((k) => d[k] !== was[k]) ||
    d.date !== e.date ||
    d.payer !== e.payer ||
    d.category !== (e.category || "") ||
    d.mode !== e.mode ||
    d.notes !== (e.notes || "") ||
    JSON.stringify(parts) !== JSON.stringify(e.parts)
  );
}
