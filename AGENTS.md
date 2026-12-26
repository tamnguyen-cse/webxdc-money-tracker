# Money Tracker

A webxdc mini app for personal accounts, daily spending and income, shared bills (Halvsies-style
splits), loans and investments made outside banks, and things you own, in ten currencies.
Built with React 19, Vite 8 and Tailwind CSS v4, wearing
[Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) components. It runs offline
inside the messenger and keeps its data on the device. It is not a bank client: no account
numbers, no syncing with a bank.

## Style

- style: liquid-glass
- library: bilalgursen/liquid-glass@581f1af
- stamp: 2026-12-26

The `sync-app-style` skill's liquid-glass style (`styles/liquid-glass/` there): the kit in
`src/components/liquid-glass/`, the house adapter in `src/ui/`. To update, run that skill's
`style_status.py money-tracker` and follow its `styles/README.md` §5.

Global standards live in `~/.claude/CLAUDE.md`; under another harness, adopt the shared tier in
`~/Workspace/ai-harness` with its `init-harness` skill. This file overrides only where needed.
The vault's rules are `../../CLAUDE.md`; mini app platform docs are `../_docs/platform/`.
Before writing UI with the kit, read the `liquid-glass` skill (its `SKILL.md`,
`references/layout.md` and `references/components.md`), or https://liquidglass.onemorethink.dev/llms-full.txt
where that skill is not installed.

**Read `docs/brainstorms/accounts-redesign-requirements.md` before doing product work.** It is
the source of truth for scope and the data model.
`docs/brainstorms/account-list-and-asset-groups-requirements.md` replaces its layout of Daily and
Finances, and adds the Assets tab, All transactions and groups of assets; the interest rules are in
`docs/brainstorms/finances-tab-requirements.md`.

## Stack

React 19, Vite 8 (Rolldown), Tailwind CSS v4 (`@tailwindcss/vite`), TypeScript 7, Vitest,
oxlint, oxfmt, pnpm 11 on Node 22. The kit takes behaviour from UI SDK
(`@ui-sdk/core`, `@ui-sdk/react`), pinned at `0.1.0-beta.13`, the version the kit was built on.

## Commands

```bash
pnpm install     # after cloning; then `prek install`
pnpm dev         # local dev server; `pnpm dev --host` to open it on a phone on the same Wi-Fi
pnpm check       # typecheck, lint, format:check, test: the pre-commit gate
pnpm build       # production build into dist/, then copied to the app root (committed)
pnpm xdc         # build, then pack the root files, data/seed.js and LICENSE (build.sh)
```

## Layout

