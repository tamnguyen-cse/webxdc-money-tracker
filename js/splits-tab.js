/* ---- Splits tab ---- */
function groupMeta(g) {
  const parts = [plural(g.expenses.length, "expense"), moneyMinor(groupSpend(g), g.currency) + " spent", myLine(g)];
  if (g.archived) parts.push("archived " + g.archived);
  return parts.join(" · ");
}
function renderGroupsList() {
  const q = (ui.q || "").trim().toLowerCase();
  let list = shelfList(state.groups).sort((a, b) => a.name.localeCompare(b.name));
  if (q)
    list = list.filter((g) =>
      (g.name + " " + (g.notes || "") + " " + g.people.map((p) => p.name).join(" "))
        .toLowerCase()
        .includes(q),
    );
  let h = "";
  if (!list.length)
    h +=
      '<div class="card hint">' +
      (q
        ? "Nothing matches “" + esc(ui.q) + "”."
        : shelfOn()
          ? "Nothing archived."
          : "No splits yet — start one for a trip, a flat or a dinner.") +
      "</div>";
  const { rows, pager } = paginate("groups", list);
  h += '<div class="grid" data-page-grid="groups"' + (ui.cols ? ' data-cols="' + ui.cols + '"' : "") + ">";
  rows.forEach((g) => {
    const c = balances(g)[ME] || 0;
    h +=
      '<div class="card rowcard" tabindex="0" data-gr="' + g.id + '">' +
      '<div class="row-name">' + esc(g.name) + "</div>" +
      '<div class="pills">' + pill(peopleCount(g.people.length), "gray") +
      (c ? pill(c > 0 ? "owed to you" : "you owe", c > 0 ? "green" : "orange") : pill("settled", "blue")) +
      "</div>" +
      '<div class="hint">' + esc(groupMeta(g)) + "</div>" +
      (g.notes ? '<div class="row-notes">' + esc(g.notes) + "</div>" : "") +
      '<button class="iconbtn row-del" data-gr="' + g.id + '" title="' +
      (g.archived ? "Delete forever" : "Delete") + '">✕</button></div>';
  });
  const sec = $("#sec-groups");
  sec.innerHTML = h + "</div>" + pager;
  if (fitPage("groups", sec.querySelector(".grid"))) renderGroupsList(); // page size follows the columns
}
function renderGroups() {
  setTools(
    '<input id="q" class="q" type="search" placeholder="Search…" value="' + esc(ui.q) + '">' +
      '<div class="filters">' + shelfSelect(state.groups) + colsSelect() + "</div>" +
      (shelfOn() ? "" : '<button class="btn primary" id="gr-new">+ New split</button>'),
  );
  renderGroupsList();
}

