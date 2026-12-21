# Money Tracker

A webxdc mini app for personal income, expenses, transfers, shared bills (Halvsies-style
splits) and loans and investments made outside banks, across accounts and ten currencies.
Built with React 19, Vite 8 and Tailwind CSS v4, wearing
[Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) components. It runs offline
inside the messenger and keeps its data on the device. It is not a bank client: no account
numbers, no syncing with a bank.

## Style

- style: liquid-glass
- library: bilalgursen/liquid-glass@eb79ea7
- stamp: 2026-12-20.2

The `sync-app-style` skill's liquid-glass style (`styles/liquid-glass/` there): the kit in
`src/components/liquid-glass/`, the house adapter in `src/ui/`. To update, run that skill's
`style_status.py money-tracker` and follow its `styles/README.md` §5.

Global standards live in `~/.claude/CLAUDE.md`; under another harness, adopt the shared tier in
`~/Workspace/ai-harness` with its `init-harness` skill. This file overrides only where needed.
The vault's rules are `../../CLAUDE.md`; mini app platform docs are `../_docs/platform/`.
Before writing UI with the kit, read the `liquid-glass` skill (its `SKILL.md`,
`references/layout.md` and `references/components.md`), or https://liquidglass.onemorethink.dev/llms-full.txt
where that skill is not installed.

## Stack

React 19, Vite 8 (Rolldown), Tailwind CSS v4 (`@tailwindcss/vite`), TypeScript 7, Vitest,
oxlint, oxfmt, pnpm 11 on Node 22. The kit takes behaviour from UI SDK
(`@ui-sdk/core`, `@ui-sdk/react`), pinned at `0.1.0-beta.13`, the version the kit was built on.

## Commands

```bash
pnpm install     # after cloning; then `prek install`
pnpm dev         # local dev server; `pnpm dev --host` to open it on a phone on the same Wi-Fi
pnpm check       # typecheck, lint, format:check, test: the pre-commit gate
pnpm build       # production build into dist/
pnpm xdc         # build, then pack dist/ with manifest.toml, icon.png, LICENSE (build.sh)
```

## Layout

| Path | What |
|---|---|
| `src/app.tsx` | Shell: header (or Snaptic's bar row) with the Settings gear, the views (kept mounted), the four-icon dock (Transactions, Splits, Finances, Summary), pages and panes, toaster. Settings is not a tab: the gear or `,` opens it, Back or Escape returns |
| `src/components/*-view.tsx` | Transactions, Splits, Finances, Summary, Settings |
| `src/components/finances-view.tsx` | The Finances tab: Loans and Investments, band, filters, list |
| `src/components/loan-view.tsx` | A loan's or investment's page: what is owed, schedule, history, actions |
| `src/components/loan-entry-sheet.tsx` | The pane to record a payment, lend more or add a charge |
| `src/components/loan-editor.tsx`, `loan-terms-fields.tsx` | The deal's editor and its terms |
| `src/components/loan-sheets.tsx` | What the loan page and panes share (lookup, labels, entry words) |
| `src/components/*-sheet(s).tsx` | A record's page (`RecordPage`), its editor pane, an expense, About and Help |
| `src/components/record-page.tsx` | A record's page over the tab: Edit (or the one main action) and a ⋯ menu |
| `src/components/list-tools.tsx` | The band's tools row (the adapter's `ListTools`, with no + on the Archive shelf) and "Show more" |
| `src/components/icons.tsx` | The app's own line icons, drawn with `Line` from `@/ui` |
| `src/components/ask.tsx` | Every question and notice (`ask`, `choose`, `tell`, `confirmArchive`, `confirmDelete`): one glass alert |
| `src/components/liquid-glass/` | The kit, copied verbatim from bilalgursen/liquid-glass at the Style block's pin |
| `src/ui/` | The house adapter (`@/ui`), copied verbatim from the skill: Back, the `Back*` popups, `TitleBar`, `TabHero`, theme, `webxdc()`, tempo, toast warm-up, pane glass, shared icons, and every kit component app code uses |
| `src/lib/webxdc.ts` | Sharing a backup into the chat and picking a file, over `@/ui`'s `webxdc()` |
| `src/lib/model.ts` | Data model, migrations (`upgrade`), load and save (tested) |
| `src/lib/money.ts`, `money-draft.ts` | Currencies, minor units, the formula input, an editor's amount block (tested) |
| `src/lib/splits.ts` | Shares, balances, settle-up, the transactions a split writes (tested) |
| `src/lib/loans.ts` | Interest engine: balances, schedules, repayment splits, due soon, terms checks (tested) |
| `src/lib/loan-txns.ts` | The transactions a loan writes (tested) |
| `src/lib/linked.ts` | Writes the transactions owned by another record; splits and loans use it |
| `src/lib/ledger.ts` | Filters and totals over Transactions, the Summary's months, the Finances band's loan totals |
| `src/lib/fx.ts` | Exchange rates: fetched at most every 12 h, cached under `money-tracker-fx` |
| `src/lib/nav.ts` | Which pane is open (`Nav`) and what every view gets (`Ctx`) |
| `src/lib/use-app-data.ts` | React state over localStorage, saving on every change |
| `public/data/seed.js` | The starting data of a fresh install (`window.MT_SEED`), synthetic sample only |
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
- **`base: "./"` in `vite.config.ts` stays.** The messenger serves the `.xdc` from its own root;
  absolute `/assets/…` paths load nothing there.
