/* ---- group editor: name, people, notes ---- */
function openGroup(id) {
  const g = id ? groupById(id) : null;
  groupUI = {
    id: g ? g.id : null,
    draft: g
      ? { name: g.name, notes: g.notes || "", currency: g.currency, people: clone(g.people) }
      : { name: "", notes: "", currency: mainCur(), people: [{ id: ME, name: "You" }] },
  };
  renderModal();
}
function personUsed(g, id) {
  if (!g) return false;
  return (
    g.expenses.some((e) => e.payer === id || +(e.parts || {})[id] > 0) ||
    g.payments.some((p) => p.from === id || p.to === id)
  );
}
function groupPersonRowHtml(g, p, i) {
  return (
    '<tr class="gp-row"><td><input class="gp-name" data-i="' + i + '" value="' + esc(p.name) +
    '" aria-label="Name" maxlength="40"></td><td class="act">' +
    (p.id === ME
      ? '<span class="hint">you</span>'
      : '<button class="iconbtn gp-del" data-i="' + i + '" title="Remove ' + esc(p.name) + '"' +
        (personUsed(g, p.id) ? " disabled" : "") + ">✕</button>") +
    "</td></tr>"
  );
}
function reindexGroupPeople() {
  document.querySelectorAll("#gp-people > .gp-row").forEach((row, idx) => {
    row.querySelectorAll("[data-i]").forEach((el) => {
      el.dataset.i = String(idx);
    });
  });
}
function groupModalHtml() {
  const d = groupUI.draft;
  const g = groupUI.id && groupById(groupUI.id);
  const rows = d.people.map((p, i) => groupPersonRowHtml(g, p, i)).join("");
  const locked = !!g && (g.expenses.length > 0 || g.payments.length > 0);
  const h =
    '<div class="props">' +
    prop(
      "Currency",
      '<select id="gp-cur" aria-label="Currency of this split"' + (locked ? " disabled" : "") + ">" +
        curOptions(d.currency) + "</select>",
      "¤",
    ) +
    "</div>" +
    '<p class="hint">' +
    (locked
      ? "Fixed once the split has expenses or payments — its amounts are kept in it."
      : "Balances and settle-up are in this currency. An expense paid in another one is converted.") +
    "</p>" +
    '<h3 class="view-h">People</h3>' +
    '<table class="ptable"><tbody id="gp-people">' + rows + "</tbody></table>" +
    '<form class="opt-add" id="gp-add"><input id="gp-new" placeholder="Add a person" ' +
    'aria-label="Add a person" maxlength="40"><button type="submit" class="btn">Add</button></form>' +
    '<p class="hint">Someone with expenses or payments can be renamed, not removed.</p>' +
    '<h3 class="view-h">Notes</h3>' +
    '<textarea id="gp-notes" class="blk-text" rows="3" placeholder="Add notes…">' + esc(d.notes) + "</textarea>";
  return modalWrap({
    crumb: "Splits / " + (groupUI.id ? "Edit" : "New"),
    title: d.name,
    titleId: "gp-title",
    placeholder: "Name this split (a trip, the flat…)",
    body: h,
    bar:
      (groupUI.id ? '<button class="btn ghost danger" id="gr-del">Delete</button>' : "") +
      '<button class="btn primary" id="gr-save">Save</button>',
  });
}
function groupInput(e) {
  const el = e.target;
  const d = groupUI.draft;
  if (el.id === "gp-title") d.name = titleText(el);
  else if (el.id === "gp-notes") d.notes = el.value;
  else if (el.id === "gp-cur") d.currency = el.value;
  else if (el.classList.contains("gp-name")) d.people[+el.dataset.i].name = el.value;
}
function groupAddPerson() {
  const inp = $("#gp-new");
  const name = inp.value.trim();
  if (!name) return;
  const p = { id: uid(), name };
  groupUI.draft.people.push(p);
  const tbody = $("#gp-people");
  if (!tbody) {
    renderModal();
    $("#gp-new")?.focus({ preventScroll: true });
    return;
  }
  const g = groupUI.id && groupById(groupUI.id);
  const row = htmlToEl(groupPersonRowHtml(g, p, groupUI.draft.people.length - 1));
  tbody.appendChild(row);
  animateIn(row);
  inp.value = "";
  inp.focus({ preventScroll: true });
}
function groupClick(e) {
  const el = e.target;
  const del = el.closest(".gp-del");
  if (del) {
    groupUI.draft.people.splice(+del.dataset.i, 1);
    const row = del.closest("tr.gp-row");
    if (!row) return renderModal();
    row.classList.remove("gp-row");
    reindexGroupPeople();
    removeAnimated(row);
    return;
  }
  if (el.closest("#gr-del")) return deleteGroup(groupUI.id);
  if (!el.closest("#gr-save")) return;
  const d = groupUI.draft;
  if (!d.name.trim()) return tell("Give the split a name first.");
  if (d.people.some((p) => !p.name.trim())) return tell("Every person needs a name.");
  if (d.people.length < 2) return tell("A split needs at least one other person.");
  const g = groupUI.id ? groupById(groupUI.id) : { id: uid(), expenses: [], payments: [] };
  Object.assign(g, {
    name: d.name.trim(),
    notes: d.notes,
    currency: d.currency,
    people: d.people.map((p) => ({ id: p.id, name: p.name.trim() })),
    updated: today(),
  });
  if (!groupUI.id) state.groups.push(g);
  ui.reveal = g.id;
  syncGroupTxns(g); // names show up in the linked transactions' titles and notes
  saveState();
  if (!groupUI.id) {
    groupUI = null;
    viewUI = { kind: "group", id: g.id }; // a new split opens on its page, ready for expenses
    return render();
  }
  closeModal();
}
function groupDirty() {
  const d = groupUI.draft;
  const g = groupUI.id && groupById(groupUI.id);
  if (!g) return !!(d.name.trim() || d.notes.trim() || d.people.length > 1);
  return (
    d.name.trim() !== g.name ||
    d.notes !== (g.notes || "") ||
    d.currency !== g.currency ||
    JSON.stringify(d.people) !== JSON.stringify(g.people)
  );
}
