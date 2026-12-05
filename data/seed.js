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
   settings: { currency (main), categories: [{ name, color }],
               accounts: [{ name, color, currency }] }
*/
window.MT_SEED = {
  "transactions": [],
  "groups": []
};
