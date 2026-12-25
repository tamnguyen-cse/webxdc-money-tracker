# Money Tracker

A local-first webxdc mini app for tracking accounts, daily spending and income, shared bills,
loans and things you own across currencies, in Liquid Glass UI.

## Features

- **Accounts:** Wallets (a bank, a card, cash) and funds, each with its own currency, balance
  and page. An account can carry a purpose in your words, and a fund a target and target date.
- **Daily:** Spending, income and moves between accounts (with inline math like `12.5+8`), with
  categories and 10 currencies. Search, sort, and filter by account, type, category and month. A move is
  neither spending nor income. New spending and income start on your default account. An account
  below zero is shown as overspent, never blocked.
- **Splits:** Split shared bills evenly, by shares, or by exact amounts, view live balances, and
  settle up with the fewest payments. On a split's page, choose the wallet or fund that covers it:
  that account, on its page and on its card in Daily, then shows about what your share will leave
  there. Once everyone is settled up, Complete spends your share from it as one transaction,
  broken down by category. A completed split is read-only; deleting it keeps the transaction.
  Nothing else in a split changes your accounts.
- **Finances:** Keep money you lent, borrowed or invested outside banks. Each amount names the
  account it left or entered, or none. The app works out interest, payment schedules and what is
  due or overdue, and can draft a reminder to send.
- **Assets and pawning:** In Finances, keep things you own, such as a motorbike, gold or land,
  with what you paid and the account that paid, or "Already owned". Record upkeep as ordinary
  spending on the asset, and a sale or a loss at the end: only the gain or loss against the buy
  price counts in your totals. A latest market price gives an estimate, never added to a balance.
  Pawning opens a debt linked to the asset; paying it off returns the asset, and not redeeming it
  marks the asset lost and closes the debt.
- **Warnings:** Above the Finances switch: debts overdue or due in the next 30 days against the
  money in your wallets (not funds), and a person who owes you something overdue, or at least
  half of what two or more people owe you. Currencies with no exchange rate are not
  compared with each other.
- **Summary:** Monthly income, spending, net, and savings rate, category breakdown, 12-month chart,
  daily calendar, loan payments due soon, and open splits.
- **Wide screens:** On a tablet or a monitor the tabs use the width, and Finances and Splits show
  cards side by side: Auto, List, Cards or, on a monitor, Gallery, in the filter menu.
- **Settings** (the gear in the title bar): OS / Light / Dark theme, main currency and exchange
  rates, categories, JSON backup/restore, and erase.

## Data

All data stays on your device in `localStorage` (`money-tracker-v2`), seeded once from
`data/seed.js` on a fresh install. Use **Settings → Data** to export or restore a JSON backup.
Data and backups from before version 3.0.0 are not read.

A movement is stored once, with the account it left (`from`) and the one it reached (`to`).
Balances, interest, totals and an asset's status are worked out from the movements.

```
accounts: [{ id, type: "wallet"|"fund"|"loan"|"debt"|"investment"|"asset", name, color, currency,
             purpose, updated, archived?,
             target?, targetDate?               — a fund's
             person?, start?, terms?,           — a loan's, debt's or investment's
             pawnOf?,                           — a debt's: the asset it was pawned for
             market?: { price, date } }]        — an asset's latest market price
  terms: { earn, payback, rate?, fixed?, total?, period?, term?, style?, due?, compound? }
moves: [{ id, kind: "spend"|"income"|"move"|"adjust"|"lend"|"repay"|"charge"|"buy"|"sell"|"lose",
          date "YYYY-MM-DD", from?, to?, amount (0 on "lose"), toAmount? (across currencies),
          category?, asset? (upkeep of it), name, notes, updated,
          split?, parts?: [{ category, amount }]   — a completed split's transaction
          spread?, orig?: { cur, amount, rate }, expr?: { amount } }]
groups: [{ id, name, notes, currency, updated,
           account? (covers it), completed? "YYYY-MM-DD",
           people: [{ id, name }]            — id "me" is you
           expenses: [{ id, title, amount, date, payer, category,
                        mode: "even"|"shares"|"exact", parts: { personId: n }, notes, orig? }]
           payments: [{ id, date, from, to, amount }] }]
settings: { currency, categories: [{ name, color }], defaultAccount? }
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
