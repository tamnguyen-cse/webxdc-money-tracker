/* Toolbar controls live in #tab-tools (see setTools), outside the sections. */
const TOOL_FILTERS = {
  "f-kind": "kind",
  "f-cat": "cat",
  "f-month": "month",
  "sm-month": "sumMonth",
  "sm-cur": "sumCur",
};
function bindTools() {
  $("#tab-tools").addEventListener("change", (e) => {
    const id = e.target.id;
    if (id === "cols") chooseCols(e.target.value);
    else if (id === "shelf") chooseShelf(e.target.value);
    else if (TOOL_FILTERS[id]) {
      ui[TOOL_FILTERS[id]] = e.target.value;
      resetPage(ui.tab);
      // the Summary calendar follows the month picked above it
      if (id === "sm-month") ui.cal.summary = { month: e.target.value, day: null };
      render();
    }
  });
  $("#tab-tools").addEventListener("click", (e) => {
    if (e.target.closest("#tx-new")) openTxn(null);
    else if (e.target.closest("#gr-new")) openGroup(null);
  });
  // search: update only the list so #q stays mounted and keeps focus/selection
  $("#tab-tools").addEventListener("input", (e) => {
    if (e.target.id !== "q") return;
    ui.q = e.target.value;
    resetPage(ui.tab);
    if (ui.tab === "txns") renderTxnsList();
    else if (ui.tab === "groups") renderGroupsList();
  });
}
function bindLists() {
  $("#sec-txns").addEventListener("click", (e) => {
    const del = e.target.closest(".row-del");
    if (del) return deleteTxn(del.dataset.tx);
    const row = e.target.closest("[data-tx]");
    if (row) openView("txn", row.dataset.tx);
  });
  $("#sec-groups").addEventListener("click", (e) => {
    const del = e.target.closest(".row-del");
    if (del) return deleteGroup(del.dataset.gr);
    const row = e.target.closest("[data-gr]");
    if (row) openView("group", row.dataset.gr);
  });
}