| Path | What |
|---|---|
| `src/app.tsx` | Shell: header (or Snaptic's bar row) with the Settings gear, the views (kept mounted), the dock (Daily, Finances, Assets, Splits, Summary), tab swipe and keys, the stacked pages (`Layer`) and forms, toaster. Settings is not a tab: the gear or `,` opens it, Back or Escape returns |
| `src/components/*-view.tsx` | Daily, Finances, Assets, Splits, Summary, Settings, All transactions, and an account's, a loan's, an asset's and a group's page |
| `src/components/daily-view.tsx` | The Daily tab: the wallets and funds, the default one first with its quick add (tested) |
| `src/components/move-list.tsx`, `ledger-view.tsx` | A list of transactions with search, filters, sort and totals (tested), on an account's page and on All transactions |
| `src/components/account-view.tsx`, `account-editor.tsx` | An account's page with the overspent alert; its editor and Set balance |
| `src/components/move-sheets.tsx`, `move-row.tsx` | A transaction's page and editor; its list row |
| `src/components/repeat-view.tsx`, `repeat-editor.tsx`, `repeat-fields.tsx` | A repeating item's card, page and the Repeating page; its editor; the Repeat rows it shares with the transaction editor (tested) |
| `src/components/due-panel.tsx` | Above the accounts in Daily: what was added on its own, and what is due and waits |
| `src/components/complete-split.tsx` | The form that completes a split |
| `src/components/cross-field.tsx`, `money-fields.tsx`, `pickers.tsx` | The amount on the other side of a currency change, an amount row and an expense's Paid in rows, account, category, asset and group options |
| `src/components/finances-view.tsx` | The Finances tab: loans, debts and investments as one list, its band by kind, filters |
| `src/components/finances-warnings.tsx`, `asset-row.tsx` | The warnings below the band; an asset in a list |
| `src/components/assets-view.tsx` | The Assets tab: the groups and the assets in none (tested) |
| `src/components/collection-view.tsx`, `collection-editor.tsx` | A group's page and card; its editor, New group and Choose assets |
| `src/components/asset-view.tsx` | An asset's page: status, figures, history, upkeep, actions |
| `src/components/asset-editor.tsx` | A new asset with its buy; an asset's name, colour, purpose and group |
| `src/components/asset-entry-sheet.tsx`, `asset-price.tsx` | The forms for its buy, sale or loss, and for its market price |
| `src/components/loan-view.tsx` | A loan's or investment's page: what is owed, schedule, history, actions |
| `src/components/loan-entry-sheet.tsx` | The form to record a payment, lend more or add a charge |
| `src/components/loan-editor.tsx`, `loan-terms-fields.tsx` | The deal's editor and its terms |
| `src/components/loan-sheets.tsx` | What the loan page and forms share (lookup, labels, entry words) |
| `src/components/*-sheet(s).tsx` | A record's page and editor page, an expense's form, About and Help |
| `src/components/ui.tsx` | The app's own form rows (`SelectRow`, `TabsRow`, `DateRow`, `NotesField`), `EntryList`, `MainButton`, over the `@/ui` ones |
| `src/components/list-filters.tsx` | The parts of a list's filter menu (Show, filters, Sort, Reset), the empty texts, rows per step |
| `src/components/icons.tsx` | The app's own line icons, drawn with `Line` from `@/ui` |
| `src/components/remove.ts`, `move-actions.ts` | The delete alert of an account, deal or asset, which offers Archive (tested); deleting a transaction, and which deal or asset owns one |
| `src/components/liquid-glass/` | The kit, copied verbatim from bilalgursen/liquid-glass at the Style block's pin |
| `src/ui/` | The house adapter (`@/ui`), copied verbatim from the skill: record and editor pages, dialogs, alerts, pickers, lists, swipes, keys, Back, `TitleBar`, `TabHero`, theme, `webxdc()`, and every kit component app code uses |
| `src/lib/webxdc.ts` | Sharing a backup into the chat and picking a file, over `@/ui`'s `webxdc()` |
| `src/lib/model.ts` | Types, default categories, reading outside data (`parseState`), load and save (tested) |
| `src/lib/fixtures.ts` | Builders for tests: `account()`, `move()`, `state()`, `group()`, `expense()` |
| `src/lib/money.ts`, `money-draft.ts` | Currencies, minor units, the formula input, an amount in its record's currency, an expense's amount and rate (tested) |
| `src/lib/accounts.ts` | Balances, the default account, set balance, archive and delete rules (tested) |
| `src/lib/deals.ts`, `deal-draft.ts` | Deal account and moves to and from the engine's `Loan`, pawn debts included; the account side of an entry being edited (tested) |
| `src/lib/assets.ts` | An asset's records: status, gain or loss, result, estimate; writing and removing them (tested) |
| `src/lib/collections.ts` | Groups of assets: members, figures, archive and delete rules, what a cost can be booked on (tested) |
| `src/lib/warnings.ts` | The two Finances warnings, in words, across currencies (tested) |
| `src/lib/bookings.ts` | What each move counts as: the spending and income lines (tested) |
| `src/lib/move-draft.ts` | The transaction editor's draft, its problems and the move it makes (tested) |
| `src/lib/repeats.ts` | Repeating items: their dates, adding what is due, waiting, skipping, pausing, editing (tested) |
| `src/lib/use-due.ts`, `notice.ts` | When the due check runs; the device's own list of what it added (tested) |
| `src/lib/splits.ts` | Shares, balances, settle-up, your share by category, which splits are open and who covers them (tested) |
| `src/lib/covering.ts` | A split and its account: the estimate, what stops Complete, completing (tested) |
| `src/lib/loans.ts` | Interest engine: balances, schedules, repayment splits, due soon, terms checks (tested) |
| `src/lib/ledger.ts` | The list of transactions, its filters and totals, a move's words, the Summary's months, the loan and asset totals of the bands (tested) |
| `src/lib/storage.ts` | The keys the app writes, the size line, Erase |
| `src/lib/fx.ts` | Exchange rates: fetched at most every 12 h, cached under `money-tracker-fx` |
| `src/lib/errors.ts` | What is wrong with a form, by field (tested) |
| `src/lib/nav.ts` | Which page or form is open (`Nav`), what every view gets (`Ctx`), the pages a record was opened from (`Under`: `underOf`, `fromPage`, `carried`) and the page in sight (`topPage`) |
| `src/lib/use-app-data.ts` | React state over localStorage, saving on every change |
| `data/seed.js` | The starting data of a fresh install (`window.MT_SEED`), synthetic sample only; `public/data` links to it for the dev server |
| `public/icon.png` | A symlink to `icon.png`, so the page can show it in dev and in the build |
| `manifest.toml`, `icon.png` | The `.xdc`'s name and icon; `build.sh` puts them at its root |

## Domain invariants — do not violate

- **Never edit `src/components/liquid-glass/` or `src/ui/`.** Customise the glass only through
  props, `className` and `--glass-tint`, as the kit's skill requires. Both folders are copied
  whole from the skill when the Style block moves; an edit is lost on the next copy, so a
  change the app needs goes into the skill's adapter with a changelog entry.
- **App code imports glass only from `@/ui`**, never `@/components/liquid-glass*`; the
  `no-restricted-imports` rule refuses it outside `src/ui/`. The adapter is the one place a kit
  update is absorbed, so a direct import is code the next kit update breaks app by app.
- **The kit is why three TypeScript flags are off** (`noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`): its source does not
  compile with them. Turn them back on only if the kit does. oxlint, oxfmt and prek skip the
  kit's folder for the same reason.
- **Every view stays mounted; switching tabs only hides the others.** Mounting a view builds
  its glass again (WebGL views, and a context of their own for the switch, checkbox and slider)
  while the tab lens is still travelling, which stutters on a phone.
- **A toast waits for the dialog it follows to close** (`AFTER_DIALOG_MS`), and the toast's
  page lean is warmed while idle (`useWarmToasts`). Two glass motions in the same frames, or a
  first toast that builds its WebGL context mid-motion, stutter on a phone.
- **`base: ""` and the `plain-relative-paths` plugin in `vite.config.ts` stay.** The messenger
  serves the `.xdc` from its own root, where absolute paths load nothing, and the Snaptic packer
  refuses a leading `./`.
- **The app is offline.** webxdc blocks the network: no CDN, no web fonts, no remote images.
  The one request is `src/lib/fx.ts`'s exchange rates, which only a browser gets; inside the
  messenger it fails quietly and the user types both amounts, or an expense's rate. Nothing may depend on it.
- **Stored text that fails to parse, or is not this app's data, is never overwritten.**
  `useAppData` shows the error and keeps changes in memory, so that copy survives until it is
  handled.
- **The data lives under `money-tracker-v2`, and every load path reads it through `parseState`**
  (first load, the seed, Restore a backup). The app was not released when this shape was made, so
  it has no migrations. A later shape change after release adds a versioned migration there and
  keeps the key; a new key or a changed shape in place strands every phone's data.
- **A movement is stored once**, as one move with a `from` and a `to`. A second record for the
  other side, or a copy on the deal, drifts from the first and counts the money twice.
- **Balances, interest and totals are derived, never stored** (`balances`, `loanState`,
  `bookings`), and so are a deal's schedule, overdue amounts and repayment splits. A stored
  figure goes stale the moment an earlier move is edited or one arrives by sync.
- **An asset's status is never stored**, nor its gain, loss, result or estimate
  (`assetState`). They follow from its buy, its sale or loss and its pawn debts; a stored status
  disagrees with the money as soon as one of those is deleted or arrives by sync.
- **An asset's sale and its loss share the id `end-<asset id>`** (`writeAssetEntry`). One device
  can sell it while another marks it lost; with random ids both sync and both are booked.
- **Not redeemed is one record, the loss, and the debt's closing is worked out from it**
  (`dealOf`). A closed flag on the debt would be a second record that can arrive without the
  loss, or the loss without it, leaving a lost asset with its debt still owed.
- **Read deals through `dealState` or `openDeals`**, not `loanState` over every deal. The engine
  does not know `closed`, so a debt that is closed reads as owed, due and overdue.
- **`closed` is not "not redeemed": `isUnredeemed` is.** A repayment can arrive after the loss
  and pay the debt off. `isUnredeemed` decides the "Not redeemed" words, which debt is deleted
  with its asset and which cannot be deleted alone; going by `closed` mislabels a repaid debt
  and deletes it. Any closed debt's history stays read-only.
- **A pawn debt is in its asset's currency.** The loss is the buy price minus what is still owed,
  and there is normally no exchange rate in the messenger to set one currency against another.
- **The loss uses `unpaidBase`, not `LoanState.base`.** With compounding, `base` also holds
  interest, which would make the loss smaller than the money that was never paid back.
- **A sale or loss books nothing until its buy, its asset and the account that was paid are
  here** (`bookings`). Records arrive by sync one at a time; without the buy the whole sale
  price would read as a gain.
- **The market price never reaches a balance or a total**, and what is worked out from it says
  "about". It is a guess the user typed; added up, it reads as money they have. The one sum it
  reaches is a group's estimate ("If all sold now"), on the group's page only.
- **A group of assets is an account of type `collection`, and its figures are never stored**
  (`collectionState`). They follow from its assets and costs, and a stored one is wrong as soon as
  one of those changes or arrives by sync. `Group` in the code is a split.
- **An owned asset with no market price leaves a group's estimate on both sides**, its cost as well
  as its value. With only the cost left in, the estimate shows a loss that is not there.
- **An asset keeps the id of a group that is not on this device** (`collection`), and lists as one
  in no group. The group may still arrive by sync; an edit that dropped the id would empty it.
- **A shared cost is a `spend` that names the group in `asset`.** Look up what a cost is booked on
  with `costTarget`, not `assetById`, which would call the group a removed asset and ask to choose
  it again on every edit.
- **An archived group holds nothing still owned** (`collectionArchiveProblem`, `endDeleteProblem`),
  so a sale or loss inside it cannot be deleted. The asset would be owned again out of sight.
  This holds on one device: a sync can still bring such an asset, which then shows only on the
  group's page and in a search of the Archive shelf.
- **All transactions and an account's page list only money that moved through a wallet or fund**,
  and All transactions says so under its list. Without the note, a loan entry on no account or an
  asset already owned looks lost.
- **A sale, a loss, a new pawn and a market price are not dated after today; a sale or loss is
  not before the buy, the start of its latest pawn, or the last repayment of one paid off; a buy
  is not after its earliest pawn or its end** (`assetEntryProblem`). The status changes at once
  while the money waits for its date, so the two disagree; a date before the buy or the pawn
  books the gain or loss in the wrong month, and a loss before the payoff closes a repaid debt.
- **Debts are compared with wallets only, and unlike currencies are never compared**
  (`warnings.ts`). Funds are set aside and money owed to you may not come; counting either, or
  adding currencies without a rate, says there is enough when there is not.
- **Every amount is typed in its record's own currency** (`amountText`, `amountResult`); only a split's
  expense has "Paid in" and a rate (`MoneyDraft`). A record that joins two currencies asks for both
  amounts. The bank has already converted a payment, so an amount worked out from a rate does not
  match the balance it left.
- **An account's currency is fixed once it has a movement, and a group's once it has an asset or a
  shared cost** (`currencyLocked`). A move's amounts carry no currency of their own, so changing it
  would re-read every past amount.
- **`orig` is written only on a split's expense, and an older move keeps the one it has while its
  amount and currency stay** (`amountResult`), its formula too. Kept beside another amount, "As
  entered" says something that never happened; dropped by an edit of the name, what was entered is
  lost.
- **`orig` and `expr` on a deal's or an asset's move describe that side** (`origCur`, `writeEntry`,
  `keptOf`). Reading them as the wallet's or fund's side shows the amount as entered at a wrong rate
  in a wrong currency, and an edit writes that back.
- **An asset in another currency than its group is left out of the group's figures and counted**
  (`collectionState`), never converted. The forms keep them apart, but earlier data or a sync can
  bring one; there is normally no rate, and added as it is it would be read as the group's money.
- **A deal's move is written only on the deal.** Its transaction page offers Open loan, Open debt
  or Open investment, no Edit or Delete: the transaction editor does not know the deal's sides and
  would break the entry. For the same reason a deal's kind and currency are fixed once it has
  entries. An entry whose deal is gone has nowhere else to go, so its page offers Delete.
- **An asset's buy, sale and loss are written only on the asset.** Their transaction page offers
  Open asset, no Edit or Delete, for the same reason. One whose asset is gone offers Delete.
- **Only completing a split writes a move, and only one; a settle-up never does.** A share
  copied into the accounts while the split can still change stays behind when it does, and a
  settle-up would read as spending or income.
- **A completed split's transaction has the id `split-<split id>`.** Two devices that complete
  the same split offline then sync to one transaction; a random id would spend the share twice.
- **That transaction's amounts and parts are fixed, and so is the completed split.** Its
  `parts` are the breakdown of a split that can no longer change; an edited amount would stop
  matching them, and Summary books the parts, not the amount. It can only move to an account
  in the same currency, or the figures would be re-read in another one. The one exception:
  completing the split again replaces them (or removes the transaction, at a zero share),
  keeping its name and notes. A split syncs as one record and the later edit wins, so one
  completed on this device can be in progress again with the transaction still here; kept as it
  was, it holds the old share and nothing can correct it. Until then the estimate adds it back,
  or the share counts twice.
- **A split's estimate is never stored or added to a total.** It is your share so far, not money
  that has moved; stored it goes stale at the next expense, and totalled it counts spending that
  completing books again.
- **A split syncs as one record**, expenses, payments and covering account included. Two devices
  that edit it offline keep one of the two edits, so nothing may rely on both arriving: keeping
  an expense or payment as a record of its own would need a new collection, not a silent merge.
- **Adding or skipping an occurrence and moving the item's `next` on are one write** (`addDue`,
  `recordDue`, `skipNext`). `next` is the only record of what was handled: moved on apart from it,
  a deleted occurrence comes back, or a due one is never added.
