/* ============ ABOUT SHEET ============
   Opened from Settings → About (the app's row) as a read-only sheet: who the app is for,
   how its data is kept, what changed in each version, and a few details for support. Add a
   CHANGES entry (newest first) for every build you hand out — the top one is the version
   shown everywhere. */
const ABOUT = {
  summary: "Track your income, expenses and shared bills across accounts and currencies.",
  features: [
    "Transactions: log expenses, income and transfers — type 12.5+8 and it adds up — with " +
      "categories, accounts and ten currencies.",
    "Splits: share bills with people (even, by shares or exact amounts), see live balances, " +
      "and settle up in the fewest payments; your share lands in Transactions automatically.",
    "Summary: monthly income, spending, net and share saved, spending by category, a " +
      "12-month chart, a calendar of transactions by day, and open splits.",
    "Archive transactions and splits you no longer need, and bring them back any time.",
    "Settings: pick your main currency, refresh exchange rates, and edit categories and accounts.",
  ],
};
/* Versions were numbered on 2026-11-22, from the milestones in README.md's Decisions table. */
const CHANGES = [
  {
    v: "1.3.0",
    date: "2026-12-05",
    what:
      "Floating Prism top bar and frosted-glass bottom dock on phones and tablets, compact " +
      "scroll-down mode, and Theme (OS / Light / Dark) moved into Settings → Appearance.",
  },
  {
    v: "1.2.0",
    date: "2026-11-22",
    what:
      "Runs as a Delta Chat mini app: data stays on the device, with backup, restore and " +
      "erase in Settings, plus About and Help pages. Paged lists (10 lines a page), a Summary " +
      "calendar of transactions by day, swipe-down to close views on phones, auto-hiding bars " +
      "on tablets, and a slim landscape tab bar.",
  },
  {
    v: "1.1.0",
    date: "2026-11-21",
    what:
      "Ten currencies (BIS top 9 + VND): per-account and per-split currencies, on-save " +
      "conversion with editable rates kept on the record, 12-hour cached rates, and a " +
      "currency switcher in Summary.",
  },
  {
    v: "1.0.0",
    date: "2026-11-21",
    what:
      "First version: Transactions, Halvsies-style Splits with fewest-payments settle-up, " +
      "Summary, and Settings for categories and accounts.",
  },
];
const APP_VERSION = CHANGES[0].v;
function runsIn() {
  return window.webxdc ? "Delta Chat (mini app)" : "Web browser";
}
function aboutHeroHtml() {
  return (
    '<div class="card about-hero"><img class="about-app" src="icon.png" alt="">' +
    '<h2 class="about-name">Money Tracker</h2>' +
    '<p class="about-ver">Version ' +
    esc(APP_VERSION) +
    " · updated " +
    esc(CHANGES[0].date) +
    "</p>" +
    '<p class="about-sum">' +
    esc(ABOUT.summary) +
    "</p></div>"
  );
}
function aboutFeaturesHtml() {
  return (
    '<div class="card"><div class="stat-t">What it does</div><ul class="about-list">' +
    ABOUT.features.map((f) => "<li>" + esc(f) + "</li>").join("") +
    "</ul></div>"
  );
}
function aboutDataHtml() {
  return (
    '<div class="stat-t set-group">Your data</div><div class="card set-list">' +
    setRow({
      icon: "saved",
      title: "Stays on this device",
      sub: "Nothing is uploaded. Erasing the app or this device's storage deletes it.",
    }) +
    setRow({
      icon: "offline",
      title: "Works offline",
      sub:
        "Everything works without internet; in a browser it only fetches public exchange " +
        "rates when online (in Delta Chat, type the rate).",
    }) +
    setRow({
      icon: "backup",
      title: "Back up to keep a copy",
      sub: "Settings → Make a backup saves everything in one file you can restore later.",
    }) +
    "</div>"
  );
}
function aboutChangesHtml() {
  return (
    '<div class="card"><div class="stat-t">What\'s new</div><ul class="about-changes">' +
    CHANGES.map(
      (c) =>
        '<li><span class="pill tag-purple">' +
        esc(c.v) +
        '</span><span class="about-date">' +
        esc(c.date) +
        '</span><p class="about-what">' +
        esc(c.what) +
        "</p></li>",
    ).join("") +
    "</ul></div>"
  );
}
function aboutDetailsHtml() {
  let size = "unavailable";
  try {
    size = fmtSize(storageUse().app);
  } catch (e) {
    console.warn("Storage size unavailable:", e);
  }
  return (
    '<div class="card"><div class="stat-t">Details</div><div class="props about-props">' +
    prop("Version", esc(APP_VERSION), "#") +
    prop("Updated", esc(CHANGES[0].date), "◷") +
    prop("Runs in", esc(runsIn()), "▢") +
    prop(
      "Saved data",
      esc(size) +
        " · " +
        plural(state.transactions.length, "transaction") +
        " · " +
        plural(state.groups.length, "split"),
      "≡",
    ) +
    prop("Storage key", "<code>" + esc(LS) + "</code>", "⚿") +
    "</div></div>"
  );
}
function aboutHtml() {
  return (
    aboutHeroHtml() + aboutFeaturesHtml() + aboutDataHtml() + aboutChangesHtml() + aboutDetailsHtml()
  );
}
