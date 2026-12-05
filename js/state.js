const SEED =
  window.MT_SEED && Array.isArray(window.MT_SEED.transactions)
    ? window.MT_SEED
    : { transactions: [], groups: [] };

/* ============ STATE + MIGRATIONS ============
   Every path that brings in outside data (first load, Restore a backup) goes through
   upgrade(). Add one migrateX() per data-model change, each guarded by its own
   version flag (`s._xV`) so it runs exactly once, and chain it here. */
let state;
const ME = "me";
const arr = (v) => (Array.isArray(v) ? v : []);
function cleanList(list) {
  return arr(list)
    .filter((t) => t && String(t.name || "").trim())
    .map((t) =>
      Object.assign(
        { name: String(t.name).trim(), color: colourOf(t.color) },
        isCur(t.currency) ? { currency: t.currency } : {},
      ),
    );
}
function normalize(s) {
  s.transactions = arr(s.transactions);
  s.groups = arr(s.groups);
  delete s._synced; // stamp of the data/seed.js file sync, removed 2026-11-22
  s.groups.forEach((g) => {
    g.people = arr(g.people);
    if (!g.people.some((p) => p.id === ME)) g.people.unshift({ id: ME, name: "You" });
    g.expenses = arr(g.expenses);
    g.payments = arr(g.payments);
  });
  s.settings = s.settings && typeof s.settings === "object" ? s.settings : {};
  s.settings.categories = cleanList(s.settings.categories);
  s.settings.accounts = cleanList(s.settings.accounts);
  if (!isCur(s.settings.currency)) s.settings.currency = "EUR";
  s.transactions.forEach((t) => {
    if (!isCur(t.cur)) t.cur = s.settings.currency;
  });
  s.groups.forEach((g) => {
    if (!isCur(g.currency)) g.currency = s.settings.currency;
  });
  return s;
}
/* The Category and Account values live in state.settings, where the Settings page edits
   them. New data gets the defaults once; after that an emptied list stays empty. */
function migrateSettings(s) {
  if (s._settingsV) return s;
  s.settings = s.settings && typeof s.settings === "object" ? s.settings : {};
  const seed = (list) => list.map(([name, color]) => ({ name, color }));
  if (!Array.isArray(s.settings.categories)) s.settings.categories = seed(DEFAULT_CATEGORIES);
  if (!Array.isArray(s.settings.accounts))
    s.settings.accounts = seed(DEFAULT_ACCOUNTS).map((a) => Object.assign(a, { currency: "EUR" }));
  s._settingsV = 1;
  return s;
}
/* 2026-11-21: amounts carry a currency. Everything entered before was in euro, so the main
   currency, every account, transaction and split start in EUR. Marked by _curV. */
function migrateCurrency(s) {
  if (s._curV) return s;
  s.settings.currency = isCur(s.settings.currency) ? s.settings.currency : "EUR";
  s.settings.accounts.forEach((a) => {
    if (!isCur(a.currency)) a.currency = "EUR";
  });
  arr(s.transactions).forEach((t) => {
    if (!isCur(t.cur)) t.cur = "EUR";
  });
  arr(s.groups).forEach((g) => {
    if (!isCur(g.currency)) g.currency = "EUR";
  });
  s._curV = 1;
  return s;
}
function upgrade(s) {
  return normalize(migrateCurrency(migrateSettings(s || { transactions: [], groups: [] })));
}
function loadState() {
  let s = null;
  try {
    s = JSON.parse(localStorage.getItem(LS));
  } catch (e) {
    console.warn("Stored data unreadable, starting from data/seed.js:", e);
  }
  const local = s && Array.isArray(s.transactions) ? s : null;
  state = upgrade(clone(local || SEED));
}
function saveState() {
  localStorage.setItem(LS, JSON.stringify(state));
}
const txnById = (id) => state.transactions.find((x) => x.id === id);
const groupById = (id) => state.groups.find((x) => x.id === id);

/* ---- ui state: one object per dialog, null when closed ---- */
const ui = {
  tab: "txns",
  q: "",
  cols: "", // gallery layout, set by loadCols()
  shelf: {}, // tab → true while its Archive shows
  kind: "", // Transactions filters
  cat: "",
  month: "",
  sumMonth: "", // Summary month; "" = the newest with data
  sumCur: "", // Summary currency; "" = the main currency
  page: {}, // tab → index of the first record on its page (PAGINATION)
  pageCols: {}, // tab → its grid's column count, for the page size
  reveal: "", // id of a just-saved record: paginate turns to its page
  cal: {}, // calendar key → { month, day } (HISTORY CALENDAR)
};
let txnUI = null; // { id|null, draft }
let groupUI = null; // { id|null, draft:{ name, notes, people } }
let expUI = null; // { group, id|null, draft } — opened from a group's view, returns to it
let helpUI = false; // keyboard-shortcut reference dialog
let infoUI = ""; // "about" | "help": the read-only sheets opened from Settings
let viewUI = null; // { kind: "txn"|"group", id } — read-only view, opened before any editor
let editFromView = null; // the view an editor was opened from; closing the editor returns there
function modalOpen() {
  return !!(txnUI || groupUI || expUI || helpUI || viewUI || infoUI);
}

/* Pill values and their tag colours (.tag-<colour> in css/pills.css). The live lists are
   state.settings.categories / .accounts, edited on the Settings page; these are the
   defaults a new app starts with. Grocery detail stays in wise-cart — here it is one
   "Groceries" line per shop. */
const DEFAULT_CATEGORIES = [
  ["Groceries", "green"],
  ["Housing", "brown"],
  ["Bills", "yellow"],
  ["Transport", "blue"],
  ["Eating out", "orange"],
  ["Shopping", "pink"],
  ["Health", "red"],
  ["Fun", "purple"],
  ["Shared", "gray"],
  ["Salary", "green"],
  ["TNG Tech draw", "blue"],
  ["Other income", "cyan"],
];
const DEFAULT_ACCOUNTS = [
  ["Main account", "blue"],
  ["Savings", "green"],
  ["Cash", "yellow"],
  ["Card", "purple"],
];
const KINDS = [
  ["expense", "Expense", "red"],
  ["income", "Income", "green"],
  ["transfer", "Transfer", "gray"],
];
const kindName = (k) => (KINDS.find((x) => x[0] === k) || KINDS[0])[1];
const kindColour = (k) => (KINDS.find((x) => x[0] === k) || KINDS[0])[2];
const names = (key) => state.settings[key].map((t) => t.name);
const colourIn = (key, name) =>
  (state.settings[key].find((t) => t.name === name) || {}).color || "gray";
function pill(text, colour) {
  return text ? '<span class="pill tag-' + colour + '">' + esc(text) + "</span>" : "";
}
const catPill = (c) => pill(c, colourIn("categories", c));
const accPill = (a) => pill(a, colourIn("accounts", a));
const kindPill = (k) => pill(kindName(k), kindColour(k));
/* A picker over a settings list; a value removed in Settings stays selectable on the
   records that still carry it. "" is offered as "None". */
function listPicker(key, settingsKey, value) {
  const values = [...new Set([...names(settingsKey), value].filter(Boolean))];
  const choices = [{ value: "", html: '<span class="hint">None</span>' }].concat(
    values.map((v) => ({ value: v, html: pill(v, colourIn(settingsKey, v)) })),
  );
  return choicePicker(key, value || "", choices);
}
