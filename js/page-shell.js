/* ============ PAGE SHELL: render dispatch + dialogs ============ */
let modalEl = null;
function modalRoot() {
  if (!modalEl) {
    modalEl = document.createElement("div");
    modalEl.id = "modal-root";
    document.body.appendChild(modalEl);
  }
  return modalEl;
}
function closeModal() {
  // an editor goes back to the view it came from (an expense to its split), unless that
  // record was deleted meanwhile
  let back = (txnUI || groupUI) && editFromView;
  if (expUI) back = { kind: "group", id: expUI.group };
  txnUI = null;
  groupUI = null;
  expUI = null;
  helpUI = false;
  infoUI = "";
  viewUI = null;
  editFromView = null;
  const exists = back && (back.kind === "group" ? groupById(back.id) : txnById(back.id));
  if (exists) {
    viewUI = back;
    render();
    return;
  }
  render();
  refocusRow();
}
/* Unsaved edits in the open editor (views and the shortcut list have none). */
function editorDirty() {
  if (txnUI) return txnDirty();
  if (groupUI) return groupDirty();
  if (expUI) return expenseDirty();
  return false;
}
/* Esc, ✕ and the backdrop cancel: unsaved edits are dropped, after asking. */
async function cancelModal() {
  if (editorDirty() && !(await ask("Discard unsaved changes?", "Discard", true))) return;
  closeModal();
}
const PAGES = {
  txns: "Transactions",
  groups: "Splits",
  summary: "Summary",
  settings: "Settings",
};
/* Each tab's heading tile has its own colour: a tag colour class, so both themes are covered.
   Give a new tab a colour no other tab uses. */
const PAGE_TINT = { txns: "blue", groups: "orange", summary: "green", settings: "gray" };
/* The line under the page title: a short live summary of the tab (counts, latest date…). */
function pageSummary() {
  if (ui.tab === "txns") {
    const n = live(state.transactions).length;
    const cur = mainCur();
    const t = monthTotals(today().slice(0, 7), cur);
    return (
      plural(n, "transaction") + " · this month in " + moneyMinor(t.income, cur) + ", out " +
      moneyMinor(t.expense, cur)
    );
  }
  if (ui.tab === "groups") {
    const list = live(state.groups);
    const cur = mainCur();
    const mine = list.map((g) => convertMinor(balances(g)[ME] || 0, g.currency, cur));
    const net = sum(mine.filter((c) => !isNaN(c)));
    const fmt = (c) => moneyMinor(c, cur);
    const where = net > 0 ? "owed to you " + fmt(net) : net < 0 ? "you owe " + fmt(-net) : "all settled";
    return list.length ? plural(list.length, "split") + " · " + where : "Share bills with people";
  }
  if (ui.tab === "summary") return "Income, spending and savings per month";
  return "Appearance, currency, categories, accounts, data on this device, about";
}
/* The active tab's toolbar sits in the tab bar: inline when it fits, wrapped below when not. */
function setTools(html) {
  $("#tab-tools").innerHTML = html;
}
let shownTab = "";
function render() {
  if (ui.tab !== shownTab) {
    shownTab = ui.tab;
    $(".hdr")?.classList.remove("bar-hide");
    $(".tabs")?.classList.remove("bar-compact");
    lastWinY = Math.max(0, window.scrollY);
  }
  const title = PAGES[ui.tab] || PAGES.txns;
  // the page heading shows the same line icon as the active tab (Settings: the gear's)
  const tabIcon = document.querySelector(
    ui.tab === "settings" ? "#settings-btn svg" : '.tab[data-t="' + ui.tab + '"] .tab-ic svg',
  );
  $("#settings-btn").classList.toggle("on", ui.tab === "settings");
  $("#page-icon").replaceChildren(tabIcon.cloneNode(true));
  $("#page-icon").className = "page-icon tag-" + (PAGE_TINT[ui.tab] || "gray");
  $("#page-title").textContent = title;
  $("#page-sub").textContent = pageSummary();
  document
    .querySelectorAll(".tab")
    .forEach((b) => b.classList.toggle("on", b.dataset.t === ui.tab));
  placeTabIndicator();
  document
    .querySelectorAll(".sec")
    .forEach((s) => s.classList.toggle("on", s.id === "sec-" + ui.tab));
  setTools("");
  if (ui.tab === "txns") renderTxns();
  else if (ui.tab === "groups") renderGroups();
  else if (ui.tab === "summary") renderSummary();
  else renderSettings();
  renderModal();
}
/* Which dialog is showing — re-rendering the same one keeps its scroll and focused field. */
function modalKey() {
  if (txnUI) return "txn:" + txnUI.id;
  if (groupUI) return "group:" + groupUI.id;
  if (expUI) return "exp:" + expUI.group + ":" + expUI.id;
  if (viewUI) return "view:" + viewUI.kind + ":" + viewUI.id;
  if (infoUI) return "info:" + infoUI;
  return helpUI ? "help" : "";
}
let shownModal = "";
function focusedFieldSelector(root) {
  const el = document.activeElement;
  if (!el || !root.contains(el)) return "";
  if (el.id) return "#" + el.id;
  const cls = el.classList[0];
  if (!cls) return "";
  const ds = Object.keys(el.dataset);
  return "." + cls + ds.map((k) => "[data-" + k + '="' + el.dataset[k] + '"]').join("");
}
/* Keep .modal-bg and .modal mounted while a dialog is open so updates never replay the
   sheet-up / pop-in / fade-in entrance animation. Only opening from closed mounts fresh. */