- **The app is offline.** webxdc blocks the network: no CDN, no web fonts, no remote images.
  The one request is `src/lib/fx.ts`'s exchange rates, which only a browser gets; inside the
  messenger it fails quietly and the user types the rate. Nothing may depend on it.
- **Stored data that fails to parse is never overwritten.** `useAppData` shows the error and
  keeps changes in memory, so a newer or damaged copy survives until it is handled. A data
  model change adds a migration (below); never change `STORAGE_KEY` to reset.
- **The data model and `STORAGE_KEY` (`money-tracker-v1`) are the Prism build's (1.3.0),
  extended only by migrations.** Data saved by any earlier version loads as it is. A change
  goes through a new migration with its own version flag in `upgrade()` (`_settingsV`, `_curV`,
  `_loanV` so far), which every load path calls (first load, the seed, Restore a backup).
  Changing the key or the shape in place strands every phone's data.
- **Amounts are worked out in minor units** (`minor()`, `shareCents()`): cents, or whole yen and
  dong. Floats summed in whole units drift, and a split's shares stop adding up to the bill.
- **A transaction with `split` is written only by its split** (`syncExpenseTxn`,
  `syncPaymentTxn`). Its view offers no Edit; editing it by hand would be overwritten on the
  split's next save.
- **A transaction with `loan` is written only by its loan** (`syncLoanTxns`), as one with
  `split` is by its split: its view offers Open Loan, no Edit, Archive or Delete. Editing it by
  hand is undone on the loan's next save, which re-derives every one of them from the loan's
  entries and terms; archiving it would survive that and drop its money from the totals. For
  the same reason a deal's kind and currency are fixed once it has entries.
- **Interest is derived from a loan's terms and entries, never stored** (`loanState`). Balances,
  schedules, overdue amounts and repayment splits are worked out on each read; a stored figure
  goes stale the moment an earlier entry is edited.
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
- **A record's page stays open under the editor it opened** (`txnPageId`, `groupPageId`,
  `loanPageId`), so Save or Cancel lands back on it. Opening the editor in its place would drop
  the user on the tab behind.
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
  fresh copy and `toSorted()` needs ES2023, newer than some messenger web views; `_settingsV`,
  `_curV` and `_loanV` are allowed dangling underscores because they are stored field names.
- A record opens on its `RecordPage`: one main action in sight (Edit, or Restore, or Open
  Split, or Open Loan; on a loan, Record repayment / payment / return), every other action in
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
- Never `rm -rf`; use `trash`. Never `git push --force`.
