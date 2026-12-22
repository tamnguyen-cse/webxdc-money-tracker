# Money Tracker

A local-first webxdc mini app for tracking personal income, expenses, transfers, shared bills and
loans across accounts and currencies, in Liquid Glass UI.

## Features

- **Transactions:** Log expenses, income, and transfers (supports inline math like `12.5+8`) with
  categories, accounts, and 10 currencies. Search, filter by type, category and month. Each
  record opens on its own page with Edit and a ⋯ menu to archive or delete it.
- **Splits:** Split shared bills evenly, by shares, or by exact amounts, view live balances, and
  settle up with the fewest payments. Your share lands in Transactions.
- **Finances:** Keep money you lent, borrowed or invested outside banks. The app works out interest,
  payment schedules and what is due or overdue, records the money in Transactions, and can draft a
  reminder to send.
- **Summary:** Monthly income, spending, net, and savings rate, category breakdown, 12-month chart,
  daily calendar, loan payments due soon, and open splits.
- **Settings** (the gear in the title bar): OS / Light / Dark theme, main currency and exchange
  rates, categories, accounts, JSON backup/restore, and erase.

## Data

All data stays on your device in `localStorage` (`money-tracker-v1`), seeded once from
`data/seed.js` on a fresh install. Use **Settings → Data** to export or restore a JSON backup.

```
transactions: [{ id, name, kind: "expense"|"income"|"transfer", amount (positive, in cur),
                 cur, date "YYYY-MM-DD", category, account, notes, updated,
                 orig?: { cur, amount, rate }, split?: { group, expense|payment },
                 loan?: { loan, entry, part: "base"|"interest"|"fees" }, archived?,
                 expr?: { amount } }]
groups: [{ id, name, notes, currency, updated, archived?,
           people: [{ id, name }]            — id "me" is you
           expenses: [{ id, title, amount, date, payer, category,
                        mode: "even"|"shares"|"exact", parts: { personId: n }, notes, orig? }]
           payments: [{ id, date, from, to, amount }] }]
loans: [{ id, kind: "lent"|"borrowed"|"invested", person, name?, currency, account, start, notes,
          updated, archived?,
          terms: { earn, payback, rate?, fixed?, total?, period?, term?, style?, due?, compound? },
          entries: [{ id, date, kind: "lend"|"repay"|"charge", amount, notes, spread?,
                      orig?, expr? }] }]
settings: { currency, categories: [{ name, color }], accounts: [{ name, color, currency }] }
```

## Development

React 19, Vite 8, Tailwind CSS v4 and TypeScript, with
[Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) (MIT). Node 22 and pnpm.

```bash
pnpm install && prek install
pnpm dev     # local dev server
pnpm check   # typecheck, lint, format check, tests
pnpm xdc     # build and pack money-tracker.xdc
```

## License

MIT — see [LICENSE](LICENSE).
