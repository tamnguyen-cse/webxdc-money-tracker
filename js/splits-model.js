/* ============ SPLITS — shared bills, the Halvsies way ============
   A group is a set of people sharing costs. Each expense has one payer and a split: evenly
   among the people ticked, by shares, or by exact amounts. Balances are worked out in
   cents: + means the group owes that person, − means they owe. Settle-up suggests the
   fewest payments that bring everyone to zero (largest debtor pays largest creditor).
   Your share of each expense is written to Transactions as an expense, and a settle-up
   payment you make or get as a transfer — so your spending counts your share, not the
   whole bill you happened to pay. */
const SPLIT_MODES = [
  ["even", "Split evenly"],
  ["shares", "Split by shares"],
  ["exact", "Split by exact amounts"],
];
function personName(g, id) {
  const p = g.people.find((x) => x.id === id);
  return p ? p.name : "someone removed";
}
/* Each person's share of an expense, in minor units of the split's currency (cents, or whole
   dong). Rounding leftovers go one unit at a time to
   the largest fractions, so the shares always add up to the bill. */
function shareCents(g, e) {
  const parts = e.parts || {};
  const ids = g.people.map((p) => p.id).filter((id) => +parts[id] > 0);
  const out = {};
  if (e.mode === "exact") {
    ids.forEach((id) => (out[id] = minor(parts[id], g.currency)));
    return out;
  }
  const w = ids.map((id) => (e.mode === "shares" ? +parts[id] : 1));
  const total = minor(e.amount, g.currency);
  const W = sum(w);
  if (!W) return out;
  const raw = ids.map((id, i) => (total * w[i]) / W);
  ids.forEach((id, i) => (out[id] = Math.floor(raw[i])));
  let left = total - sum(Object.values(out));
  const order = ids
    .map((id, i) => [id, raw[i] - Math.floor(raw[i])])
    .sort((a, b) => b[1] - a[1]);
  for (let i = 0; left > 0 && order.length; i = (i + 1) % order.length, left--) out[order[i][0]]++;
  return out;
}
function balances(g) {
  const net = {};
  g.people.forEach((p) => (net[p.id] = 0));
  g.expenses.forEach((e) => {
    net[e.payer] = (net[e.payer] || 0) + minor(e.amount, g.currency);
    const sh = shareCents(g, e);
    Object.keys(sh).forEach((id) => (net[id] = (net[id] || 0) - sh[id]));
  });
  g.payments.forEach((p) => {
    net[p.from] = (net[p.from] || 0) + minor(p.amount, g.currency);
    net[p.to] = (net[p.to] || 0) - minor(p.amount, g.currency);
  });
  return net;
}
/* [{ from, to, c }]: the payments that settle everyone. */
function settleUp(net) {
  const side = (sign) =>
    Object.entries(net)
      .filter(([, c]) => sign * c > 0)
      .map(([id, c]) => ({ id, c: Math.abs(c) }))
      .sort((a, b) => b.c - a.c);
  const owed = side(1);
  const owing = side(-1);
  const out = [];
  while (owed.length && owing.length) {
    const c = Math.min(owed[0].c, owing[0].c);
    out.push({ from: owing[0].id, to: owed[0].id, c });
    owed[0].c -= c;
    owing[0].c -= c;
    if (!owed[0].c) owed.shift();
    if (!owing[0].c) owing.shift();
  }
  return out;
}
const peopleCount = (n) => n + (n === 1 ? " person" : " people");
const groupSpend = (g) => sum(g.expenses.map((e) => minor(e.amount, g.currency)));
/* "you are owed €40.00" / "you owe €12.50" / "you are settled up" */
function myLine(g) {
  const c = balances(g)[ME] || 0;
  if (c > 0) return "you are owed " + moneyMinor(c, g.currency);
  if (c < 0) return "you owe " + moneyMinor(-c, g.currency);
  return "you are settled up";
}

/* ---- the transactions a split writes ---- */
function linkedTxn(ref) {
  const key = ref.expense ? "expense" : "payment";
  return state.transactions.find(
    (t) => t.split && t.split.group === ref.group && t.split[key] === ref[key],
  );
}
/* fields = null removes the linked transaction; otherwise it is created or updated. */
function writeLinked(ref, fields) {
  const t = linkedTxn(ref);
  if (!fields) {
    if (t) state.transactions = state.transactions.filter((x) => x !== t);
    return;
  }
  const rec = t || { id: uid(), split: ref };
  Object.assign(rec, fields, { updated: today() });
  keepOrig(rec, fields.orig);
  if (!t) state.transactions.push(rec);
}
/* Money fields for a linked transaction worth `c` minor units of the split's currency, kept in
   the account's currency: at the rate it already carries (a rename never re-prices it), else
   the latest; with no rate on record it stays in the split's currency. */
function linkedMoney(g, ref, c, account) {
  const gc = g.currency;
  const amount = c / unitOf(gc);
  const to = accountCur(account);
  if (to === gc) return { amount, cur: gc, orig: null };
  const old = linkedTxn(ref);
  const kept = old && old.orig && old.orig.cur === gc && old.cur === to ? old.orig.rate : 0;
  const rate = kept || niceRate(fxRate(gc, to));
  if (!(rate > 0)) return { amount, cur: gc, orig: null };
  return { amount: roundCur(amount * rate, to), cur: to, orig: { cur: gc, amount, rate } };
}
function syncExpenseTxn(g, e) {
  const ref = { group: g.id, expense: e.id };
  const mine = shareCents(g, e)[ME] || 0;
  const paid = e.payer === ME ? "you paid" : personName(g, e.payer) + " paid";
  const account = e.payer === ME ? names("accounts")[0] || "" : "";
  writeLinked(
    ref,
    mine > 0
      ? Object.assign(
          {
            name: e.title,
            kind: "expense",
            date: e.date,
            category: e.category || "Shared",
            account,
            notes:
              "Your share of " + money(e.amount, g.currency) + " (" + paid + ") · split “" + g.name + "”",
          },
          linkedMoney(g, ref, mine, account),
        )
      : null,
  );
}
function syncPaymentTxn(g, p) {
  const ref = { group: g.id, payment: p.id };
  const mine = p.from === ME || p.to === ME;
  const other = personName(g, p.from === ME ? p.to : p.from);
  const account = names("accounts")[0] || "";
  writeLinked(
    ref,
    mine
      ? Object.assign(
          {
            name: p.from === ME ? "Paid " + other + " back" : other + " paid you back",
            kind: "transfer",
            date: p.date,
            category: "",
            account,
            notes: "Settle-up · split “" + g.name + "”",
          },
          linkedMoney(g, ref, minor(p.amount, g.currency), account),
        )
      : null,
  );
}
/* Re-writes every transaction of a group: after a rename, or a person's rename. */
function syncGroupTxns(g) {
  g.expenses.forEach((e) => syncExpenseTxn(g, e));
  g.payments.forEach((p) => syncPaymentTxn(g, p));
}
const groupTxns = (g) => state.transactions.filter((t) => t.split && t.split.group === g.id);
