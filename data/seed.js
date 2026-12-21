/* Money Tracker seed data — the starting data of a fresh install. The app reads it once,
   when this device has no saved data yet, and never writes it back. Loaded by index.html
   as a plain script so it works from file:// (no fetch/CORS). Never put account numbers,
   IBANs or other identity data here: this file is committed. Those live in
   money-tracker/private/ or _private/.

   Shape
   -----
   transactions: [{ id, name, kind: "expense"|"income"|"transfer", amount (positive, in cur),
                    cur: EUR|USD|JPY|GBP|CNY|CHF|AUD|CAD|HKD|VND, date "YYYY-MM-DD",
                    category, account, notes, updated,
                    orig?: { cur, amount, rate }   — as entered in another currency
                    split?: { group, expense } | { group, payment }, archived?, expr? }]
   groups: [{ id, name, notes, currency, updated, archived?,   — amounts in `currency`
              people: [{ id, name }]            — id "me" is you
              expenses: [{ id, title, amount, date, payer, category,
                           mode: "even"|"shares"|"exact", parts: { personId: n }, notes, orig? }]
              payments: [{ id, date, from, to, amount }] }]
   loans: [{ id, kind: "lent"|"borrowed"|"invested", person, name?, currency, account,
             start "YYYY-MM-DD", notes, updated, archived?   — amounts in `currency`
             terms: { earn: "none"|"rate"|"fixed"|"total", rate? (% a year), fixed?, total?,
                      payback: "period"|"equal"|"due"|"whenever",
                      period?: "month"|"quarter"|"half"|"year", term?,
                      style?: "flat"|"declining", due?, compound? (a period) }
             entries: [{ id, date, kind: "lend"|"repay"|"charge", amount, notes, spread?,
                         orig?, expr? }] }]
   settings: { currency (main), categories: [{ name, color }],
               accounts: [{ name, color, currency }] }

   A loan's transactions (`loan: { loan, entry, part }`) are left out here: the app writes them
   when the loan is next changed, by an entry or its terms, not on load.
*/
window.MT_SEED = {
  transactions: [],
  groups: [],
  loans: [
    {
      id: "sample-lent",
      kind: "lent",
      person: "Robin",
      name: "Bike repair loan",
      currency: "EUR",
      account: "Main account",
      start: "2026-10-01",
      notes: "Sample: 12% a year, interest each month, the rest back whenever.",
      updated: "2026-11-01",
      terms: { earn: "rate", rate: 12, payback: "period", period: "month" },
      entries: [
        { id: "sample-lent-1", date: "2026-10-01", kind: "lend", amount: 2000, notes: "" },
        { id: "sample-lent-2", date: "2026-11-01", kind: "repay", amount: 520, notes: "" },
      ],
    },
    {
      id: "sample-invested",
      kind: "invested",
      person: "Sunny Bakery",
      currency: "EUR",
      account: "Savings",
      start: "2026-10-10",
      notes: "Sample: a fixed return every month.",
      updated: "2026-11-10",
      terms: { earn: "fixed", fixed: 45, payback: "period", period: "month" },
      entries: [
        { id: "sample-invested-1", date: "2026-10-10", kind: "lend", amount: 3000, notes: "" },
        { id: "sample-invested-2", date: "2026-11-10", kind: "repay", amount: 45, notes: "" },
      ],
    },
  ],
};
