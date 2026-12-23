# Money Tracker

A webxdc mini app for personal accounts, daily spending and income, shared bills (Halvsies-style
splits) and loans and investments made outside banks, in ten currencies.
Built with React 19, Vite 8 and Tailwind CSS v4, wearing
[Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) components. It runs offline
inside the messenger and keeps its data on the device. It is not a bank client: no account
numbers, no syncing with a bank.

## Style

- style: liquid-glass
- library: bilalgursen/liquid-glass@eb79ea7
- stamp: 2026-12-22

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
the source of truth for scope and the data model; the interest rules are in
`docs/brainstorms/finances-tab-requirements.md`. Its Finances warnings, assets and pawning are
not built yet: do not add their types or fields unprompted.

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
| `src/app.tsx` | Shell: header (or Snaptic's bar row) with the Settings gear, the views (kept mounted), the four-icon dock (Daily, Splits, Finances, Summary), pages and panes, toaster. Settings is not a tab: the gear or `,` opens it, Back or Escape returns |
| `src/components/*-view.tsx` | Daily, Splits, Finances, Summary, Settings, and an account's and a loan's page |
| `src/components/account-row.tsx` | The accounts strip at the top of Daily |
| `src/components/account-view.tsx`, `account-editor.tsx` | An account's page with the overspent alert; its editor and Set balance |
| `src/components/move-sheets.tsx`, `move-row.tsx` | A transaction's page and editor; its list row |
| `src/components/complete-split.tsx` | The pane that completes a split |
| `src/components/cross-field.tsx`, `money-fields.tsx`, `pickers.tsx` | The amount on the other side of a currency change, an editor's amount block, account and category options |
| `src/components/finances-view.tsx` | The Finances tab: Loans and Investments, band, filters, list |
| `src/components/loan-view.tsx` | A loan's or investment's page: what is owed, schedule, history, actions |
| `src/components/loan-entry-sheet.tsx` | The pane to record a payment, lend more or add a charge |
| `src/components/loan-editor.tsx`, `loan-terms-fields.tsx` | The deal's editor and its terms |
| `src/components/loan-sheets.tsx` | What the loan page and panes share (lookup, labels, entry words) |
| `src/components/*-sheet(s).tsx` | A record's page (`RecordPage`), its editor pane, an expense, About and Help |
| `src/components/record-page.tsx` | A record's page over the tab: Edit (or the one main action) and a ⋯ menu |
| `src/components/list-tools.tsx` | The band's tools row (the adapter's `ListTools`, with no + on the Archive or Completed shelf) and "Show more" |
| `src/components/icons.tsx` | The app's own line icons, drawn with `Line` from `@/ui` |
| `src/components/ask.tsx` | Every question and notice (`ask`, `choose`, `tell`, `confirmArchive`, `confirmDelete`): one glass alert |
| `src/components/liquid-glass/` | The kit, copied verbatim from bilalgursen/liquid-glass at the Style block's pin |
| `src/ui/` | The house adapter (`@/ui`), copied verbatim from the skill: Back, the `Back*` popups, `TitleBar`, `TabHero`, theme, `webxdc()`, tempo, toast warm-up, pane glass, shared icons, and every kit component app code uses |
| `src/lib/webxdc.ts` | Sharing a backup into the chat and picking a file, over `@/ui`'s `webxdc()` |
| `src/lib/model.ts` | Types, default categories, reading outside data (`parseState`), load and save (tested) |
| `src/lib/fixtures.ts` | Builders for tests: `account()`, `move()`, `state()`, `group()`, `expense()` |
| `src/lib/money.ts`, `money-draft.ts` | Currencies, minor units, the formula input, an editor's amount block (tested) |
| `src/lib/accounts.ts` | Balances, the default account, set balance, archive and delete rules (tested) |
| `src/lib/deals.ts`, `deal-draft.ts` | Deal account and moves to and from the engine's `Loan`; the account side of an entry being edited (tested) |
| `src/lib/bookings.ts` | What each move counts as: the spending and income lines (tested) |
| `src/lib/move-draft.ts` | The transaction editor's draft, its problems and the move it makes (tested) |
| `src/lib/splits.ts` | Shares, balances, settle-up, your share by category, which splits are open and who covers them (tested) |
| `src/lib/covering.ts` | A split and its account: the estimate, what stops Complete, completing (tested) |
| `src/lib/loans.ts` | Interest engine: balances, schedules, repayment splits, due soon, terms checks (tested) |
| `src/lib/ledger.ts` | Daily's list, filters and totals, a move's words, the Summary's months, the Finances band's loan totals (tested) |
| `src/lib/storage.ts` | The keys the app writes, the size line, Erase |
| `src/lib/fx.ts` | Exchange rates: fetched at most every 12 h, cached under `money-tracker-fx` |
| `src/lib/nav.ts` | Which pane is open (`Nav`) and what every view gets (`Ctx`) |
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
  messenger it fails quietly and the user types the rate. Nothing may depend on it.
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
- **An account's currency is fixed once it has a movement** (`currencyLocked`). A move's amounts
  carry no currency of their own, so changing it would re-read every past amount.