- **An occurrence has the id `repeat-<item id>-<date>`**, the date it was due and not the one it was
  saved with. Two devices that add the same one then sync to one transaction; a random id counts
  it twice.
- **An item's dates are counted from `start`** (`firstFrom`), never from the date before. After one
  February, counting on from the 28th would lose the 31st for good.
- **The due check never runs on data that failed to load, and a second run changes nothing**
  (`useDue`, `hasDue`). It runs on each open and each change, so anything it did twice would be
  booked twice.
- **An item that names an account, asset or group fixes its currency and keeps the account**
  (`currencyLocked`, `deleteProblem`), and waits while one is archived or not here (`waitReason`).
  Its amounts carry no currency of their own, and money added to an account put away is not seen.
- **What the due check added is this device's own list** (`money-tracker-added`), never in the
  data. Synced, one device's OK would hide the notice on another.
- **A currency code this copy does not know is kept as it is** (`isCode`, not `isCur`, when
  reading data). Replacing it with the main currency re-reads every amount, and the next save
  writes that back.
- **The Interest, Fees, Asset gain and Asset loss categories cannot be removed**
  (`SYSTEM_CATEGORIES`). A repayment or an asset's end books under those names, so without them
  it lands in a category the list does not have.
- **Amounts are worked out in minor units** (`minor()`, `shareCents()`): cents, or whole yen and
  dong. Floats summed in whole units drift, and a split's shares stop adding up to the bill.