/* ---- group view: balances, settle up, expenses, payments ---- */
function balanceBlock(g) {
  const net = balances(g);
  const rows = g.people
    .map((p) => {
      const c = net[p.id] || 0;
      const what = c > 0 ? "is owed " + moneyMinor(c, g.currency) : c < 0 ? "owes " + moneyMinor(-c, g.currency) : "settled up";
      const cls = c > 0 ? "amt-income" : c < 0 ? "amt-expense" : "hint";
      return "<tr><td>" + esc(p.name) + '</td><td class="num ' + cls + '">' + what + "</td></tr>";
    })
    .join("");
  return '<h3 class="view-h">Balances</h3><table class="ptable vtable"><tbody>' + rows + "</tbody></table>";
}
function settleBlock(g) {
  const plan = settleUp(balances(g));
  if (!plan.length) return '<h3 class="view-h">Settle up</h3><p class="hint">Everyone is settled up.</p>';
  const rows = plan
    .map(
      (s, i) =>
        "<tr><td>" + esc(personName(g, s.from)) + " pays " + esc(personName(g, s.to)) +
        '</td><td class="num">' + moneyMinor(s.c, g.currency) + "</td><td class=\"act\">" +
        (g.archived ? "" : '<button class="btn sm" data-settle="' + i + '">Record</button>') +
        "</td></tr>",
    )
    .join("");
  return (
    '<h3 class="view-h">Settle up · ' + plural(plan.length, "payment") + "</h3>" +
    '<table class="ptable vtable"><tbody>' + rows + "</tbody></table>" +
    '<p class="hint">Pay however you usually do, then Record it here.</p>'
  );
}
function expenseRows(g) {
  if (!g.expenses.length) return '<p class="hint">No expenses yet.</p>';
  const list = g.expenses.slice().sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  return (
    '<table class="ptable vtable"><tbody>' +
    list
      .map((e) => {
        const mine = shareCents(g, e)[ME] || 0;
        return (
          '<tr class="click" data-exp="' + e.id + '" tabindex="0"><td>' + esc(e.title) +
          '<div class="hint">' + esc(e.date) + " · " + esc(personName(g, e.payer)) + " paid · " +
          (mine ? "your share " + moneyMinor(mine, g.currency) : "not yours") +
          (e.orig ? " · " + esc(origLine(e, g.currency)) : "") + '</div></td><td class="num">' +
          money(e.amount, g.currency) + "</td></tr>"
        );
      })
      .join("") +
    "</tbody></table>"
  );
}
function paymentRows(g) {
  if (!g.payments.length) return "";
  const list = g.payments.slice().sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  return (
    '<h3 class="view-h">Payments</h3><table class="ptable vtable"><tbody>' +
    list
      .map(
        (p) =>
          "<tr><td>" + esc(personName(g, p.from)) + " paid " + esc(personName(g, p.to)) +
          '<div class="hint">' + esc(p.date) + '</div></td><td class="num">' + money(p.amount, g.currency) +
          '</td><td class="act">' +
          (g.archived ? "" : '<button class="iconbtn" data-pay-del="' + p.id + '" title="Remove payment">✕</button>') +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table>"
  );
}
function groupViewHtml() {
  const g = groupById(viewUI.id);
  if (!g) return "";
  const h =
    archivedBanner(g) +
    '<div class="props">' +
    prop("People", g.people.map((p) => pill(p.name, p.id === ME ? "blue" : "gray")).join(" "), "☺") +
    prop("Spent", moneyMinor(groupSpend(g), g.currency) + " · " + plural(g.expenses.length, "expense"), "¤") +
    prop("Currency", g.currency + " · " + esc(CURRENCIES[g.currency]), "¤") +
    prop("You", esc(myLine(g)), "◎") +
    prop("Updated", esc(g.updated), "◷") +
    "</div>" +
    balanceBlock(g) +
    settleBlock(g) +
    '<h3 class="view-h">Expenses</h3>' +
    expenseRows(g) +
    paymentRows(g) +
    (g.notes ? '<h3 class="view-h">Notes</h3><div class="view-p">' + esc(g.notes) + "</div>" : "");
  return modalWrap({
    crumb: "Splits" + (g.archived ? " / Archive" : ""),
    title: g.name,
    body: h,
    bar: viewBar(g),
    extra: g.archived ? "" : '<button class="btn ghost" id="view-add-exp" title="Add expense (X)">+ Expense</button>',
  });
}
function groupViewClick(e) {
  const g = groupById(viewUI.id);
  const el = e.target;
  const settle = el.closest("[data-settle]");
  const payDel = el.closest("[data-pay-del]");
  const exp = el.closest("[data-exp]");
  if (settle) return recordSettle(g, +settle.dataset.settle);
  if (payDel) return deletePayment(g, payDel.dataset.payDel);
  if (exp && !g.archived) return openExpense(g.id, exp.dataset.exp);
  if (el.closest("#view-add-exp")) return openExpense(g.id, null);
  if (el.closest("#view-edit")) {
    viewUI = null;
    editFromView = { kind: "group", id: g.id };
    openGroup(g.id);
  } else if (el.closest("#view-restore")) setArchived(g, false);
  else if (el.closest("#view-del")) deleteGroup(g.id);
}
async function recordSettle(g, i) {
  const s = settleUp(balances(g))[i];
  if (!s) return;
  const msg =
    "Record that " + personName(g, s.from) + " paid " + personName(g, s.to) + " " + moneyMinor(s.c, g.currency) + "?" +
    (s.from === ME || s.to === ME ? "\n\nIt is also logged in Transactions as a transfer." : "");
  if (!(await ask(msg, "Record"))) return;
  const p = { id: uid(), date: today(), from: s.from, to: s.to, amount: s.c / unitOf(g.currency) };
  g.payments.push(p);
  g.updated = today();
  syncPaymentTxn(g, p);
  saveState();
  render();
}
async function deletePayment(g, id) {
  const p = g.payments.find((x) => x.id === id);
  if (!p) return;
  const msg =
    "Remove the payment " + personName(g, p.from) + " → " + personName(g, p.to) + " " + money(p.amount, g.currency) +
    "?\n\nThe balances go back to before it. This cannot be undone.";
  if (!(await ask(msg, "Remove", true))) return;
  g.payments = g.payments.filter((x) => x !== p);
  writeLinked({ group: g.id, payment: p.id }, null);
  g.updated = today();
  saveState();
  render();
}
async function deleteGroup(id) {
  const g = groupById(id);
  if (!g) return;
  const n = groupTxns(g).length;
  const detail = n ? "Its " + plural(n, "linked transaction") + " in Transactions go with it." : "";
  if (!(await confirmDelete(g, g.name, detail))) return;
  state.groups = state.groups.filter((x) => x !== g);
  state.transactions = state.transactions.filter((t) => !(t.split && t.split.group === id));
  saveState();
  closeModal();
}
