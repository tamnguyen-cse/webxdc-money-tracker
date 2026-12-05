/* ============ HELP SHEET ============
   Opened from Settings → Help as a read-only sheet: a short guide in plain steps, then
   touch tips (phones and tablets only) and the keyboard shortcuts (hidden on phones, which
   have no keyboard — the .touch-only / .kbd-only rules in css/settings.css and css/phone.css). */
const HELP = {
  steps: [
    [
      "Set your currency and accounts",
      "Settings: pick your main currency, then add your accounts (names and currencies only — " +
        "never account numbers) and categories.",
    ],
    [
      "Record a transaction",
      "Transactions → New: choose Expense, Income or Transfer, enter the amount (12.5+8 " +
        "adds up), pick the account and category, then Save. Paid in another currency? Pick it " +
        "and check or type the rate.",
    ],
    [
      "Split a shared bill",
      "Splits → New split: add people and currency, then add expenses (even, by shares or " +
        "exact). Your share lands in Transactions; tap Record on a settle-up line when paid.",
    ],
    [
      "Review your month",
      "Summary: see income, spending, net and savings rate, category bars, 12 months of " +
        "spending, open splits, and tap any calendar day for its transactions.",
    ],
    [
      "Archive and back up",
      "Delete offers Archive to hide old records without losing them. Settings → Make a " +
        "backup saves everything in one file.",
    ],
  ],
  touch: [
    "Swipe the page sideways to switch tabs.",
    "Swipe down on an open card to close it.",
    "Scroll down to hide the top bar; scroll up to bring it back.",
  ],
};
function helpStepsHtml() {
  return (
    '<div class="card"><div class="stat-t">Quick guide</div><ol class="help-steps">' +
    HELP.steps
      .map(([title, text]) => "<li><b>" + esc(title) + "</b><span>" + esc(text) + "</span></li>")
      .join("") +
    "</ol></div>"
  );
}
function helpTouchHtml() {
  return (
    '<div class="card touch-only"><div class="stat-t">On a phone or tablet</div>' +
    '<ul class="about-list">' +
    HELP.touch.map((t) => "<li>" + esc(t) + "</li>").join("") +
    "</ul></div>"
  );
}
function guideHtml() {
  return (
    helpStepsHtml() +
    helpTouchHtml() +
    '<div class="card kbd-only"><div class="stat-t">Keyboard shortcuts</div>' +
    shortcutsHtml() +
    "</div>"
  );
}

/* ============ INFO SHEETS (About, Help) ============
   Read-only dialogs over Settings: a bottom sheet on phones that a swipe down closes (VIEW
   SWIPE), a centred page peek on wider screens. No editing, so nothing to save. */
function infoModalHtml() {
  const about = infoUI === "about";
  return modalWrap({
    crumb: "Settings / " + (about ? "About" : "Help"),
    title: about ? "About" : "Help",
    body: about ? aboutHtml() : guideHtml(),
    size: "sm",
  });
}
function openInfo(name) {
  if (modalOpen()) return;
  infoUI = name;
  renderModal();
}
