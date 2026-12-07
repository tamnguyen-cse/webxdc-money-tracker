/* ============================================================
   Money Tracker — app logic
   Template: sync-app-style 2026-12-07.7 (upgrades: the skill's references/changelog.md)
   Code: one file per section in js/, loaded by index.html in order; this file keeps the
   header and init().
   Data model (localStorage key LS in js/helpers.js, seeded from data/seed.js):
     transactions: [Txn]
     Txn:   { id, name, kind, amount, cur, date, category, account, notes, updated,
              orig?, split?, archived?, expr? }
            kind: "expense" | "income" | "transfer". amount is always positive, in `cur` (the
            account's currency when saved); kind gives the direction. `orig` ({ cur, amount,
            rate }): the amount as entered in another currency and the rate used — see CURRENCY. Transfers (moving money between your own accounts, a split
            settle-up) never count as income or spending.
            `split` ({ group, expense } or { group, payment }): written by a split — your share
            of a shared bill, or a settle-up payment you made or got. Edited only through it.
     groups: [Group]   — shared bills, split the way Halvsies does it
     Group: { id, name, notes, currency, people: [{ id, name }], expenses: [Exp],
              payments: [Pay], updated, archived? } — amounts in `currency`
            Person id "me" is you, in every group.
     Exp:   { id, title, amount, date, payer, category, mode, parts, notes, orig?, expr? }
            mode "even": parts[person] 1 = in, 0 = out · "shares": weights (2 = covers two)
            · "exact": amount per person in the split's currency, summing to amount.
     Pay:   { id, date, from, to, amount } — a settle-up payment between two people.
     settings: { currency, categories: [{ name, color }], accounts: [{ name, color, currency }] }
            — edited on Settings. `currency` is the main one (Summary, totals, defaults).
   `expr` ({ amount: "12+8" }): formula text behind a number — see FORMULA INPUT.
   `archived` (ISO date): retired, not deleted — see ARCHIVE below.
   ============================================================ */
/* ============ INIT ============ */
function init() {
  loadState();
  ui.cols = loadCols();
  document.querySelectorAll(".tab").forEach((b) =>
    b.addEventListener("click", () => {
      if (modalOpen()) return; // a dialog is modal: tabs stay put until it closes
      ui.tab = b.dataset.t;
      render();
    }),
  );
  document.addEventListener("keydown", onShortcut);
  $("#kbd-help").addEventListener("click", openHelp);
  bindCalc();
  bindTools();
  bindPagers();
  bindCalendars();
  bindLists();
  bindSummary();
  bindFx();
  bindSettings();
  bindModal();
  bindChoicePicks();
  bindKeyboardReset();
  bindBarScroll();
  bindTitleBar();
  bindSwipe();
  bindViewSwipe();
  render();
}
init();
