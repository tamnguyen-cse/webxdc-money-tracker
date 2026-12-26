# Accounts redesign: requirements

Date: 2026-12-23 · Status: approved 2026-12-23

Replaces `docs/migration_note.md`, and the parts of `finances-tab-requirements.md` that cover how
deals are stored, their link to Transactions, and the "no market value" non-goal. That file's
interest rules (terms, day count, schedules, payment order, worked examples) still apply.

The layout of Daily and Finances, and the place of assets in Finances, are replaced by
`account-list-and-asset-groups-requirements.md` (2026-12-26). The rest still applies.

## Intent

Money Tracker shows a person what they have and who owes whom, in the places no bank shows it.
Today an account is only a label in Settings: it has no balance, no page and no type. Splits
write to the first account on their own, and deals are copied into Transactions, where the
copies can drift.

After this change accounts are the centre of the app. People create them, each type has its own
logic, and every tab is a view over them.

## Goals

- R1. Create, edit, archive and delete accounts outside Settings. Six types: Wallet, Fund,
  Loan, Debt, Investment, Asset.
- R2. **Daily** (today's Transactions tab) manages wallets and funds: balances, spending, income
  and moves, and what each category costs (cooking, eating out, party and so on).
- R3. Spending can be read across all accounts, or for one account.
- R4. **Finances** manages loans, debts, investments and assets, and warns about two risks:
  upcoming debts first, then too much depending on one person.
- R5. **Splits** stand alone. A split reaches an account only when the user chooses one, as an
  estimate while in progress and as one real transaction when completed.
- R6. Each movement of money is stored once.

## Non-goals

- Credit card accounts, bank sync, account numbers.
- Members inside a fund, or tracking who gave what. That is what Splits is for.
- Migrating saved data. The app is not released.
- Redesigning Summary. It keeps today's content, reading the new model.
- Budgets or limits per category.
- Market price history for assets, selling part of an asset, or selling it in instalments.
- Writing off a loan that will never be repaid.

## Anti-goals

- Moving money between accounts counts as spending or income.
- An estimate looks like, or is totalled as, real money.
- The app blocks a spend because an account is short.

## Account types

| Type | Tab | What it is |
|---|---|---|
| Wallet | Daily | Everyday money, typed by hand: a bank, a card, cash |
| Fund | Daily | Money for a specific purpose, which may serve other people too |
| Loan | Finances | Someone owes you |
| Debt | Finances | You owe someone |
| Investment | Finances | Money you put into someone's venture |
| Asset | Finances | Something you own: a motorbike, gold, a phone, land |

Common to all: name, colour, currency, and an optional **purpose**. A person can have as many of
each as they like.

**A purpose is free text**, such as "Food for the family" or "Tet trip". It is the user's own
words, for their own understanding: the app shows it on the account and never requires, groups,
filters or totals by it. Counting what things cost is the job of categories.

### Wallet and Fund

- The balance is worked out from the account's movements dated up to today; it is never stored.
- **Set balance** records a correction for the difference. It counts as neither spending nor
  income. The starting balance is the first correction.
- A fund has an optional target and target date, and shows its progress when it has a target.
- A fund is filled by moving your own money in, or by income recorded straight into it. Money
  given by others can use the category "Contribution", which keeps it apart from salary.
- Money can be spent straight from a fund, and that spending counts in the category totals like
  any other.
- **Below zero is allowed and never blocked.** While the balance is below zero, the account shows
  "Overspent by X" with three ways out: **Add income**, **Move money**, and **Borrow**. Borrow
  opens a new Debt with the amount and the receiving account filled in.

### Loan, Debt and Investment

- One account is one deal with one person, with today's terms, schedule and page.
- Each lend, borrow, repayment or return names the wallet or fund the money left or entered.
  "Not from an account" is allowed for deals that began before the app was used.
- The base part of a repayment is a move. Its interest and fees are income on a loan or
  investment, and spending on a debt, under the categories "Interest" and "Fees".

### Asset

| Status | When | Next |
|---|---|---|
| Owning | Bought, or added as already owned | Pawn, Sell, Mark as lost |
| Pawned | Its pawn debt is still open | Repay the debt, or Not redeemed |
| Sold | It has a sale | Closed |
| Lost | Marked lost, or a pawn not redeemed | Closed |

Status is worked out from the records, never typed, so it cannot disagree with the money.

- **Buy** has a price and the account that paid. "Already owned" records the price without
  touching an account. Buying is not spending.
- **Upkeep** (maintenance, repair, tax and so on) is ordinary spending with the asset chosen. It
  counts in the month it is paid, and is listed on the asset's page.
- **Sell** has a price and the account that received it. The monthly totals take only sell price
  minus buy price, as income ("Asset gain") or spending ("Asset loss"), because upkeep was
  already counted when it was paid.
- **Result** on the asset's page is sell price − buy price − upkeep.
- **Latest market price** is optional: one price with its date, replaced each time it is entered.
  With it, an asset still owned shows an estimate: result if sold now = market price − buy price
  − upkeep. A pawned asset also shows the cash left after paying off its debt. The estimate never
  changes a balance or a total.
- **Pawn** opens a Debt linked to the asset. The debt has its own person, terms and due date, so
  it counts in the upcoming debts warning. Paying it off returns the asset to Owning. An asset
  has at most one open pawn, and must be redeemed before it can be sold.
- **Not redeemed** marks the asset Lost and closes its debt with nothing more owed. The loss is
  the buy price minus the pawned amount still owed, leaving out interest. For any other lost
  asset, the loss is the buy price. Both count as "Asset loss".

Worked example, a motorbike:

| Event | Account | Monthly totals | Asset result |
|---|---|---|---|
| Buy, €2,000 | −€2,000 | nothing | – |
| Market price entered, €1,900 | nothing | nothing | estimate −€100 |
| Repair and tax, €200 | −€200 | €200 spending | estimate −€300 |
| Sell, €1,700 | +€1,700 | €300 loss | −€500 |

Pawned instead for €800 and never redeemed: +€800 to the account, then a €1,200 loss.

## Daily

```
Daily
€3,150 in 4 accounts · spent €830 this month
[Bank €1,900] [Cash €120] [Household €1,250] [Wallet −€120 !]  + Account
------------------------------------------------------------
search · filters · +
Groceries at market        −€40.00   Cooking · Bank
Move to Household          €200.00   Bank to Household
```

- The accounts come first, then the transactions of all wallets and funds, newest first.
- An account opens its own page: balance, any overspent alert, any estimate from splits, this
  month's spending by category, and its transactions.
- Filters: account, type, category, month. Totals follow the filters, so one account's spending
  is one filter away.
- **Default account.** One wallet or fund is the default for daily spending. New spending and
  income start with it chosen, and it can be changed on each one. It is set from the account's
  page in Daily and marked in the account row. The first wallet or fund created becomes the
  default; archiving or deleting the default clears it, and the app then asks for an account on
  each transaction. It never chooses the account that covers a split.
- Categories work as today: a list edited in Settings, optional on a transaction. Spending without
  one shows as "Uncategorised". A move has no category, and always names both accounts.
- A transaction that belongs to a deal or an asset opens there to be edited.

## Finances

- The switch at the top has **Loans** (loans and debts), **Investments** and **Assets**.
- The warnings sit above the switch, in this order:
  1. **Upcoming debts.** Everything overdue on debts plus everything due in the next 30 days,
     against the total in wallets: "€500 due in the next 30 days, €300 in your
     wallets." It is a plain line while there is enough, and a warning when there is not. Funds
     are left out, as they are set aside. Money others owe you is left out, as it may not come.
     Debts with no due date are named on a second line.
  2. **Depending on one person.** What each person owes you over loans and investments, matched
     by name ignoring case. It warns when that person has something overdue, or when two or more
     people owe you and one holds at least half: "Minh owes you €2,000 over 3 deals, 1 overdue.
     70% of what you're owed."

## Splits

| Status | Chosen account shows | Transaction |
|---|---|---|
| In progress | Real balance, plus "about X after splits" | None |
| Completed | Real balance, with your share spent | One |

- The covering account, a wallet or a fund, can be chosen, changed or cleared at any time while
  the split is in progress. A split may have none.
- The estimate is the balance minus **your share** of the split so far, not what you paid up
  front. If it would go below zero, a softer notice shows, not the overspent alert.
- Settle-up payments stay inside the split and never touch an account.
- **Complete** is available when everyone is settled up and an account is chosen. (No account is
  needed when your share is zero, and then no transaction is added.) It asks for a date, today
  by default.
- Before completing, an alert says that the split will be archived and cannot be reopened.
- Completing adds one spending transaction for your share, carrying its breakdown by category
  (food €120, transport €80), so category totals stay true.
- A completed split is read-only and can only be deleted. Deleting it keeps the transaction.
- Deleting a split in progress leaves no trace in any account.

## Repeating transactions

Added 2026-12-26, approved by the user. For a salary, bills, subscriptions, or a monthly move to a
fund: entered once, then recorded when due, without retyping.

A **repeating item** holds what a transaction holds, how often it comes, and its next date. When it
falls due it becomes an ordinary transaction, so balances, categories and Summary need nothing new.

### Behaviour

- **Set up** in the transaction editor: a Repeat choice (Never, Weekly, Monthly, Quarterly, Yearly),
  an optional end date, and "Amount varies". Only spending, income and moves can repeat; entries of
  a deal, an asset's buy or sale, and splits cannot.
- The transaction being saved is the first occurrence. Dated ahead, it is not saved as a
  transaction: the item starts on that date. Dated in the past, the next occurrence is the first one
  from today on, and the dates between are not filled in.
- **Same amount:** opening the app adds every occurrence due up to today, each with its own date. It
  runs again when the app comes back to the screen on a later day.
- **Amount varies:** nothing is added. The item waits under "Due now" on Daily with "about" the last
  amount, and "Enter amount" opens the transaction editor filled in with the due date. Saving adds
  it. "Skip" moves on without adding. Several due at once are taken oldest first.
- **Notice:** what was added on its own is listed on Daily, above the accounts, until OK is pressed.
  A tap on a line opens its transaction. The notice belongs to the device and is not synced.
- An occurrence is edited or deleted like any transaction. A deleted one does not come back.
- **Editing an item changes only what comes later.** Items can be paused, skipped once, or deleted;
  deleting one keeps its transactions. Resuming goes on from the first date from today on, without
  filling in the pause. One past its end date is listed as ended.
- Monthly, quarterly and yearly items keep their day: one set for the 31st falls on the last day of
  a shorter month, then on the 31st again.
- A move or upkeep between two currencies saves both amounts on the item and uses them each time.
- An item whose account is archived or not on this device adds nothing and waits under "Due now",
  saying why. An account's currency is fixed while an item names it.
- Being short of money does not stop an item: the account shows "Overspent" as it does today.

```
Added while you were away
  Salary             +€3,000   1 Dec   Bank
  Supermarket fund      €400   1 Dec   Bank to Groceries
                                           [OK]
Due now
  Electricity      about €60   Bank    [Enter amount] [Skip]
```

- **Where they are:** an account's page lists the items that use it. Summary has a "Repeating" page
  beside "All transactions", with all of them. An item opens on its own page: amount, accounts, how
  often, next date, end, and the transactions it made; Edit, Skip next, Pause or Resume, and Delete.
- Help says that items are added when the app is opened, and that it cannot notify while closed.

### Data

- A fourth synced list, `repeats`, under the same key. Data and backups without it read as none:

```
repeats: [{ id, kind: spend|income|move, name, notes, from?, to?, amount, toAmount?, category?,
            asset?, every: week|month|quarter|year, start, next, end?, varies?, paused?, updated }]
```

- `start` gives the day the later dates are counted from. `next` is the first date not yet handled,
  and moves on in the same write that adds or skips an occurrence. That is why a deleted one does
  not come back.
- An occurrence's id is `repeat-<item id>-<date>`, and it names its item in `repeat`. Two devices
  that add the same one then sync to one transaction; a random id would count it twice.
- Known limit: a device that opens before it has synced can add again an occurrence that was edited
  or deleted on another one.
- Release step: the Snaptic bot entry's `collections` gains `"repeats"`. Without it items stay on
  the device where they were made.

### Approaches

| Approach | Trade-off | Picked |
|---|---|---|
| **Add real transactions when due** | The past stays as it happened; nothing is added until the app opens | **Yes** |
| Work them out on each read | Nothing to catch up on; every total has to include them, and an edit could rewrite past months | No |
| Create a year ahead | Simplest; fills the lists with what has not happened, and a new price means many edits | No |

### Not included

Notifications while the app is closed, forecasts of future balances, and other intervals, such as
every two weeks.

## One currency for each record

Added 2026-12-26, approved by the user. People pay in the right currency, and a bank has already
converted a card payment, so the amount that matters is the one that left the account.

- **Every account, deal, asset and group keeps one currency, and every amount in it is typed in
  that currency.** "Paid in" and the exchange rate go from the forms of transactions, repeating
  items, loans, debts, investments and assets. No form there asks for a rate.
- **A second amount is asked only when a record joins two currencies**: a move between accounts, a
  deal's entry or an asset's buy, sale or upkeep through an account in another currency, a shared
  cost likewise, and completing a split into an account in another currency. Both amounts are
  typed: what left and what arrived. The second starts from the latest rate when there is one, can
  always be typed over, and must be filled in when there is none.
- **Shared bills keep "Paid in" and its rate** on an expense: friends pay in different currencies,
  and their payments do not pass through the user's bank.
- Totals over several accounts, in the heroes and Summary, are converted to the main currency as
  before.
- **A group and its assets share one currency.** Only assets in the group's currency can be put in
  it. A new asset made in a group takes its currency. A group's currency is fixed once it has an
  asset or a shared cost, and an asset's while it is in a group.

Data keeps its shape:

- `orig` is no longer written, except on a split's expense. A record that has one keeps it, and its
  page still shows "As entered". Its editor shows the amount as kept; saving with another amount
  removes `orig`, which would no longer be true. A formula typed for the original amount goes with
  it.
- An asset that is in a group of another currency, from earlier data or by sync, is left out of the
  group's figures, and the page says how many and why. It is not converted, and it can be taken out.

Approach: remove the choice from the forms and keep the stored shape. Converting old records to drop
`orig` was not picked: it would erase what was entered and gain nothing on screen.

## Data

New storage key `money-tracker-v2`. The workspace rule against new keys protects saved records;
here there are none to keep, and a new key stops old synced records mixing with the new shape.
The old key is ignored, and cleared by Erase. Restoring a backup in the old shape is refused with
a message. Data that cannot be read is still never overwritten. Three synced
collections, each an array of records keyed by `id`:

```
accounts: [{ id, type: "wallet"|"fund"|"loan"|"debt"|"investment"|"asset",
             name, color, currency, purpose, updated, archived?,
             target?, targetDate?                    fund
             person?, start?, terms?                 loan, debt, investment (terms as today)
             pawnOf?                                 debt: the asset's id
             market?: { price, date } }]             asset

moves:    [{ id, kind, date, from?, to?, amount, toAmount?, category?, parts?, asset?, split?,
             name, notes, updated, spread?, orig?, expr? }]

groups:   today's shape, plus account?, completed?; without archived

settings: { currency, categories: [{ name, color }], defaultAccount? }
```

- `amount` is always positive (`lose` has none, as the loss is worked out), in the
  currency of `from`, or of `to` when there is no `from`.
  `toAmount` is the amount in the currency of `to`, set only when the two differ. The rate is
  settled when the record is saved, so later rate changes never move an old amount.
- An account's currency is fixed once it has a movement.
- On upkeep, `asset` names the asset, and `toAmount` holds the amount in its currency when that
  differs.

| Kind | From | To | Counts as |
|---|---|---|---|
| `spend` | wallet, fund | – | Spending; by `parts` for a completed split |
| `income` | – | wallet, fund | Income |
| `move` | wallet, fund | wallet, fund | Nothing |
| `adjust` | the account, to lower it | the account, to raise it | Nothing |
| `lend` | wallet, fund or none; the debt | the loan or investment; wallet, fund or none | Nothing |
| `repay` | the loan or investment; wallet, fund or none | wallet, fund or none; the debt | Interest and fees only |
| `charge` | the debt | the loan or investment | Nothing until repaid |
| `buy` | wallet, fund or none | the asset | Nothing |
| `sell` | the asset | wallet, fund | Gain or loss |
| `lose` | the asset | – | Loss |

On `lend`, `repay` and `charge`, the first entry in a cell is for a loan or investment, and the
second for a debt.

Worked out on each read and never stored: balances, interest, schedules, overdue amounts, asset
status and results, split estimates, and the interest, fee, gain and loss lines in the totals.

A movement can arrive by sync without its account. The missing side is ignored in balances and
shown as "Removed account", and nothing fails.

## Approaches considered

| Approach | Trade-off | Picked |
|---|---|---|
| **One list of accounts, every movement stored once** | One model for every type; deal and split code has to read from it | **Yes** |
| New accounts, deals keep their own record | Less change to deals; two kinds of record to combine everywhere | No. It was preferred only to avoid converting saved deals |
| Add balances to today's data | Least work; deals still write copies that drift, and balances would drift with them | No |

## Constraints

- The interest engine's calculations (`src/lib/loans.ts`) and their tests stay as they are. An
  adapter builds the loan it expects from an account and its movements.
- The style, kit, Back, glass and offline rules in `AGENTS.md` stay in force.
- Money is worked out in minor units.
- `data/seed.js` is rewritten in the new shape with synthetic data, covering every account type.
- `AGENTS.md` and `README.md` change with the code: the invariants on the storage key, on
  migrations, and on transactions written by a split or loan are replaced by this model's rules.
- Release step: the app's Snaptic bot entry needs `state_key = "money-tracker-v2"` and
  `collections = ["accounts", "moves", "groups"]`, and the real seed needs the new shape.
  Without this nothing syncs.

## Build order

Each step leaves a working app.

1. **Accounts and Daily.** The new data model, account pages, balances, the overspent alert,
   category totals and the default account. Existing deals read and write the new model through the
   adapter, on today's screens, with the account now chosen per payment. Splits stop writing
   transactions.
2. **Finances.** The two warnings, then assets and pawning.
3. **Splits.** Covering account, estimate, Complete.

The Summary tab is redesigned afterwards, as its own project.

## Decided by the user

- Accounts are managed by users, with types that have their own logic.
- Wallets hold any daily money, typed by hand, banks and cards included. There is no credit card
  type.
- Wallets and funds may go below zero, with an alert pointing to ways out.
- A fund has no members, and its spending counts in the category totals.
- A purpose is a free description, not a field to choose or count by.
- A default account for daily spending, set in Daily.
- Split statuses, choosing the covering account at any time, the estimate, one transaction on
  completion, and no reopening.
- Both Finances warnings, upcoming debts first.
- Assets with a status, buy and sell prices, extra costs, and a latest market price used only for
  an estimate.
- No data migration.

## Calls made while writing

- Tabs are named Daily, Finances, Splits and Summary, in that order.
- Default categories are today's list, without "Shared" and "TNG Tech draw", plus Party,
  Maintenance, Repair, Tax, Contribution, Asset gain and Asset loss. The app writes Interest, Fees,
  Asset gain and Asset loss itself, so those four cannot be removed.
- Transactions can no longer be archived, only deleted. An archived one would still count in the
  balance while being hidden.
- A wallet or fund with movements can only be archived, not deleted, and only at a zero balance
  and while it covers no split in progress.
- Deleting a deal or an asset deletes its movements too, after an alert naming the balances that
  will change. An asset cannot be deleted while pawned; its upkeep stays as ordinary spending.
- In one account's totals, interest, fees and an asset's gain or loss belong to the account that
  paid or received the money. A lost asset belongs to no account and shows only in the overall
  totals.
- A split expense with no category counts as "Uncategorised".
- The transaction from a completed split can be renamed, moved to another date or account, or
  deleted. Its amounts are fixed.
- Movements dated in the future are listed, and count in the balance from their date.
- Pawn interest shows on the debt and is not part of the asset's result.

## Left to the builder

- Layout details within the kit, and wording beyond what is quoted here.
- File and function names, and how the derived totals are cached.