- **`data/seed.js` is a classic script, loaded before the module.** Snaptic swaps in the real
  seed from `../_data/money-tracker/`; it must stay a plain file at `data/seed.js` in the build.
- **Every page, form, alert and menu comes from `@/ui`**, which registers it with
  `useBackScreen`: the messenger's Back leaves the one opened last, and its Close turns into Back
  only while one is open. `GlassSelect` has no `open` prop and stays outside. A page or dialog of
  the app's own makes Back close the whole app over it, and skips the discard question.
- **A record's page stays mounted under the editor it opened** (`accountPageId`, `pageNav`,
  `groupPageId`, `loanPageId`, `assetPageId`, `collectionPageId`, `repeatPageId`, `ledgerOpen`, `repeatsOpen`), so Save or Back lands on it where it was scrolled.
  An account's page likewise stays under a transaction, a deal, an asset and Borrow opened from it,
  an asset's page under a transaction and a deal opened from it, a group's page under an asset and
  a shared cost, a repeating item's under what it made, and All transactions or Repeating under all
  of these. `Nav` carries them as `account`, `asset`, `collection`, `repeat`, `ledger` and `repeats`
  (`Under`), read by `underOf` and kept by `fromPage` and `carried`; a
  `go` that drops one, or lists them by hand and misses one, closes the pages underneath.
