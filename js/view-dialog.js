/* ============ VIEW DIALOG — read-only page for a row ============
   Clicking a row opens this first, laid out for reading; Edit and Delete live in its bar
   (Delete offers Archive), Restore and Delete forever for an archived record (read-only). */
function openView(kind, id) {
  viewUI = { kind, id };
  renderModal();
}
/* One property row: grey icon + label on the left, a value (view) or a control (editor). */
function prop(label, value, icon) {
  return (
    '<div class="prop"><div class="prop-k">' +
    (icon ? "<i>" + icon + "</i>" : "") +
    label +
    '</div><div class="prop-v">' +
    (value || '<span class="hint">Empty</span>') +
    "</div></div>"
  );
}
function archivedBanner(x) {
  return x.archived
    ? '<div class="card banner"><span class="pill tag-gray">Archived ' + esc(x.archived) + "</span>" +
        '<span class="hint">Hidden from lists and new use. Restore it to edit or use it again.</span></div>'
    : "";
}
function viewBar(x) {
  return x.archived
    ? '<button class="btn ghost danger" id="view-del">Delete forever</button>' +
        '<button class="btn primary" id="view-restore" title="Restore (A)">Restore</button>'
    : '<button class="btn ghost" id="view-edit" title="Edit (E)">Edit</button>' +
        '<button class="btn ghost danger" id="view-del">Delete</button>';
}
function viewModalHtml() {
  const html = viewUI.kind === "group" ? groupViewHtml() : txnViewHtml();
  if (!html) viewUI = null;
  return html;
}
function txnViewHtml() {
  const t = txnById(viewUI.id);
  if (!t) return "";
  const g = t.split && groupById(t.split.group);
  const h =
    archivedBanner(t) +
    (t.split
      ? '<div class="card banner"><span class="pill tag-gray">From a split</span><span class="hint">' +
        "Written by the split “" + esc(g ? g.name : "removed group") +
        "”. Change it there and this follows.</span></div>"
      : "") +
    '<div class="props">' +
    prop("Type", kindPill(t.kind), "▾") +
    prop(
      "Amount",
      '<b class="amt-' + esc(t.kind) + '">' + signed(t) + "</b>" +
        (t.orig ? '<div class="hint">' + esc(origLine(t, t.cur)) + "</div>" : ""),
      "¤",
    ) +
    prop("Date", esc(t.date), "◷") +
    prop("Category", catPill(t.category), "▾") +
    prop("Account", accPill(t.account), "▾") +
    prop("Updated", esc(t.updated), "◷") +
    "</div>" +
    (t.notes ? '<h3 class="view-h">Notes</h3><div class="view-p">' + esc(t.notes) + "</div>" : "");
  const bar = t.split
    ? g
      ? '<button class="btn ghost" id="view-open-split">Open split</button>'
      : ""
    : viewBar(t);
  return modalWrap({
    crumb: "Transactions" + (t.archived ? " / Archive" : ""),
    title: t.name,
    body: h,
    bar,
  });
}
function viewClick(e) {
  const { kind, id } = viewUI;
  const el = e.target;
  if (kind === "group") return groupViewClick(e);
  const t = txnById(id);
  if (el.closest("#view-open-split")) {
    viewUI = { kind: "group", id: t.split.group };
    renderModal();
  } else if (el.closest("#view-edit")) {
    viewUI = null;
    editFromView = { kind, id };
    openTxn(id);
  } else if (el.closest("#view-restore")) setArchived(t, false);
  else if (el.closest("#view-del")) deleteTxn(id);
}
