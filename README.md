# Money Tracker

A local-first webxdc mini app for tracking accounts, daily spending and income, shared bills,
loans and things you own across currencies, in Liquid Glass UI.

## Features

- **Accounts:** Wallets (a bank, a card, cash) and funds, each with its own currency, balance
  and page. An account can carry a purpose in your words, and a fund a target and target date.
- **Daily:** Your wallets and funds in one list, the default account first, with search, a type
  filter and sort. Open an account to add spending, income or a move between accounts (with inline
  math like `12.5+8`), with categories and 10 currencies, and to search and filter its
  transactions; Add transaction under the default account does it from the list. A move is neither
  spending nor income. An account below zero is shown as overspent, never blocked.
- **Repeating transactions:** A salary, a bill or a monthly move to a fund, entered once with Repeat
  in the transaction editor: weekly, monthly, quarterly or yearly, with an optional end date. Those
  due are added when the app is opened, and Daily lists them until OK is pressed; nothing is added
  or notified while the app is closed. One whose amount varies waits in Daily under Due now, to
  enter its amount or skip it. An item can be edited, paused, skipped once or deleted; its
  transactions stay.
- **One currency for each record:** Every amount is typed in the currency of its account, deal, asset
  or group. A record that joins two currencies holds both amounts: what left and what arrived, the
  second suggested from the latest rate when there is one. Only a split's expense can be paid in
  another currency, at a rate you can change.
- **Splits:** Split shared bills evenly, by shares, or by exact amounts, view live balances, and
  settle up with the fewest payments. On a split's page, choose the wallet or fund that covers it:
  that account, on its page and on its row in Daily, then shows about what your share will leave
  there. Once everyone is settled up, Complete spends your share from it as one transaction,
  broken down by category. A completed split is read-only; deleting it keeps the transaction.
  Nothing else in a split changes your accounts.
- **Finances:** Keep money you lent, borrowed or invested outside banks, in one list with a Kind
  filter. Each amount names the
  account it left or entered, or none. The app works out interest, payment schedules and what is
  due or overdue, and can draft a reminder to send.
- **Assets and pawning:** Keep things you own, such as a motorbike, gold or land,
  with what you paid and the account that paid, or "Already owned". Record upkeep as ordinary
  spending on the asset, and a sale or a loss at the end: only the gain or loss against the buy
  price counts in your totals. A latest market price gives an estimate, never added to a balance.
  Pawning opens a debt linked to the asset; paying it off returns the asset, and not redeeming it
  marks the asset lost and closes the debt.
- **Groups of assets:** Put assets in a group, such as a camera collection, to see what it cost,
  what came back, what was gained on the ones sold and what the rest cost. A cost the group shares,
  such as film or insurance, is ordinary spending recorded on the group. A group and its assets share
  one currency. From your market prices the
  group's page estimates what selling everything would bring, there only.
- **Warnings:** At the top of Finances: debts overdue or due in the next 30 days against the
  money in your wallets (not funds), and a person who owes you something overdue, or at least
  half of what two or more people owe you. Currencies with no exchange rate are not
  compared with each other.
- **Summary:** Monthly income, spending, net, and savings rate, category breakdown, 12-month chart,
  daily calendar, loan payments due soon, and open splits. All transactions searches and filters
  every wallet and fund's transactions; it lists only money that moved through one, so loan entries
  not from an account, assets already owned, charges and losses are on their own pages.
- **Wide screens:** On a tablet or a monitor the tabs use the width, and Daily, Finances, Assets and
  Splits show cards side by side: Auto, List, Cards or, on a monitor, Gallery, in the filter menu.
- **Settings** (the gear in the title bar): OS / Light / Dark theme, main currency and exchange
  rates, categories, JSON backup/restore, and erase.

## Data

All data stays on your device in `localStorage` (`money-tracker-v2`), seeded once from
`data/seed.js` on a fresh install. Use **Settings → Data** to export or restore a JSON backup.
Data and backups from before version 3.0.0 are not read.

A movement is stored once, with the account it left (`from`) and the one it reached (`to`).
Balances, interest, totals, an asset's status and a group's figures are worked out from the
movements.

```
accounts: [{ id, type: "wallet"|"fund"|"loan"|"debt"|"investment"|"asset"
                       |"collection" (a group of assets),
             name, color, currency, purpose, updated, archived?,
             target?, targetDate?               — a fund's
             person?, start?, terms?,           — a loan's, debt's or investment's
             pawnOf?,                           — a debt's: the asset it was pawned for
             market?: { price, date },          — an asset's latest market price
             collection? }]                     — an asset's: the group it is in
  terms: { earn, payback, rate?, fixed?, total?, period?, term?, style?, due?, compound? }
moves: [{ id, kind: "spend"|"income"|"move"|"adjust"|"lend"|"repay"|"charge"|"buy"|"sell"|"lose",
          date "YYYY-MM-DD", from?, to?, amount (0 on "lose"), toAmount? (across currencies),
          category?, asset? (the asset or group it is a cost of), name, notes, updated,
          split?, parts?: [{ category, amount }]   — a completed split's transaction
          repeat? (the repeating item that made it),
          spread?, expr?: { amount },
          orig?: { cur, amount, rate }             — only on moves from before version 3.4
          }]
groups: [{ id, name, notes, currency, updated,
           account? (covers it), completed? "YYYY-MM-DD",
           people: [{ id, name }]            — id "me" is you
           expenses: [{ id, title, amount, date, payer, category,
                        mode: "even"|"shares"|"exact", parts: { personId: n }, notes, orig? }]
           payments: [{ id, date, from, to, amount }] }]
repeats: [{ id, kind: "spend"|"income"|"move", name, notes, from?, to?, amount, toAmount?,
            category?, asset?, every: "week"|"month"|"quarter"|"year",
            start, next, end?, varies?, paused?, updated }]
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
