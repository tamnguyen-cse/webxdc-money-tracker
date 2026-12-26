# Account list and asset groups: requirements

Date: 2026-12-26 · Status: approved 2026-12-26

Replaces, in `accounts-redesign-requirements.md`, the layout of Daily and Finances and the place of
assets in Finances. Its account types, money rules and data model still apply, with the additions
under *Data* here.

## Intent

A person may have ten wallets and funds and as many loans. Finding one by scrolling cards sideways
is slow, and the heroes of Daily and Finances hold things no other mini app puts there. Assets are
things you own, not accounts, yet they sit beside loans and investments. And someone who collects
cameras cannot see what the collection as a whole has cost or earned.

After this change each tab is the shared hero over one list, transactions are added inside an
account, assets have their own tab, and assets can be grouped with their figures added up.

## Goals

- R1. Every tab's hero holds only what the other liquid-glass apps' heroes hold: title, figures,
  and the search, Filters and + row (Summary keeps its month picker).
- R2. Daily is a vertical list of wallets and funds. An account's transactions are on its page.
- R3. Transactions are added from an account's page, or by quick add for the default account.
- R4. Searching transactions over all accounts stays possible, from Summary.
- R5. Finances holds deals with a person: loans, debts and investments. Assets have a tab.
- R6. Assets can be grouped. A group shows what it cost, what came back and what was gained,
  shared costs included.

## Non-goals

- Shares, crypto, or anything bought and sold in parts.
- An asset in several groups, or groups inside groups.
- Market price history, budgets, or redesigning Summary beyond the new button.
- Storing assets apart from accounts.

## What would make it a failure

- A cost counted twice, or a camera still owned reading as a loss.
- A typed market price reading as real money.
- Saved data or a backup that no longer opens.

## Approaches considered

| Approach | Trade-off | Picked |
|---|---|---|
| **Change the screens; keep assets in the stored account list** | Saved data, backups, sync settings and all money rules stay valid; the split shows only on screen | **Yes** |
| Store assets in a list of their own | Storage matches the idea; saved data needs converting, sync settings must change at the same moment, and every buy, sale and pawn looks in two places | No |

The user was told the first would be used unless they objected, and did not object.

## Daily

```
Daily
[ hero: totals · search accounts · filters · + ]
Bank   Default                €1,900
[ + Add transaction ]
Cash                            €120
Household  Fund               €1,250
```

- The hero keeps its four figures. The account cards and "New account" card go. The lines on
  archived money and missing exchange rates move below the hero.
- + adds an account. Search looks in an account's name and purpose.
- Filters: Show (Active, Archive), Type (Wallet, Fund), Sort, Layout, Reset.
- A row shows the name, balance, type, Default, "Overspent" when below zero, "about X after
  splits" as today, and the purpose. It opens the account's page. Its ✕ deletes or archives by
  today's rules.
- **The default account is always first**, whatever the sort. "Add transaction" sits directly
  under it and opens a new spending with that account chosen; saving returns to Daily. When search,
  a filter or the Archive shelf hides the account, the button is hidden too. With no default there
  is no button.

## An account's page

- "Add transaction" is the main button under the first panel, with this account chosen. Saving
  returns to the page. An archived account has none.
- Its transactions get search and Filters: Type, Category, Month, Sort, Reset. While anything is
  narrowed, the line with the count and the in and out totals shows, as in Daily today.
- Everything else on the page stays.

## Summary: All transactions

- An "All transactions" button under Summary's hero opens a full page with what Daily's list
  offers today: every wallet and fund's transactions, archived accounts included, search, the
  filters Type, Account, Category and Month, Sort, and the totals line.
- It has no add button: a transaction is added in an account.
- **It lists only money that moved through a wallet or fund**, as Daily does today. A deal's entry
  "Not from an account", an asset "Already owned", a charge and a lost asset are not in it; they
  are on their deal's or asset's page. A short note under the list says so, and so does Help.
- Opening a transaction and going back returns to this page, with its search, filters and scroll
  position kept. The same holds after editing or deleting the transaction.

## Finances

- One list of loans, debts and investments. The switch becomes a Kind filter: All, Lent, Borrowed,
  Invested. Show, Sort, Layout and Reset stay.
- Hero figures: owed to you, you owe, invested (the "put in" figure), overdue. With Kind on
  Invested they are today's four investment figures; on Lent or Borrowed, today's four loan ones.
  With Kind on All, overdue counts investments too, so it matches the Overdue pills in the list.
- The two warnings keep their rules and wording, and move to just below the hero.
- + starts a deal of the kind the filter shows, Lent when it shows all.

## Assets

The dock is Daily, Finances, Assets, Splits, Summary, and the number keys follow it.

```
Assets
[ hero: totals · search · filters · + ]
Cameras     5 owned · 3 sold     +€250 on sold
Motorbike   Owning                      €2,000
Gold ring   Pawned                        €600
```

- The hero keeps today's two figures (paid for them, pawned), counting grouped assets too.
- The list holds groups and the assets in no group, sorted together. An asset in a group is on its
  group's page, not in this list.
- Search also finds assets inside groups, and shows each with its group's name.
- Show has Active and Archive. The shelf holds archived groups and every archived asset, a grouped
  one with its group's name.
- + adds an asset. Its editor has an optional Group, with "+ New group" beside it.
- An asset's page and rules do not change, apart from a Group row and the crumb "Assets".

### A group's page

