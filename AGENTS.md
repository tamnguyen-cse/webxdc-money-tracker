# Money Tracker

A webxdc mini app for personal income, expenses, transfers and shared bills (Halvsies-style
splits) across accounts and ten currencies. Built with React 19, Vite 8 and Tailwind CSS v4,
wearing [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) components. It runs
offline inside the messenger and keeps its data on the device. It is not a bank client: no
account numbers, no syncing with a bank.

Template: sync-app-style liquid-glass 2026-12-09 (the `sync-app-style` skill's liquid-glass
look; `references/liquid-glass.md` in that skill lists what the template holds).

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
| `src/app.tsx` | Shell: header, the four tab views (kept mounted), glass tab dock, panes, toaster, messenger Back |
| `src/components/*-view.tsx` | Transactions, Splits, Summary, Settings |
| `src/components/*-sheet(s).tsx` | The panes: a record's view and editor, an expense, About and Help |
| `src/components/ask.tsx` | Every question and notice (`ask`, `choose`, `tell`, `confirmDelete`): one glass alert |
| `src/components/liquid-glass/` | The kit, copied verbatim from bilalgursen/liquid-glass at `f938e12` |
| `src/lib/model.ts` | Data model, migrations (`upgrade`), load and save (tested) |
| `src/lib/money.ts`, `money-draft.ts` | Currencies, minor units, the formula input, an editor's amount block (tested) |
| `src/lib/splits.ts` | Shares, balances, settle-up, the transactions a split writes (tested) |
| `src/lib/ledger.ts` | Filters and totals over Transactions, the Summary's months |
| `src/lib/fx.ts` | Exchange rates: fetched at most every 12 h, cached under `money-tracker-fx` |
| `src/lib/nav.ts` | Which pane is open (`Nav`) and what every view gets (`Ctx`) |
| `src/lib/use-app-data.ts` | React state over localStorage, saving on every change |
| `public/data/seed.js` | The starting data of a fresh install (`window.MT_SEED`), synthetic sample only |
| `public/icon.png` | A symlink to `icon.png`, so the page can show it in dev and in the build |
| `manifest.toml`, `icon.png` | The `.xdc`'s name and icon; `build.sh` puts them at its root |

## Domain invariants — do not violate

- **Never edit `src/components/liquid-glass/`.** Customise the glass only through props,
  `className` and `--glass-tint`, as the kit's skill requires. To update it, copy the kit's
  folder again whole and record the new commit above. An edit is lost on the next copy and
  breaks the kit's promise that a copy matches its demo.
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
  unchanged.** Data saved by any earlier version loads as it is. A change goes through a new
  migration with its own version flag in `upgrade()` (`_settingsV`, `_curV` so far), which every
  load path calls (first load, the seed, Restore a backup). Changing the key or the shape in place
  strands every phone's data.
- **Amounts are worked out in minor units** (`minor()`, `shareCents()`): cents, or whole yen and
  dong. Floats summed in whole units drift, and a split's shares stop adding up to the bill.
- **A transaction with `split` is written only by its split** (`syncExpenseTxn`,
  `syncPaymentTxn`). Its view offers no Edit; editing it by hand would be overwritten on the
  split's next save.
- **`data/seed.js` is a classic script, loaded before the module.** Snaptic swaps in the real
  seed from `../_data/money-tracker/`; it must stay a plain file at `data/seed.js` in the build.
- **The messenger's Back does what Escape does** (`useMessengerBar` in `src/app.tsx`): it closes
  an open question through its controller (a synthetic Escape does not reach the alert), else
  sends Escape to the open pane, which asks before dropping unsaved changes. A press on the alert
  counts as a press outside the pane under it, so `Sheet` ignores dismiss attempts while
  `asking()`; without that the pane asks its question twice.
- **Clear glass needs something to bend.** Over a flat panel use `material="tinted"` with a
  `bg-*` class. `GlassCard` is a small card over colour, never a layout box.

## Conventions

- Lint: `unicorn/no-array-sort` and `no-array-reverse` are off because every sorted array is a
  fresh copy and `toSorted()` needs ES2023, newer than some messenger web views; `_settingsV` and
  `_curV` are allowed dangling underscores because they are stored field names.
- Every pane goes through `Sheet` (title, a body that scrolls inside it, footer of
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