- **`orig` and `expr` on a deal's move describe the deal's side** (`origCur`, `writeEntry`).
  Reading them as the wallet's or fund's side shows the amount as entered at a wrong rate in a
  wrong currency, and an edit writes that back.
- **A deal's move is written only on the deal.** Its transaction page offers Open Loan, Open Debt
  or Open Investment, no Edit or Delete: the transaction editor does not know the deal's sides and
  would break the entry. For the same reason a deal's kind and currency are fixed once it has
  entries. An entry whose deal is gone has nowhere else to go, so its page offers Delete.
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
- **A currency code this copy does not know is kept as it is** (`isCode`, not `isCur`, when
  reading data). Replacing it with the main currency re-reads every amount, and the next save
  writes that back.
- **The Interest and Fees categories cannot be removed** (`SYSTEM_CATEGORIES`). A repayment
  books under those names, so without them it lands in a category the list does not have.
- **Amounts are worked out in minor units** (`minor()`, `shareCents()`): cents, or whole yen and
  dong. Floats summed in whole units drift, and a split's shares stop adding up to the bill.
- **`data/seed.js` is a classic script, loaded before the module.** Snaptic swaps in the real
  seed from `../_data/money-tracker/`; it must stay a plain file at `data/seed.js` in the build.
- **Every page, pane, alert and menu registers with `useBackScreen`** (`@/ui`):
  the messenger's Back leaves the one opened last, and its Close turns into Back only while one
  is open. A pane with unsaved changes asks first (`Sheet`); the alert closes through its
  controller (a synthetic Escape does not reach it). Menus come from `@/ui`'s `Back*` wrappers;
  `GlassSelect` has no `open` prop and stays outside. Anything left out makes Back close the
  whole app over it. A press on the alert counts as a press outside the pane under it, so
  `Sheet` ignores dismiss attempts while `asking()`; without that the pane asks its question
  twice.
- **A record's page stays open under the editor it opened** (`accountPageId`, `pageNav`,
  `groupPageId`, `loanPageId`), so Save or Cancel lands back on it. Opening the editor in its
  place would drop the user on the tab behind. An account's page likewise stays under a
  transaction, a deal (its `account`, kept by `fromAccount`) and Borrow opened from it.
- **Glass over the page is tinted; glass on a band is clear.** Every pane takes `PANE_GLASS`
  (tall ones `PANE_PLACE` too, so Snaptic's bar never covers a title); a record page's buttons
  are `material="tinted"` with `TINTED`, its ⋯ and the options trigger `data-glass-fill` with
  `TINTED_FILL`. Clear glass there showed the page it is meant to hide and mirrored page text
  in its rim. A record page also calls `usePageLock`, or a drag over its bar scrolls the list
  behind it.
- **Clear glass needs something to bend.** Over a flat panel use `material="tinted"` with a
  `bg-*` class. `GlassCard` is a small card over colour, never a layout box.

## Conventions

- Lint: `unicorn/no-array-sort` and `no-array-reverse` are off because every sorted array is a
  fresh copy and `toSorted()` needs ES2023, newer than some messenger web views.
- Lint: `unicorn/consistent-function-scoping` is off for `data/seed.js` alone: it is a classic
  script, so a helper moved out of its function would become a global of the page.
- A record opens on its `RecordPage`: one main action in sight (Edit, or Restore, or Open
  Loan / Debt / Investment; on a loan, Record repayment / payment / return; none on a completed
  split, which can only be deleted), every other action in
  its ⋯ menu, each confirmed by an alert. List rows only open the page.
- Every editor pane goes through `Sheet` (title, a body that scrolls inside it, footer of
  `GlassDialogClose` parts with a `value`). Save is a Close part whose `action` throws while the
  draft has a problem: the pane stays open and shows why.
- Files are kebab-case. Imports use the `@/` alias, never `../`.
- The kit's layout rules hold: rows of 40 or 48 px set by `size`, 8 px or more between glass
  buttons, icons (with `aria-label`) for actions and words for choices, one
  `GlassActionButton` per screen, `GlassSlideToConfirm` and `GlassActionButton` handed the
  promise of the real work, dialog copy written the way Apple writes an alert (Cancel first,
  verbs on the buttons, `alert` for a question that must be answered).
- No `window.confirm` / `alert` / `prompt`: they show nothing in Delta Chat on iOS. Ask with
  `GlassDialog alert` and `createConfirm()`.
- Dependencies are pinned exactly; `.npmrc` holds a 24-hour minimum release age and blocks
  install scripts.
- The app's research (`README.local.md`, `notes.md`, `sources.md`) is gitignored; real data
  lives in `../_data/<app>/`, never in this public repo.
- Release step: the app's Snaptic bot entry (`bot.toml`) needs
  `state_key = "money-tracker-v2"` and `collections = ["accounts", "moves", "groups"]`, and the
  real seed needs the new shape. Without this nothing syncs.
- Never `rm -rf`; use `trash`. Never `git push --force`.
