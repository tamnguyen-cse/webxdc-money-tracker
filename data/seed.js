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
                    split?: { group, expense } | { group, payment },
                    loan?: { loan, entry, part: "base"|"interest"|"fees" }, archived?, expr? }]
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

   A loan's transactions (`loan: { loan, entry, part }`) are written by the loan alone, so the
   sample's are listed exactly as the app writes them; the app rewrites them whenever the loan
   changes, by an entry or its terms, never on load.
*/
window.MT_SEED = {
  transactions: [
    {
      id: "sample-lent-1-base",
      name: "Lent to Robin",
      kind: "transfer",
      amount: 2000,
      cur: "EUR",
      date: "2026-10-01",
      category: "",
      account: "Main account",
      notes: "Loan “Bike repair loan”",
      updated: "2026-10-01",
      loan: { loan: "sample-lent", entry: "sample-lent-1", part: "base" },
    },
    {
      id: "sample-lent-2-base",
      name: "Robin paid you back",
      kind: "transfer",
      amount: 500,
      cur: "EUR",
      date: "2026-11-01",
      category: "",
      account: "Main account",
      notes: "Loan “Bike repair loan”",
      updated: "2026-11-01",
      loan: { loan: "sample-lent", entry: "sample-lent-2", part: "base" },
    },
    {
      id: "sample-lent-2-interest",
      name: "Interest from Robin",
      kind: "income",
      amount: 20,
      cur: "EUR",
      date: "2026-11-01",
      category: "Interest",
      account: "Main account",
      notes: "Loan “Bike repair loan”",
      updated: "2026-11-01",
      loan: { loan: "sample-lent", entry: "sample-lent-2", part: "interest" },
    },
    {
      id: "sample-invested-1-base",
      name: "Invested with Sunny Bakery",
      kind: "transfer",
      amount: 3000,
      cur: "EUR",
      date: "2026-10-10",
      category: "",
      account: "Savings",
      notes: "Loan “Sunny Bakery”",
      updated: "2026-10-10",
      loan: { loan: "sample-invested", entry: "sample-invested-1", part: "base" },
    },
    {
      id: "sample-invested-2-interest",
      name: "Interest from Sunny Bakery",
      kind: "income",
      amount: 45,
      cur: "EUR",
      date: "2026-11-10",
      category: "Interest",
      account: "Savings",
      notes: "Loan “Sunny Bakery”",
      updated: "2026-11-10",
      loan: { loan: "sample-invested", entry: "sample-invested-2", part: "interest" },
    },
  ],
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
