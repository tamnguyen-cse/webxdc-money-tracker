/* ============ SETTINGS PAGE ============
   Opened from the gear in the top bar (or ","), not a tab: currency and exchange rates,
   the app's editable value lists (Categories and Accounts: add, remove, colour), then the
   Data and About lists. Settings changes apply at once, like the theme — no Save. A new
   editable list gets its own card like listCardHtml() and its own key in state.settings. */
const LISTS = {
  categories: {
    title: "Categories",
    one: "category",
    hint: "The Category pill on transactions and split expenses, and the Summary breakdown.",
    used: (name) =>
      state.transactions.filter((t) => t.category === name).length +
      sum(state.groups.map((g) => g.expenses.filter((e) => e.category === name).length)),
  },
  accounts: {
    title: "Accounts",
    one: "account",
    hint: "Where money sits: names only — never an account number here. Each keeps its money in " +
      "one currency; a transaction in another is converted into it. Changing it applies to new " +
      "transactions only. The first account is the default for new transactions and for what a " +
      "split writes.",
    used: (name) => state.transactions.filter((t) => t.account === name).length,
  },
};
function listRowHtml(key, t, i) {
  const swatches = COLOURS.map(
    (c) =>
      '<button type="button" class="swatch tag-' + c + (c === t.color ? " on" : "") +
      '" data-list="' + key + '" data-list-i="' + i + '" data-list-colour="' + c +
      '" title="' + c + '" aria-label="' + esc(t.name) + ": " + c +
      '" aria-pressed="' + (c === t.color) + '"></button>',
  ).join("");
  return (
    '<li class="opt-row"><span class="opt-name">' + pill(t.name, t.color) +
    '</span><span class="swatches" role="group" aria-label="' + esc(t.name) + ' colour">' +
    swatches +
    "</span>" +
    (key === "accounts"
      ? '<select class="acc-cur" data-list-i="' + i + '" aria-label="' + esc(t.name) +
        ' currency" title="Currency of ' + esc(t.name) + '">' +
        CUR_CODES.map(
          (c) => '<option value="' + c + '"' + (c === (t.currency || mainCur()) ? " selected" : "") + ">" + c + "</option>",
        ).join("") +
        "</select>"
      : "") +
    '<button type="button" class="iconbtn opt-del" data-list="' + key +
    '" data-list-del="' + i + '" title="Remove ' + esc(t.name) + '" aria-label="Remove ' +
    esc(t.name) + '">✕</button></li>'
  );
}
function listCardHtml(key) {
  const meta = LISTS[key];
  const list = state.settings[key];
  const rows = list.map((t, i) => listRowHtml(key, t, i)).join("");
  return (
    '<div class="card" data-list-card="' + key + '"><div class="stat-t">' + meta.title +
    ' <span class="opt-count">' + list.length + '</span></div><p class="hint">' + meta.hint +
    " Removing one keeps it on records that already use it.</p>" +
    '<ul class="opt-list">' + rows + "</ul>" +
    '<form class="opt-add" data-list-add="' + key + '"><input id="' + key + '-new" placeholder="New ' +
    meta.one + '" aria-label="New ' + meta.one + '" maxlength="40">' +
    '<button type="submit" class="btn">Add</button></form></div>'
  );
}
function syncSettingsMeta(key) {
  if (key) {
    const count = $('#sec-settings [data-list-card="' + key + '"] .opt-count');
    if (count) count.textContent = String(state.settings[key].length);
  }
  const sub = $("#sec-settings .data-list .set-row:first-child .set-tx span");
  if (sub) sub.innerHTML = storageLine();
}
function reindexListRows(key) {
  document
    .querySelectorAll('#sec-settings [data-list-card="' + key + '"] .opt-list > .opt-row')
    .forEach((row, idx) => {
      row.querySelectorAll("[data-list-i]").forEach((el) => {
        el.dataset.listI = String(idx);
      });
      const del = row.querySelector("[data-list-del]");
      if (del) del.dataset.listDel = String(idx);
    });
}
/* "1 EUR = 1.1606 USD · 168.42 JPY · …" */
function fxLine() {
  if (!fx) return "No exchange rates yet — type the rate in an editor, or Refresh when online.";
  const rows = CUR_CODES.filter((c) => c !== "EUR" && fx.rates[c] > 0).map(
    (c) => niceRate(fx.rates[c]).toLocaleString("en-US", { maximumFractionDigits: 4 }) + " " + c,
  );
  return "1 EUR = " + rows.join(" · ") + " · rates of " + fx.date + " (" + fx.source + ")";
}
function currencyCardHtml() {
  return (
    '<div class="card"><div class="stat-t">Currency</div>' +
    '<p class="hint">The main currency is what Summary and list totals are shown in, and the ' +
    "default for new accounts and splits.</p>" +
    '<div class="savebar"><select id="set-cur" aria-label="Main currency">' + curOptions(mainCur()) +
    "</select></div>" +
    '<p class="hint" id="dt-fx-line">' + esc(fxLine() + (fxNote ? " · " + fxNote : "")) + "</p>" +
    '<p class="hint">Rates come from open.er-api.com (jsDelivr currency-api as fallback), at most ' +
    "every 12 h, cached in this browser. Inside Delta Chat there is no internet: type the rate.</p>" +
    '<div class="savebar"><button class="btn" id="dt-fx-refresh" title="Fetch today\'s rates now">' +
    "Refresh rates</button></div></div>"
  );
}
function appearanceHtml() {
  const cur = currentTheme();
  const btns = THEME_CHOICES.map(
    ([id, label, svg]) =>
      '<button type="button" class="seg-btn' +
      (id === cur ? " on" : "") +
      '" data-theme-choice="' +
      id +
      '" aria-pressed="' +
      (id === cur) +
      '">' +
      svg +
      "<span>" +
      label +
      "</span></button>",
  ).join("");
  return (
    '<div class="stat-t set-group">Appearance</div><div class="card set-list">' +
    '<div class="set-row theme-row">' +
    setIcon("theme") +
    '<span class="set-tx"><b>Theme</b><span>Follow system, light, or dark.</span></span>' +
    '<div class="seg" role="group" aria-label="Theme">' +
    btns +
    "</div></div></div>"
  );
}
function renderSettings() {
  $("#sec-settings").innerHTML =
    appearanceHtml() +
    currencyCardHtml() +
    listCardHtml("categories") +
    listCardHtml("accounts") +
    dataListHtml() +
    aboutListHtml();
}
function setListColour(key, i, colour) {
  const t = state.settings[key][i];
  if (!t || !COLOURS.includes(colour)) return;
  t.color = colour;
  saveState();
  const row = document.querySelectorAll(
    '#sec-settings [data-list-card="' + key + '"] .opt-list > .opt-row',
  )[i];
  if (!row) return renderSettings();
  const pillEl = row.querySelector(".opt-name .pill");
  if (pillEl) pillEl.className = "pill tag-" + colour;
  row.querySelectorAll("[data-list-colour]").forEach((b) => {
    const on = b.dataset.listColour === colour;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  syncSettingsMeta();
}
async function removeListValue(key, i) {
  const t = state.settings[key][i];
  if (!t) return;
  const used = LISTS[key].used(t.name);
  const msg = "Remove “" + t.name + "”?\n\n" + plural(used, "record") + " use it and keep it.";
  if (used && !(await ask(msg, "Remove", true))) return;
  const idx = state.settings[key].indexOf(t);
  if (idx < 0) return;
  state.settings[key].splice(idx, 1);
  saveState();
  const row = document.querySelectorAll(
    '#sec-settings [data-list-card="' + key + '"] .opt-list > .opt-row',
  )[idx];
  if (!row) return renderSettings();
  row.classList.remove("opt-row");
  reindexListRows(key);
  syncSettingsMeta(key);
  removeAnimated(row);
}
function addListValue(key, name) {
  const list = state.settings[key];
  if (!name) return;
  if (list.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
    tell("“" + name + "” is already in the list.");
    return;
  }
  // the first colour no value uses yet, so a new one stands apart
  const color = COLOURS.find((c) => c !== "gray" && !list.some((t) => t.color === c)) || "gray";
  const item = key === "accounts" ? { name, color, currency: mainCur() } : { name, color };
  list.push(item);
  saveState();
  const ul = $('#sec-settings [data-list-card="' + key + '"] .opt-list');
  if (!ul) return renderSettings();
  const row = htmlToEl(listRowHtml(key, item, list.length - 1));
  ul.appendChild(row);
  animateIn(row);
  syncSettingsMeta(key);
  const inp = document.getElementById(key + "-new");
  if (inp) {
    inp.value = "";
    inp.focus({ preventScroll: true });
  }
}
let tabBeforeSettings = "txns";
function openSettings() {
  if (modalOpen()) return; // a dialog is modal: the page stays put until it closes
  if (ui.tab !== "settings") tabBeforeSettings = ui.tab;
  ui.tab = "settings";
  render();
}
function closeSettings() {
  if (modalOpen() || ui.tab !== "settings") return;
  ui.tab = tabBeforeSettings;
  render();
}

/* ---- Data and About lists: storage, backup, restore, erase; version, help ----
   Data lives only in this device's localStorage. A backup is the one way to move it: in Delta
   Chat (window.webxdc) it is shared into the chat, where downloads do nothing; in a browser
   it downloads. Syncing with the vault through the chat comes later (references/webxdc.md §5). */
/* Every localStorage key this app writes. Erase clears exactly these; a new key joins here. */
const APP_KEYS = () => [LS, COLS_KEY, THEME_KEY, FX_KEY];
/* localStorage holds about 5 MB per origin, and Chrome and Arc give every file:// page the
   same origin, so free space counts every app opened from disk. Sizes are in characters,
   which is what browsers count against the quota. */
const STORAGE_QUOTA = 5 * 1024 * 1024;
const SET_ICONS = {
  theme:
    '<circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" stroke="none" />',
  saved:
    '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5l8 4.5 8-4.5M12 12v9" />',
  backup:
    '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" /><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />',
  restore:
    '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" /><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />',
  erase: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />',
  offline:
    '<path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.8M14.5 10.4A10 10 0 0 1 19 13" />' +
    '<path d="M2 9.5a14.5 14.5 0 0 1 4.2-2.7M10.6 5.6A14.5 14.5 0 0 1 22 9.5M12 20h.01" />',
  help:
    '<path d="M2.5 9L12 4.5 21.5 9 12 13.5z" /><path d="M6.5 11v4.5c0 1.4 2.5 3 5.5 3s5.5-1.6 5.5-3V11M21.5 9v5" />',
};
function setIcon(name) {
  return (
    '<span class="set-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    SET_ICONS[name] +
    "</svg></span>"
  );
}
/* One row of a settings list: a button (with a chevron) when it has an id, else plain text. */
function setRow({ id = "", icon = "", lead = "", title, sub, danger = false }) {
  const tag = id ? "button" : "div";
  return (
    "<" +
    tag +
    (id ? ' type="button" id="' + id + '"' : "") +
    ' class="set-row' +
    (danger ? " danger" : "") +
    '">' +
    (lead || setIcon(icon)) +
    '<span class="set-tx"><b>' +
    esc(title) +
    "</b><span>" +
    sub +
    "</span></span>" +
    (id
      ? '<svg class="set-go" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M9 6l6 6-6 6" /></svg>'
      : "") +
    "</" +
    tag +
    ">"
  );
}
function fmtSize(n) {
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
  return (n / 1024 / 1024).toFixed(1) + " MB";
}
function storageUse() {
  const mine = APP_KEYS();
  let app = 0;
  let all = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i) || "";
    const n = k.length + (localStorage.getItem(k) || "").length;
    all += n;
    if (mine.includes(k)) app += n;
  }
  return { app: app, all: all };
}
function storageLine() {
  let use;
  try {
    use = storageUse();
  } catch (e) {
    return "Storage size unavailable: " + esc(e.message || String(e));
  }
  const free = Math.max(0, STORAGE_QUOTA - use.all);
  const line =
    plural(state.transactions.length, "transaction") +
    " · " +
    plural(state.groups.length, "split") +
    " · " +
    fmtSize(use.app) +
    " · " +
    fmtSize(free) +
    " available";
  return use.all / STORAGE_QUOTA < 0.7
    ? line
    : line + '<br><span class="warn">Almost full: back up, then erase old records.</span>';
}
function dataListHtml() {
  return (
    '<div class="stat-t set-group">Data</div><div class="card set-list data-list">' +
    setRow({ icon: "saved", title: "Safely saved on this device", sub: storageLine() }) +
    setRow({
      id: "dt-backup",
      icon: "backup",
      title: "Make a backup",
      sub: "All your transactions, splits and settings in one file.",
    }) +
    setRow({
      id: "dt-restore",
      icon: "restore",
      title: "Restore a backup",
      sub: "Bring back transactions and splits from a backup file.",
    }) +
    setRow({
      id: "dt-erase",
      icon: "erase",
      title: "Erase everything",
      sub: "Deletes every transaction, split and setting on this device.",
      danger: true,
    }) +
    '</div><input id="dt-import" type="file" accept=".json,application/json" hidden>'
  );
}
function aboutListHtml() {
  return (
    '<div class="stat-t set-group">About</div><div class="card set-list">' +
    setRow({
      id: "dt-about",
      lead: '<img class="set-app" src="icon.png" alt="">',
      title: "Money Tracker",
      sub: "Version " + esc(APP_VERSION) + " · what it does, your data, what's new",
    }) +
    setRow({
      id: "dt-help",
      icon: "help",
      title: "Help",
      sub: "A quick guide to using the app.",
    }) +
    "</div>"
  );
}
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
async function makeBackup() {
  const name = "money-tracker-backup-" + today() + ".json";
  const text = JSON.stringify(state, null, 2);
  if (!window.webxdc) {
    download(name, text, "application/json");
    return;
  }
  try {
    await window.webxdc.sendToChat({
      file: { name: name, plainText: text },
      text: "Money Tracker backup · " + today(),
    });
  } catch (e) {
    tell("Backup failed: " + (e && e.message ? e.message : e));
  }
}
async function restoreBackup() {
  if (!window.webxdc) {
    $("#dt-import").click(); // its change handler reads the picked file
    return;
  }
  try {
    const [file] = await window.webxdc.importFiles({ extensions: [".json"] });
    if (file) await importBackup(await file.text());
  } catch (e) {
    tell("Restore failed: " + (e && e.message ? e.message : e));
  }
}
async function importBackup(text) {
  let p = null;
  try {
    p = JSON.parse(String(text || ""));
  } catch (err) {
    tell("Restore failed: the file is not a JSON backup (" + err.message + ").");
    return;
  }
  if (!p || !Array.isArray(p.transactions)) {
    tell("Restore failed: not a Money Tracker backup (no transactions list).");
    return;
  }
  const msg =
    "Replace everything on this device with this backup?\n\n" +
    plural(p.transactions.length, "transaction") +
    " · " +
    plural(arr(p.groups).length, "split") +
    " in the file.\n\nThis cannot be undone.";
  if (!(await ask(msg, "Replace", true))) return;
  state = upgrade(p);
  saveState();
  render();
}
async function eraseEverything() {
  const msg =
    "Erase everything?\n\n" +
    plural(state.transactions.length, "transaction") +
    ", " +
    plural(state.groups.length, "split") +
    ", your settings and display choices are deleted from this device. " +
    "Make a backup first if you may want them back.\n\nThis cannot be undone.";
  if (!(await ask(msg, "Erase", true))) return;
  try {
    APP_KEYS().forEach((k) => localStorage.removeItem(k));
  } catch (e) {
    tell("Erase failed: " + (e && e.message ? e.message : e));
    return;
  }
  location.reload(); // start clean: data, layout, rates and theme back to a fresh install
}
function bindSettings() {
  $("#settings-btn").addEventListener("click", openSettings);
  const sec = $("#sec-settings");
  sec.addEventListener("submit", (e) => {
    const key = e.target.dataset.listAdd;
    if (!key) return;
    e.preventDefault();
    addListValue(key, document.getElementById(key + "-new").value.trim());
  });
  const actions = {
    "dt-backup": makeBackup,
    "dt-restore": restoreBackup,
    "dt-erase": eraseEverything,
    "dt-about": () => openInfo("about"),
    "dt-help": () => openInfo("help"),
  };
  sec.addEventListener("click", (e) => {
    const el = e.target;
    const th = el.closest("[data-theme-choice]");
    const sw = el.closest("[data-list-colour]");
    const del = el.closest("[data-list-del]");
    const row = el.closest("button.set-row");
    if (th) chooseTheme(th.dataset.themeChoice);
    else if (sw) setListColour(sw.dataset.list, +sw.dataset.listI, sw.dataset.listColour);
    else if (del) removeListValue(del.dataset.list, +del.dataset.listDel);
    else if (el.closest("#dt-fx-refresh")) refreshFx(true);
    else if (row && actions[row.id]) actions[row.id](); // inside the click: pickers need it
  });
  sec.addEventListener("change", (e) => {
    const el = e.target;
    if (el.id === "set-cur" && isCur(el.value)) {
      state.settings.currency = el.value;
      saveState();
      syncSettingsMeta();
      return;
    }
    if (el.classList.contains("acc-cur") && isCur(el.value)) {
      const a = state.settings.accounts[+el.dataset.listI];
      if (a) a.currency = el.value;
      saveState();
      syncSettingsMeta();
      return;
    }
    if (el.id !== "dt-import" || !el.files[0]) return;
    const r = new FileReader();
    r.onload = () => {
      el.value = ""; // allow re-picking the same file
      importBackup(r.result);
    };
    r.readAsText(el.files[0]);
  });
}