```
Cameras
Spent             €4,380   buying, upkeep and shared costs
Shared costs        €180   film, bags, insurance
Got back          €1,500   from the 3 sold
Gain on sold       +€250   they cost €1,250
Still owned       €2,950   what the other 5 cost
If all sold now   about +€220
[ Add asset ]
Assets: Leica M6 · Canon AE-1 · …
Shared costs: Film €30 · Insurance €150
```

Every figure counts all the group's assets, archived ones included, in the group's currency:

| Figure | How it is worked out |
|---|---|
| Spent | Buy prices + upkeep + shared costs |
| Shared costs | Spending recorded on the group itself |
| Got back | Sale prices, plus the pawn money kept on an asset not redeemed |
| Gain on sold | The sum of the results of sold and lost assets, as each asset's page shows it: upkeep included, shared costs not. Reads "Gain on sold or lost" once one is lost |
| Still owned | Buy price + upkeep of assets owned or pawned |
| If all sold now | Got back + market prices of those still owned − Spent |

- Spent is always the cost of the ended assets + Still owned + Shared costs. In the example,
  1,250 + 2,950 + 180 = 4,380; and with market prices of €3,100, 1,500 + 3,100 − 4,380 = +220.
- **An owned asset with no market price is left out of "If all sold now" on both sides**, its cost
  as well as its value, and the page says how many are left out. Keeping only the cost would show a
  loss that is not there. With no price on any owned asset the row reads "—".
- **Once nothing is still owned**, that row becomes "Result", Got back − Spent, without "about".
- The estimate appears on the group's page only: never in a balance, a hero or Summary.
- A group and its assets share one currency (`accounts-redesign-requirements.md`, *One currency for
  each record*). An asset in another one, from earlier data or by sync, is left out of every figure,
  and the page says so. An asset whose buy has not arrived by sync is treated alike.
- Upkeep and shared costs count from their date, so ones dated ahead are not in the figures yet.
- A pawn debt and its interest are not part of the figures, as on an asset's page.

What it offers:

- "Add asset" is the main button and opens a new asset with the group chosen.
- ⋯ holds "Add shared cost", "Choose assets" and Delete. Choose assets is a list of tick boxes over
  assets, to put ones already recorded into the group; one that is in another group says so, and
  ticking it moves it. Only assets in the group's currency are listed.
- **A shared cost is ordinary spending** with the group chosen in place of an asset. It is paid from
  an account, has a category, and counts once in the month's spending. The transaction editor's
  asset picker lists groups too.
- Name, colour, currency and an optional purpose are edited on its editor page. The currency is
  fixed once the group has an asset or a shared cost.
- **Deleting a group deletes no asset and no transaction.** Its assets become ungrouped and its
  shared costs stay as spending. The alert says so.
- A group can be archived once it holds nothing still owned. An archived group takes no new assets
  or shared costs until restored, and a sale or loss inside it cannot be deleted until then: the
  asset would be owned again in a group that is put away.

## Data

The key stays `money-tracker-v2` and the synced lists stay the same three, so saved data, backups
and the bot's settings need no change. Additions to `accounts`:

- A group is a record of a new type, `collection`: id, name, color, currency, purpose, updated,
  archived. "Group" already means a split in the code; the screen says "Group".
- An asset has an optional `collection`, the id of its group.
- A shared cost is a `spend` whose `asset` is the group's id. `toAmount` is the amount in the
  group's currency when that differs, as for upkeep.

Rules:

- Group figures are worked out on each read, never stored.
- An asset that names a group not on this device is shown as ungrouped, and keeps the id: the group
  may still arrive by sync. A shared cost whose group is missing stays ordinary spending.
- A copy of the app from before this change leaves the new type and field untouched.
- Counts in Settings name assets and groups apart from accounts.

## Constraints

- `AGENTS.md` invariants and the liquid-glass `RULES.md` stay in force; `rules_check.py
  money-tracker` has nothing to fix.
- Search and Filters inside a page are new to the shared style, whose tools are clear glass made
  for a hero. The rule and a tinted variant go into the `sync-app-style` skill first and are then
  copied into the app: `src/ui/` is never edited here.
- The invariant "the market price never reaches a balance or a total" gains one exception, the
  group's estimate, and `AGENTS.md` says so. Its Layout and Conventions change with the code, as do
  `README.md` and the in-app Help.
- `data/seed.js` gains a synthetic group with owned and sold assets and a shared cost.
- Money is worked out in minor units.

## Build order

Each step leaves a working app.

1. An account's page gets add, search and filters; Summary gets All transactions.
2. Daily becomes the account list with quick add.
3. Assets get their tab; Finances becomes one list with its warnings below the hero.
4. Asset groups.

## Decided by the user

- Heroes match the other apps; accounts are a vertical list; transactions are added inside an
  account, with quick add for the default one.
- Searching all transactions lives in Summary. Records that used no wallet or fund stay out of it,
  with a note to say so.
- Assets are kept apart from loans, debts and investments.
- Assets can be grouped, to see what a collection cost and gained, shared costs included.

## Calls made while writing

- + stays in the hero, as in every other app, and adds what the tab lists.
- Finances is one list with a Kind filter, not a switch.
- One group per asset; sold, lost and archived assets still count.
- How assets without a market price are treated, when a group can be archived, and what deleting
  one does.
- An archived group blocks deleting a sale or loss inside it; overdue counts investments when all
  kinds show.
- "Choose assets", so that things already recorded need no re-entry.

## Left to the builder

- Icons, tones, wording beyond what is quoted here, and layout within the kit and `RULES.md`.
- File and function names, and how the new pages fit the navigation.