function mountModal(root, html, same, barHide) {
  if (!html) {
    root.innerHTML = "";
    return;
  }
  const existing = root.querySelector(".modal");
  if (!existing) {
    root.innerHTML = html;
    return;
  }
  const tmp = document.createElement("template");
  tmp.innerHTML = html;
  const next = tmp.content.querySelector(".modal");
  if (!next) {
    root.innerHTML = html;
    return;
  }
  existing.className = next.className;
  existing.setAttribute("aria-label", next.getAttribute("aria-label") || "");
  const oldBar = existing.querySelector(".modal-bar");
  const newBar = next.querySelector(".modal-bar");
  const oldBody = existing.querySelector(".modal-body");
  const newBody = next.querySelector(".modal-body");
  if (oldBar && newBar) {
    oldBar.className = newBar.className;
    if (same && barHide) oldBar.classList.add("bar-hide");
    oldBar.replaceChildren(...newBar.childNodes);
  }
  if (oldBody && newBody) {
    oldBody.replaceChildren(...newBody.childNodes);
    if (!same) oldBody.scrollTop = 0;
  } else {
    existing.replaceChildren(...next.childNodes);
  }
}
function renderModal() {
  syncBackButton();
  const root = modalRoot();
  const key = modalKey();
  const same = key && key === shownModal;
  const body = root.querySelector(".modal-body");
  const scroll = same && body ? body.scrollTop : 0;
  const barHide = same && !!root.querySelector(".modal-bar.bar-hide");
  const focusSel = same ? focusedFieldSelector(root) : "";
  let html = "";
  if (txnUI) html = txnModalHtml();
  else if (groupUI) html = groupModalHtml();
  else if (expUI) html = expenseModalHtml();
  else if (viewUI) html = viewModalHtml();
  else if (helpUI) html = helpModalHtml();
  else if (infoUI) html = infoModalHtml();
  mountModal(root, html, same, barHide);
  shownModal = html ? modalKey() : "";
  lastModalY = same ? scroll : 0;
  if (same) {
    const nb = root.querySelector(".modal-body");
    if (nb) nb.scrollTop = scroll;
    const f = focusSel && root.querySelector(focusSel);
    if (f) f.focus({ preventScroll: true });
  }
  paintSplit();
  syncModalTopPad(root);
  setBgInert(modalOpen());
  shortcutTitles();
}
/* On phones and tablets (.modal-bar is absolute), keep .modal-body's top padding below a wrapped bar. */
function syncModalTopPad(root) {
  const bar = root.querySelector(".modal-bar");
  const body = root.querySelector(".modal-body");
  if (!bar || !body) return;
  const compact = window.matchMedia("(max-width: 1024px), (hover: none) and (pointer: coarse)").matches;
  if (!compact) {
    body.style.paddingTop = "";
    return;
  }
  const phone = window.matchMedia("(max-width: 760px)").matches;
  const base = phone ? 56 : 60;
  const gap = phone ? 12 : body.closest(".modal.sm") ? 16 : 24;
  body.style.paddingTop = bar.offsetHeight > base ? bar.offsetHeight + gap + "px" : "";
}
/* While a dialog is open the page behind it is inert: no clicks, no tab focus. */
function setBgInert(on) {
  on = on || !!askUI; // the ask dialog can outlive the dialog that opened it
  // the page behind stays put, so the sheet's body is the only thing that scrolls
  document.documentElement.classList.toggle("modal-open", on);
  [".hdr", ".main"].forEach((sel) => {
    const el = document.querySelector(sel);
    if (!el) return;
    if (on) el.setAttribute("inert", "");
    else el.removeAttribute("inert");
  });
}
/* Notion page peek: a bar with the breadcrumb on the left and the actions + ✕ on the right,
   then the page itself (big title + body) scrolling under it.
   opts: { crumb, title, body, bar (action buttons html), size,
           titleId — makes the title the record's editable name field,
           placeholder — shown while an editable title is empty }
   size: "" = wide page peek (a record's view and editor), "sm" = 560 px helper dialog
   (shortcuts, a quick add). Phones show both full-screen. */
function titleHtml(opts) {
  if (opts.titleId)
    return (
      '<h1 class="modal-title" id="' +
      opts.titleId +
      '" contenteditable="plaintext-only" spellcheck="false" title="Click to rename"' +
      ' data-placeholder="' +
      esc(opts.placeholder || "Untitled") +
      '">' +
      esc(opts.title) +
      "</h1>"
    );
  return opts.title ? '<h1 class="modal-title">' + esc(opts.title) + "</h1>" : "";
}
/* Text of an editable title: one line, spaces collapsed. */
function titleText(el) {
  return el.textContent.replace(/\s+/g, " ");
}
function modalWrap(opts) {
  return (
    '<div class="modal-bg" data-close-bg="1"><div class="modal' +
    (opts.size ? " " + opts.size : "") +
    '" role="dialog" aria-modal="true" aria-label="' +
    esc(opts.title || opts.crumb) +
    '">' +
    '<div class="modal-bar' +
    (opts.extra ? " has-extra" : "") +
    '"><span class="modal-crumb">' +
    esc(opts.crumb) +
    "</span>" +
    (opts.extra ? '<div class="bar-actions bar-extra">' + opts.extra + "</div>" : "") +
    '<div class="bar-actions">' +
    (opts.bar || "") +
    '<button class="iconbtn" data-close="1" title="Close (Esc)" aria-label="Close">✕</button>' +
    "</div></div>" +
    '<div class="modal-body">' +
    titleHtml(opts) +
    opts.body +
    "</div></div></div>"
  );
}
