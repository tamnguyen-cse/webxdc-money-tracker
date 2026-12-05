/* ============ KEYBOARD SHORTCUTS ============
   Every shortcut clicks the same button a mouse would, so confirms and validation stay in
   one place. Single-letter keys are ignored while typing in a field. ⌘S is left alone on
   purpose: Arc uses it for its sidebar, so saves are ⌘Enter. */
const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
const TAB_KEYS = ["txns", "groups", "summary"]; // number keys 1…n, in tab order; Settings is "," (not a tab)
const SHORTCUTS = [
  ["Anywhere", [
    [TAB_KEYS.length > 1 ? "1 – " + TAB_KEYS.length : "1", "Switch tab"],
    [",", "Settings"],
    ["N", "New transaction or split on the current tab"],
    ["/", "Focus search"],
    ["↑ ↓  or  J K", "Move between rows in a list"],
    ["← →", "Previous / next page of a long list (or month of a calendar)"],
    ["Enter  or  E", "Open the selected row (read-only view)"],
    ["Delete  or  ⌫", "Delete the selected row (asks first)"],
    ["?", "Show this list"],
  ]],
  ["In a dialog", [
    ["E  or  Enter", "In a view: Edit"],
    ["A", "In an archived record's view: Restore"],
    ["X", "In a split: add an expense"],
    [MOD + "Enter", "Save"],
    [MOD + "⌫", "Delete the open item (asks first)"],
    ["Esc", "Cancel — unsaved changes are discarded (asks first)"],
  ]],
];
const SAVE_IDS = ["tx-save", "gr-save", "ex-save"];
const DELETE_IDS = ["tx-del", "gr-del", "ex-del", "view-del"];
const NEW_IDS = { txns: "tx-new", groups: "gr-new" };

function clickFirst(ids) {
  for (const id of ids) {
    const b = document.getElementById(id);
    if (b && !b.disabled) {
      b.click();
      return true;
    }
  }
  return false;
}
function isTyping(el) {
  return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
}
/* The list row a dialog was opened from, so closing it puts keyboard focus back there. */
let returnRow = "";
function rememberRow(row) {
  const attr = [...row.attributes].map((a) => a.name).find((n) => n.startsWith("data-"));
  returnRow = attr ? ".sec.on .rowcard[" + attr + '="' + row.getAttribute(attr) + '"]' : "";
}
function refocusRow() {
  const row = returnRow && document.querySelector(returnRow);
  returnRow = "";
  if (row) row.focus();
}
function moveRow(step) {
  const rows = [...document.querySelectorAll(".sec.on .rowcard")];
  if (!rows.length) return;
  const i = rows.indexOf(document.activeElement);
  const to = i < 0 ? 0 : i + step;
  if (i >= 0 && (to < 0 || to >= rows.length) && pressStep(step, step < 0 ? "last" : "first")) return;
  rows[Math.min(rows.length - 1, Math.max(0, to))].focus();
}
/* Rows without an inline ✕ open their dialog and press its Delete button; if the confirm
   is cancelled the dialog closes again so the list looks as before. */
function deleteRow(row) {
  const inline = row.querySelector(".row-del");
  if (inline) return inline.click();
  row.click();
  clickFirst(DELETE_IDS);
  if (modalOpen()) closeModal();
}
/* E edits; Enter does too unless a button or link in the view has focus (it presses that). */
function isViewEditKey(e) {
  if (e.key === "e" || e.key === "E") return true;
  return e.key === "Enter" && !(e.target.closest && e.target.closest("button, a"));
}
/* A view's single-letter keys apply only while the view itself is on screen — never under an
   editor opened over it, where they are letters being typed. */
const viewShowing = () => !!viewUI && !txnUI && !groupUI && !expUI && !helpUI && !infoUI;
function onDialogKey(e) {
  const mod = e.metaKey || e.ctrlKey;
  if (e.key === "Escape") return cancelModal();
  const view = viewShowing() && !isTyping(e.target);
  if (view && !mod && !e.altKey && isViewEditKey(e)) {
    e.preventDefault();
    clickFirst(["view-edit"]);
    return;
  }
  if (view && !mod && !e.altKey && (e.key === "x" || e.key === "X")) {
    e.preventDefault();
    clickFirst(["view-add-exp"]);
    return;
  }
  // A restores the archived record being viewed (archiving goes through Delete)
  if (view && !mod && !e.altKey && (e.key === "a" || e.key === "A")) {
    e.preventDefault();
    clickFirst(["view-restore"]);
    return;
  }
  if (mod && e.key === "Enter") {
    e.preventDefault();
    clickFirst(SAVE_IDS);
  } else if (mod && (e.key === "Backspace" || e.key === "Delete") && !isTyping(e.target)) {
    e.preventDefault();
    clickFirst(DELETE_IDS);
  }
}
function onPageKey(e) {
  // row keys act on the focused row itself, not on a button or link inside it
  const row = e.target.classList && e.target.classList.contains("rowcard") ? e.target : null;
  const k = e.key;
  const n = +k;
  if (n >= 1 && n <= TAB_KEYS.length) {
    ui.tab = TAB_KEYS[n - 1];
    render();
  } else if (k === ",") openSettings();
  else if (k === "n" || k === "N") clickFirst([NEW_IDS[ui.tab]]);
  else if (k === "/" && $("#tab-tools input.q")) $("#tab-tools input.q").focus();
  else if (k === "?") openHelp();
  else if (k === "ArrowDown" || k === "j") moveRow(1);
  else if (k === "ArrowUp" || k === "k") moveRow(-1);
  else if (k === "ArrowLeft" || k === "ArrowRight") {
    if (!pressStep(k === "ArrowLeft" ? -1 : 1, row ? "first" : "")) return;
  }
  else if (row && (k === "Enter" || k === "e")) {
    rememberRow(row);
    row.click();
  } else if (row && (k === "Delete" || k === "Backspace")) {
    rememberRow(row);
    deleteRow(row);
  } else return;
  e.preventDefault();
}
function onShortcut(e) {
  if (e.defaultPrevented || e.isComposing) return;
  if (askUI) return onAskKey(e);
  if (openChoicePick()) return onChoiceMenuKey(e);
  if (modalOpen()) return onDialogKey(e);
  if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
  onPageKey(e);
}
function openHelp() {
  helpUI = true;
  renderModal();
}
function helpModalHtml() {
  return modalWrap({ crumb: "Keyboard shortcuts", body: shortcutsHtml(), size: "sm" });
}
function shortcutsHtml() {
  let h = "";
  SHORTCUTS.forEach(([group, rows]) => {
    h += '<div class="kbd-group">' + esc(group) + '</div><table class="kbd-table"><tbody>';
    rows.forEach(([keys, what]) => {
      h += "<tr><td><kbd>" + esc(keys) + "</kbd></td><td>" + esc(what) + "</td></tr>";
    });
    h += "</tbody></table>";
  });
  return h;
}
/* Tooltips name the shortcut on the buttons it presses. */
function shortcutTitles() {
  const set = (id, t) => {
    const b = document.getElementById(id);
    if (b) b.title = t;
  };
  SAVE_IDS.forEach((id) => set(id, "Save (" + MOD + "Enter)"));
  DELETE_IDS.forEach((id) => set(id, "Delete (" + MOD + "⌫)"));
  Object.values(NEW_IDS).forEach((id) => set(id, "New (N)"));
}