- **Only the top page is visible** (`Layer` in `app.tsx`, from `topPage`). Glass buttons at the same
  place in two pages melt into one body, which smears Save over a hidden Edit. A new kind of `Nav`
  needs its line in `TOP_PAGE`.
- **Glass over the page is tinted or filled; glass on a band is clear.** `@/ui`'s pages, dialogs and
  `GlassSelect` do this. Clear glass there shows the page it is meant to hide.
- **Clear glass needs something to bend.** Over a flat panel use `material="tinted"` with a
  `bg-*` class. `GlassCard` is a small card over colour, never a layout box.

## Conventions

- Lint: `unicorn/no-array-sort` and `no-array-reverse` are off because every sorted array is a
  fresh copy and `toSorted()` needs ES2023, newer than some messenger web views.
- Lint: `unicorn/consistent-function-scoping` is off for `data/seed.js` alone: it is a classic
  script, so a helper moved out of its function would become a global of the page.
- UI patterns are the `sync-app-style` skill's `styles/liquid-glass/RULES.md`; its
  `rules_check.py money-tracker` must have nothing to fix.
- An account, transaction, split, deal or asset opens on its `RecordPage` and is edited on an
  `EditorPage`. What is entered on one of those pages (an expense, a payment, a sale, a price, a
  balance) is a `FormDialog`. The page's frequent action is a `MainButton` under its first panel:
  Record repayment / payment / return, Add transaction, Add expense, Add upkeep, Add asset, Repay
  the debt, Open loan / debt / investment / asset. The default account's row in Daily has Add
  transaction too, and it goes whenever that row does. A completed split, a debt closed by its asset's loss and a transaction owned
  by a deal or an asset have no Edit.
