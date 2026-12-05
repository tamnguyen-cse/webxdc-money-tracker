/* ============ MODAL ROOT BINDINGS ============ */
function bindModal() {
  const root = modalRoot();
  root.addEventListener("click", (e) => {
    if ((e.target.dataset && e.target.dataset.closeBg) || e.target.closest("[data-close]")) {
      cancelModal();
      return;
    }
    if (txnUI) txnClick(e);
    else if (groupUI) groupClick(e);
    else if (expUI) expenseClick(e);
    else if (viewUI) viewClick(e);
  });
  root.addEventListener("input", (e) => {
    if (txnUI) txnInput(e);
    else if (groupUI) groupInput(e);
    else if (expUI) expenseInput(e);
  });
  root.addEventListener("choicechange", (e) => {
    const { key, value } = e.detail;
    if (txnUI) txnChoice(key, value);
    else if (expUI) expenseChoice(key, value);
  });
  root.addEventListener("submit", (e) => {
    if (e.target.id !== "gp-add" || !groupUI) return;
    e.preventDefault();
    groupAddPerson();
  });
  root.addEventListener("keydown", (e) => {
    // an editable title is one line: Enter leaves it instead of adding a line break
    const inTitle = e.target.classList.contains("modal-title");
    if (inTitle && e.key === "Enter" && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      e.target.blur();
    }
  });
}
