# Money Tracker

A local-first webxdc mini app for tracking personal income, expenses, transfers, and shared bills across accounts and currencies.

## Features

- **Transactions:** Log expenses, income, and transfers (supports inline math like `12.5+8`) with categories, accounts, and 10 currencies.
- **Splits:** Split shared bills evenly, by shares, or by exact amounts, view live balances, and settle up with the fewest payments.
- **Summary:** Monthly income, spending, net, and savings rate, category breakdown, 12-month chart, daily calendar, and open splits.
- **Settings:** OS / Light / Dark theme, main currency and exchange rates, categories, accounts, JSON backup/restore, and erase.

## Data

All data stays on your device in `localStorage`, seeded once from `data/seed.js` on a fresh install. Use **Settings → Data** to export or restore a JSON backup.

## Build

```bash
./build.sh
```

Outputs `money-tracker.xdc`.

## License

MIT — see [LICENSE](LICENSE).