- Entries inside a record (expenses, payments, a deal's history, a sale or loss) are deleted by the
  ✕ on their line of the page, never from their form.
- Daily, Finances, Assets and Splits offer Layout on a wide screen (`useListLayout`, `LAYOUT_KEY`). Every list of
  transactions stays in one column at any width, so amounts and dates line up.
- A form reports what is wrong by field (`Errors`): Save marks every bad field and stays open.
  Something that belongs to no field shows as `FormError`.
- Files are kebab-case. Imports use the `@/` alias, never `../`.
- The kit's layout rules hold: rows of 40 or 48 px set by `size`, 8 px or more between glass
  buttons, icons (with `aria-label`) for actions and words for choices, one
  `GlassActionButton` per screen, `GlassSlideToConfirm` and `GlassActionButton` handed the
  promise of the real work, dialog copy written the way Apple writes an alert (Cancel first,
  verbs on the buttons, `alert` for a question that must be answered).
- No `window.confirm` / `alert` / `prompt`: they show nothing in Delta Chat on iOS. Ask with
  `ask`, `tell`, `choose` or `confirmDelete` from `@/ui`.
- Dependencies are pinned exactly; `.npmrc` holds a 24-hour minimum release age and blocks
  install scripts.
- The app's research (`README.local.md`, `notes.md`, `sources.md`) is gitignored; real data
  lives in `../_data/<app>/`, never in this public repo.
- Release step: the app's Snaptic bot entry (`bot.toml`) needs
  `state_key = "money-tracker-v2"` and `collections = ["accounts", "moves", "groups", "repeats"]`, and the
  real seed needs the new shape. Without this nothing syncs; without
  `"repeats"` alone, repeating items stay on the device where they were made.
- Never `rm -rf`; use `trash`. Never `git push --force`.
