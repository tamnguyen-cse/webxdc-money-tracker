# Account List and Asset Groups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Daily a list of accounts with transactions added inside them, give assets their own tab, and add up groups of assets with their shared costs.

**Architecture:** Stored data stays as it is: one `accounts` list, one `moves` list. A group is an account record of a new type, `collection`; an asset names its group; a shared cost is a `spend` whose `asset` is the group's id. A new pure module, `collections.ts`, works out every group figure from `assetState`. Daily's transaction list becomes one shared component, used by an account's page and by a new "All transactions" page.

**Tech Stack:** React 19, Vite 8, Tailwind v4, TypeScript 7, Vitest, Liquid Glass UI via `@/ui`. No new dependencies.

**Spec:** `docs/brainstorms/account-list-and-asset-groups-requirements.md`. Read it with this plan. Money rules it does not mention are in `accounts-redesign-requirements.md` beside it.

## Global Constraints

- Read `AGENTS.md` and the skill's `styles/liquid-glass/RULES.md` first. Both bind every task.
- Never edit `src/ui/` or `src/components/liquid-glass/` in the app; import glass only from `@/ui`.
- `src/lib/loans.ts` and its tests do not change.
- The key stays `money-tracker-v2`; the synced lists stay `accounts`, `moves`, `groups`.
- Money is worked out in minor units. Balances, statuses and group figures are never stored.
- The screen says "Group"; the code says `collection`, because `Group` is a split.
- Functions are at most 100 lines with complexity at most 8; lines at most 100 characters; imports use `@/`.
- Every write shows a toast: noun and past verb ("Group saved").
- Before each commit that touches `src/`: `pnpm check` passes, then `pnpm build`, and `index.html`, `script.js` and `style.css` are committed with the source. The `build-fresh` hook refuses otherwise. Expected from `pnpm check`: exit 0, no warnings.
- Stage by explicit path. Commit messages end with the session's `Co-Authored-By` line.

## Review Focus

1. The group was deleted on another device but an asset still names it: the asset shows in the main list, and editing it keeps the id (Tasks 5 and 7).
2. No exchange rate, which is normal inside the messenger: an asset in another currency is left out of every group figure and counted, never added as if it were the group's currency (Task 5).
3. A camera lost to an unredeemed pawn: the pawn money kept counts as got back, so the loss is not overstated (Task 5).
4. The default account is archived, or hidden by search: no "Add transaction" on Daily, and never one for another account (Task 3).
5. A transaction opened from All transactions, then its loan or asset from there: Back returns step by step to the same search and filters (Task 2).

## Files

| File | Responsibility |
|---|---|
| `src/components/move-list.tsx` (new) | A list of transactions with search, filters, sort and totals line |
| `src/components/ledger-view.tsx` (new) | The "All transactions" page |
| `src/components/assets-view.tsx` (new) | The Assets tab |
| `src/lib/collections.ts` (new) | Groups: members, figures, archive and delete rules |
| `src/components/collection-view.tsx` (new) | A group's page and its card |
| `src/components/collection-editor.tsx` (new) | Editor page, New group dialog, Choose assets dialog |
| `src/components/account-row.tsx` (delete) | The sideways strip, replaced by rows in `daily-view.tsx` |
| `src/lib/nav.ts` | Two more pages a record can be opened from: `ledger`, `collection` |

---

### Task 1: List tools on a page, in the shared style

This is in the **workspace repo** (`mini-apps/`), then copied into the app.

**Before starting:** the workspace repo has uncommitted changes that are not from this plan (`CHANGELOG.md` entry 2026-12-25.4 and `record-page.tsx`). Do not commit, stash or revert them. If they are still uncommitted, stop and ask the author to land them first, as both changes touch `CHANGELOG.md`.

**Files:**
- Modify: `.claude/skills/sync-app-style/styles/liquid-glass/adapter/tab-hero.tsx`, `RULES.md`, `STYLE.md` (keyword index), `CHANGELOG.md`
- Then in the app: `src/ui/` (whole copy), `AGENTS.md` (stamp)

**Interfaces:**
- Produces: `ListTools` gains `onPage?: boolean` (default `false`). When true, the input and + use `material="tinted"` with `TINTED`; the menu trigger stays as it is.

- [ ] **Step 1:** Add `onPage` to `ListTools` as above.
- [ ] **Step 2:** Add to `RULES.md` §5: "A list inside a record page has the same tools row with `onPage`, under the list's heading. + is left out: the page's own main button adds."
- [ ] **Step 3:** Add changelog entry `2026-12-26 — List tools on a record page`, keywords `ListTools`, `onPage`; impact `adapter`; app `none`; check "a record page with a list: search and Filters are filled, not clear, in both themes".
- [ ] **Step 4:** Commit in the workspace repo on a branch, never on `main`: `feat(sync-app-style): let list tools sit on a record page`.
- [ ] **Step 5:** Copy `adapter/` over the app's `src/ui/` and set `stamp: 2026-12-26` in the app's `AGENTS.md`. Run from the workspace root:

```bash
uv run --project .claude/skills/sync-app-style .claude/skills/sync-app-style/scripts/style_status.py money-tracker
```

Expected: money-tracker has no pending entries and no edited folders.

- [ ] **Step 6:** Commit in the app: `chore(ui): update the shared style to 2026-12-26`.

---

### Task 2: Transactions inside an account, and All transactions

**Files:**
- Create: `src/components/move-list.tsx`, `src/components/move-list.test.ts`, `src/components/ledger-view.tsx`
- Modify: `src/lib/nav.ts`, `src/components/{account-view,daily-view,summary-view,move-sheets,loan-view,loan-editor,loan-entry-sheet,asset-view,asset-editor,asset-entry-sheet,asset-price}.tsx`, `src/app.tsx`
- Test: `src/lib/nav.test.ts`, `src/components/move-sheets.test.ts`

**Interfaces:**
- Consumes: `ListTools` `onPage` (Task 1).
- Produces, in `nav.ts`:
  - `Under = { account?: string; asset?: string; ledger?: true }`
  - `Nav` gains `{ kind: "ledger" }`. Every kind that has `account?` also gets `ledger?: true`.
  - `underOf(nav: Nav): Under`, the under-fields present on `nav`. Replaces `accountUnder`, which is deleted.
  - `ledgerOpen(nav: Nav): boolean`, true for the page itself and for anything carrying `ledger`.
- Produces, in `move-list.tsx`:
  - `MoveList({ ctx, account }: { ctx: Ctx; account?: string })`
  - `totalsLine(data: AppState, f: MoveFilter, shown: number, cur: Cur, rates: Rates | null): string`, moved from `daily-view.tsx` with `cur` added.
- Produces, in `move-sheets.tsx`: `crumbOf(s: AppState, under: Under, home?: string): string`, `home` defaulting to `"Summary"`.

- [ ] **Step 1: Write the failing tests**

```ts
// nav.test.ts
it("returns to All transactions, through an asset opened from it", () => {
  const under = { ledger: true, asset: "x" } as const;
  expect(fromPage(null, under)).toEqual({ kind: "asset", id: "x", ledger: true });
  expect(fromPage(null, { ledger: true })).toEqual({ kind: "ledger" });
  expect(fromPage({ kind: "loan", id: "d" }, { ledger: true })).toEqual({
    kind: "loan", id: "d", ledger: true,
  });
});
it("keeps All transactions open under what it opened", () => {
  expect(ledgerOpen({ kind: "ledger" })).toBe(true);
  expect(ledgerOpen({ kind: "move", id: "m", ledger: true })).toBe(true);
  expect(ledgerOpen({ kind: "move", id: "m" })).toBe(false);
  expect(topPage({ kind: "ledger" })).toBe("ledger");
});
it("reads the pages a record was opened from", () => {
  expect(underOf({ kind: "move", id: "m", account: "a", ledger: true })).toEqual({
    account: "a", ledger: true,
  });
  expect(underOf({ kind: "asset", id: "x" })).toEqual({});
});

// move-sheets.test.ts, replacing the "Daily" expectation
expect(crumbOf(s, {})).toBe("Summary");
expect(crumbOf(s, {}, "Daily")).toBe("Daily");
expect(crumbOf(s, { ledger: true })).toBe("All transactions");

// move-list.test.ts: accounts bank (EUR) and usd (USD); usd has a spend of 5 and an income of 20
expect(totalsLine(s, { ...NO_FILTER, account: "usd" }, 2, "USD", null)).toBe(
  "2 transactions shown · in $20.00 · out $5.00",
);
```

- [ ] **Step 2:** Run `pnpm test src/lib/nav.test.ts src/components/move-list.test.ts src/components/move-sheets.test.ts`. Expected: FAIL, missing exports.
- [ ] **Step 3: Navigation.** Extend `fromPage` so all under-fields are carried, and leaving goes to the asset, then the account, then the ledger, keeping the remaining fields. Replace every hand-built `{ account: …, asset: … }` and every `accountUnder` with `underOf(nav)`: one left behind closes the pages underneath. Add `ledger` to `PageKind` and `TOP_PAGE`.
- [ ] **Step 4: `MoveList`.** Move Daily's filter state, `Filters` (without Show), `filterOptions`, totals line and list into it.
  - It holds its own state, so it is kept while its page stays mounted.
  - With `account`: options and results cover that account only, there is no Account filter, amounts are signed from it, and `cur` is its currency. Without: the main currency.
  - Tools are `ListTools` with `onPage`, `onNew={null}`, label "Search transactions". Filters: Type, Account, Category, Month, Sort, Reset.
  - Empty text uses `emptyText`, but the plain empty line is "No transactions yet.", as there is no +.
- [ ] **Step 5: Account page.** Under the first panel and its hints: `MainButton` "Add transaction", which goes to `{ kind: "move-edit", id: null, fromView: false, preset: { kind: "spend", from: a.id }, account: a.id }`. None when archived. Replace the page's transaction list with `<MoveList ctx={ctx} account={a.id} />` under the "Transactions" heading.
- [ ] **Step 6: All transactions.** `LedgerView({ ctx, nav })` renders while `ledgerOpen(nav)`: a `RecordPage` with crumb "Summary", title "All transactions", no Edit or Delete, and `MoveList` given `carried(ctx, { ledger: true })`. Under the list, a `Hint` with exactly:

> Only money that moved through a wallet or fund is listed. Loan entries not from an account, assets already owned, charges and losses are on their own pages.

- [ ] **Step 7:** In `app.tsx`, add its `Layer` first in `Pages`, before the account page. In `summary-view.tsx`, put `MainButton` "All transactions" directly under the hero.
- [ ] **Step 8:** New transactions with no page underneath use `crumbOf(s, under, "Daily")`. Daily itself keeps its list until Task 3, importing `totalsLine` and the filters from `move-list.tsx`.
- [ ] **Step 9:** Run `pnpm check`. Expected: PASS.
- [ ] **Step 10:** In the browser at 375 px: All transactions, search a word, open a loan's repayment, Open loan, Back, Back. Expected: the same search, filters and scroll position.
- [ ] **Step 11:** Build and commit: `feat(transactions): add them inside an account and list them all from Summary`.

---

### Task 3: Daily as the account list

**Files:**
- Modify: `src/components/daily-view.tsx`, `src/components/account-view.tsx`
- Delete: `src/components/account-row.tsx` (use `trash`)
- Test: `src/components/daily-view.test.ts`

**Interfaces:**
- Produces, in `daily-view.tsx`:
  - `type AccountFilter = { q: string; type: "" | EverydayType; shelf: boolean; sort: NameSort }`
  - `accountList(s: AppState, f: AccountFilter): Account[]`
- Produces, in `account-view.tsx`: `runDeleteAccount(ctx: Ctx, a: Account, onDone?: () => void): Promise<void>`, taken out of `accountActions`.

- [ ] **Step 1: Write the failing tests**

```ts
const s = state({
  accounts: [
    account({ id: "bank", name: "Bank" }),
    account({ id: "cash", name: "Cash", purpose: "Market days" }),
    account({ id: "home", name: "Apartment", type: "fund" }),
    account({ id: "old", name: "Old", archived: "2026-12-01" }),
    account({ id: "bike", name: "Bike", type: "asset" }),
  ],
  settings: { currency: "EUR", categories: [], defaultAccount: "cash" },
});
const all = { q: "", type: "", shelf: false, sort: "name" } as const;
const ids = (f: Partial<AccountFilter>) => accountList(s, { ...all, ...f }).map((a) => a.id);

it("puts the default first, then sorts the rest", () => {
  expect(ids({})).toEqual(["cash", "home", "bank"]);
});
it("searches the name and the purpose", () => {
  expect(ids({ q: "market" })).toEqual(["cash"]);
  expect(ids({ q: "BANK" })).toEqual(["bank"]);
});
it("filters by type, and shows only archived ones on the shelf", () => {
  expect(ids({ type: "fund" })).toEqual(["home"]);
  expect(ids({ shelf: true })).toEqual(["old"]);
});
it("has no first place for a default that is archived", () => {
  const gone = structuredClone(s);
  gone.accounts[1]!.archived = "2026-12-01";
  expect(accountList(gone, all).map((a) => a.id)).toEqual(["home", "bank"]);
});
```

- [ ] **Step 2:** Run `pnpm test src/components/daily-view.test.ts`. Expected: FAIL, `accountList` is not exported.
- [ ] **Step 3:** Implement `accountList` with `everydayAccounts`, `defaultAccountId` and `BY_NAME_SORT`.
- [ ] **Step 4: The view.**
  - Hero: today's title, summary, kicker and four figures, with only `ListTools` as its children: "Search accounts", + "New account". `band.archived` and `band.note` move below the hero.
  - Filters: Show, Type (All types, Wallet, Fund), Sort, Layout (`useListLayout(LAYOUT_KEY)`), Reset.
  - Row (`RowCard`): colour dot and name with the balance at the right, red below zero; pills for Fund or Wallet, Default, and "Overspent" in red; "about X after splits" by today's rule; the purpose. ✕ calls `runDeleteAccount`.
  - In the default account's list cell, a `MainButton` "Add transaction" sits under the card: `{ kind: "move-edit", id: null, fromView: false, preset: { kind: "spend", from: a.id } }`. Wrap the card in its own `group relative` element, so its ✕ stays on the card. The button belongs to that row, so it goes whenever the row does.
  - Empty text: `emptyText("accounts", …)`.
- [ ] **Step 5:** Run `pnpm check`. Expected: PASS, and `rg AccountRow src` finds only the unrelated `AccountRows`.
- [ ] **Step 6:** In the browser: quick add saves, returns to Daily and shows "Transaction added". Searching for another account hides the button.
- [ ] **Step 7:** Build and commit: `feat(daily): list accounts, with quick add for the default one`.

---

### Task 4: Assets tab, and Finances as one list

**Files:**
- Create: `src/components/assets-view.tsx`
- Modify: `src/app.tsx`, `src/components/{finances-view,finances-warnings,asset-view,asset-editor,icons}.tsx`, `src/lib/ledger.ts`
- Test: `src/components/finances-view.test.ts`, `src/components/assets-view.test.ts` (new), `src/lib/ledger.test.ts`

**Interfaces:**
- Produces, in `ledger.ts`: `LoanTotals` gains `overdueInvested: number`. `overdue` keeps its meaning, without investments.
- Produces, in `finances-view.tsx`:
  - `type Which = "all" | LoanKind`
  - `financeStats(which: Which, t: LoanTotals, nextPayout: string | undefined, cur: Cur, asOf: string)`, the hero's `stats`
  - `summaryLine(c: Counts): string`, without the section and `nothing`
- Produces, in `assets-view.tsx`: `AssetsView({ ctx })`, and `assetSummary(c: Counts): string`, the assets branch of today's `summaryLine`.

- [ ] **Step 1: Write the failing tests**

```ts
// finances-view.test.ts
const t = { owedToYou: 100, youOwe: 200, overdue: 1, overdueInvested: 2,
            putIn: 300, returns: 40, worth: 340, missing: 0 };
const read = (which: Which) =>
  financeStats(which, t, undefined, "EUR", "2026-12-26").map((x) => [x.value, x.label]);
it("sums every kind, overdue investments included", () => {
  expect(read("all")).toEqual([
    ["€1.00", "owed to you"], ["€2.00", "you owe"], ["€3.00", "invested"], ["3", "overdue"],
  ]);
});
it("keeps the loan and the investment figures under their kinds", () => {
  expect(read("lent").map(([, label]) => label)).toEqual(
    ["owed to you", "you owe", "overdue", "net"]);
  expect(read("lent")[2]![0]).toBe("1");
  expect(read("borrowed")).toEqual(read("lent"));
  expect(read("invested").map(([, label]) => label)).toEqual(
    ["put in", "returns received", "worth", "next payout"]);
});
it("counts deals", () => {
  expect(summaryLine({ count: 0, archived: 0, missing: 0 })).toBe("What you lend, owe and invest");
  expect(summaryLine({ count: 1, archived: 2, missing: 1 })).toBe(
    "1 deal · 2 archived · 1 left out (no exchange rate yet)");
});

// assets-view.test.ts
expect(assetSummary({ count: 0, archived: 0, missing: 0 })).toBe("Things you own");
expect(assetSummary({ count: 3, archived: 1, missing: 2 })).toBe(
  "3 assets · 2 prices have no rate · 1 archived");
```

In `ledger.test.ts`, add an overdue investment to the band's fixture and expect `overdueInvested: 1` with `overdue` unchanged.

- [ ] **Step 2:** Run those three test files. Expected: FAIL.
- [ ] **Step 3: Finances.** One list of deals, filter Kind (All kinds, Lent, Borrowed, Invested), then Show, Sort, Layout and Reset as today. Hero children are only `ListTools`: "Search deals", + "New deal". Its kicker is "Your deals". + passes the filtered kind as `kind0`, `lent` for all. `FinancesWarnings` moves directly below the hero; its text and icon take page colours (neutral text, amber panel in both themes), as white is unreadable there.
- [ ] **Step 4: Assets.** Move the assets half of the old view into `AssetsView`: `assetStats` unchanged, list of `AssetRow`, Show, Sort, Layout, Reset, "Search assets" over name and purpose, + "New asset". The tone is `blue`. Add an icon for it in `icons.tsx`.
- [ ] **Step 5:** Add the tab: Daily, Finances, **Assets**, Splits, Summary. Crumbs of an asset's page and editor say "Assets"; a pawn's editor stays "Finances / Pawn".
- [ ] **Step 6:** Run `pnpm check`. Expected: PASS.
- [ ] **Step 7:** In the browser at 320 and 375 px: five dock names fit on one line, keys 1–5 follow the dock, a warning is readable in both themes.
- [ ] **Step 8:** Build and commit: `feat(assets): give assets a tab and make Finances one list`.

---

### Task 5: Groups: the data and the figures

**Files:**
- Create: `src/lib/collections.ts`, `src/lib/collections.test.ts`
- Modify: `src/lib/model.ts`
- Test: `src/lib/model.test.ts`

**Interfaces:**
- Produces, in `model.ts`: `AccountType` gains `"collection"`; `Account` gains `collection?: string`. `cleanAccount` accepts the type and drops a `collection` that is not a string. `countsLine` counts assets and groups apart, each only when there are any: `"2 accounts · 1 asset · 1 group · 3 transactions · 0 splits"`.
- Produces, in `collections.ts`:

```ts
export const collectionsOf: (s: AppState) => Account[];
export const collectionById: (s: AppState, id?: string) => Account | undefined;
/** The asset's group, when it is on this device. */
export const collectionOf: (s: AppState, asset: Account) => Account | undefined;
/** Its assets, archived ones included. */
export const membersOf: (s: AppState, id: string) => Account[];
/** What a cost can be booked on: an asset or a group. */
export const costTarget: (s: AppState, id?: string) => Account | undefined;

export type CollectionState = {
  /** How many assets have each status, those left out of the figures included. */
  owned: number; sold: number; lost: number;
  /** Minor units of the group's currency. */
  spent: number; shared: number; gotBack: number; stillOwned: number;
  /** null until something was sold or lost. */
  gain: number | null; endedCost: number;
  /** null while nothing owned has a price, or nothing is owned. */
  ifAllSold: number | null;
  /** Got back − Spent; null while anything is owned, or nothing was sold or lost. */
  result: number | null;
  /** Owned assets with no market price; assets with no rate or no buy here. */
  unpriced: number; missing: number;
};
export function collectionState(
  s: AppState, c: Account, rates: Rates | null, asOf: string,
): CollectionState;

/** "" or why it cannot be archived. */
export function collectionArchiveProblem(s: AppState, id: string, asOf: string): string;
/** "" or why the asset's sale or loss cannot be deleted. */
export function endDeleteProblem(s: AppState, assetId: string): string;
export function setMembers(s: AppState, id: string, change: { add: string[]; remove: string[] }): void;
export function removeCollection(s: AppState, id: string): void;
```

- [ ] **Step 1: Write the failing tests.** Fixture `cameras()`: group `cam` (EUR); each asset has its `buy` move to it, and its `sell` or upkeep where named.

| Asset | Buy | Upkeep | Ended | Market |
|---|---|---|---|---|
| `a` | 1,000 | 50 | sold 1,300 | – |
| `b` (archived) | 200 | – | sold 200 | – |
| `c` | 1,900 | 50 | – | 2,100 |
| `d` | 1,000 | – | – | 1,000 |

Shared costs on `cam`: spends of 30 and 150. These give the spec's own figures.

```ts
it("adds up the spec's example, archived assets and shared costs included", () => {
  expect(collectionState(cameras(), cam, null, DAY)).toEqual({
    owned: 2, sold: 2, lost: 0,
    spent: 438000, shared: 18000, gotBack: 150000, stillOwned: 295000,
    gain: 25000, endedCost: 125000, ifAllSold: 22000, result: null,
    unpriced: 0, missing: 0,
  });
});
it("leaves an owned asset without a price out of the estimate on both sides", () => {
  // `d` loses its market price: 150000 + 210000 − (438000 − 100000)
  expect(noPrice).toMatchObject({ unpriced: 1, ifAllSold: 22000, spent: 438000 });
});
it("has no estimate when nothing owned has a price", () => {
  expect(noPrices).toMatchObject({ unpriced: 2, ifAllSold: null });
});
it("has a result once nothing is owned", () => {
  // `c` sold for 2100 and `d` for 1000: 460000 − 438000
  expect(allSold).toMatchObject({ owned: 0, ifAllSold: null, result: 22000 });
});
it("leaves out an asset with no rate, and says so", () => {
  // plus `u`, a USD asset bought for 500 and still owned, with null rates
  expect(withUsd).toMatchObject({ owned: 3, missing: 1, spent: 438000 });
});
it("converts an asset in another currency", () => {
  // the same with rates { USD: 2 }: 500 USD is 250 EUR
  expect(withRate).toMatchObject({ missing: 0, spent: 463000, stillOwned: 320000 });
});
it("leaves out an asset whose buy has not arrived", () => {
  expect(noBuy).toMatchObject({ missing: 1 });
});
it("counts the pawn money kept on an asset not redeemed as got back", () => {
  // one asset, bought 2000, pawned for 800, then `lose`
  expect(unredeemed).toMatchObject({ lost: 1, gotBack: 80000, gain: -120000, result: -120000 });
});
it("counts a shared cost only from its date", () => {
  // a shared spend dated after DAY changes nothing
  expect(ahead.shared).toBe(18000);
});
it("archives only once nothing is owned", () => {
  expect(collectionArchiveProblem(cameras(), "cam", DAY)).toBe(
    "It still holds 2 things you own. Sell them or move them out first.");
  expect(collectionArchiveProblem(soldOnly, "cam", DAY)).toBe("");
});
it("keeps a sale inside an archived group", () => {
  expect(endDeleteProblem(archivedGroup, "a")).toBe(
    "Its group “Cameras” is archived. Restore the group first.");
  expect(endDeleteProblem(cameras(), "a")).toBe("");
});
it("deletes a group without its assets or transactions", () => {
  const s = cameras();
  const moves = s.moves.length;
  removeCollection(s, "cam");
  expect(assetsOf(s)).toHaveLength(4);
  expect(s.moves).toHaveLength(moves);
  expect(s.accounts.some((a) => a.collection || a.id === "cam")).toBe(false);
  expect(s.moves.some((m) => m.asset === "cam")).toBe(false);
});
it("moves only the assets that changed", () => {
  // add `x`, which was in another group, and remove `d`
  expect(membersOf(s, "cam").map((a) => a.id)).toEqual(["a", "b", "c", "x"]);
  expect(assetById(s, "c")!.updated).toBe("2026-12-01");
});
```

In `model.test.ts`: `parseState` keeps a `collection` record and an asset's `collection: "gone"`, drops `collection: 5`, and `countsLine` reads as above.

- [ ] **Step 2:** Run `pnpm test src/lib/collections.test.ts src/lib/model.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `model.ts`, then `collections.ts`. Work each asset out in its own currency with `assetState`, then convert whole amounts: cost = buy + upkeep; got back = `result` + cost, which covers a sale and a kept pawn alike; gain = converted got back − converted cost. Shared costs are `upkeepOf(s, c.id, asOf)`, read at `toAmount ?? amount`. `removeCollection` clears `asset`, and `toAmount` when there is no `to`, as `removeAsset` does.
- [ ] **Step 4:** Run `pnpm check`. Expected: PASS. Fix every exhaustive `Record<AccountType, …>` the compiler reports.
- [ ] **Step 5:** Build and commit: `feat(assets): work out what a group of assets cost and made`.

---

### Task 6: Shared costs in the transaction editor

**Files:**
- Modify: `src/lib/move-draft.ts`, `src/lib/ledger.ts`, `src/components/pickers.tsx`, `src/components/move-sheets.tsx`
- Test: `src/lib/move-draft.test.ts`, `src/lib/ledger.test.ts`, `src/lib/bookings.test.ts`, `src/components/pickers.test.ts`

**Interfaces:**
- Consumes: `costTarget`, `collectionsOf`, `collectionById` (Task 5).
- Produces: `assetOptions(s, value)` also lists groups in use. `assetName(s, id)` also names a group.

- [ ] **Step 1: Write the failing tests**

```ts
// pickers.test.ts: a group `cam` "Cameras", an archived group, an asset `bike`
expect(assetOptions(s, "")).toEqual([
  { value: "", label: "None" },
  { value: "cam", label: "Cameras", group: "Groups" },
  { value: "bike", label: "bike", group: "Assets" },
]);
expect(assetName(s, "cam")).toBe("Cameras");

// move-draft.test.ts: a EUR account, a USD group
expect(arrivingCur(s, { ...spend, asset: "cam" })).toBe("USD");
expect(moveDraftErrors(s, { ...spend, asset: "cam", arrives: "" }).asset).toBeUndefined();

// ledger.test.ts: "Film", a spend with asset "cam"
expect(dailyMoves(s, { ...NO_FILTER, q: "cameras" }).map((m) => m.id)).toEqual(["film"]);

// bookings.test.ts: a shared cost is one spending line, in its own category
expect(bookings(s)).toEqual([expect.objectContaining({ move: "film", kind: "expense", minor: 3000 })]);
```

The existing `assetOptions` tests, which have no groups, keep passing unchanged: `group` is set only when there is a group to list.

- [ ] **Step 2:** Run the four files. Expected: FAIL.
- [ ] **Step 3:** Use `costTarget` in place of `assetById` where a **cost's** target is looked up: `arrivingErrors`, `matchesText`, `assetName`, `UpkeepRows`. Leave the lookups for a buy, sale or loss (`assetIdOf`) alone. The page's row and the editor's field read "Group" when a group is chosen, else "Asset".
- [ ] **Step 4:** Run `pnpm check`. Expected: PASS.
- [ ] **Step 5:** Build and commit: `feat(transactions): record a cost shared by a group of assets`.

---

### Task 7: Group screens

**Files:**
- Create: `src/components/collection-view.tsx`, `src/components/collection-editor.tsx`, `src/components/collection-view.test.ts`
- Modify: `src/lib/nav.ts`, `src/app.tsx`, `src/components/{assets-view,asset-view,asset-row,asset-editor,asset-entry-sheet,move-sheets,loan-view}.tsx`
- Test: `src/lib/nav.test.ts`, `src/components/assets-view.test.ts`, `src/components/asset-editor.test.ts`

**Interfaces:**
- Consumes: all of `collections.ts` (Task 5); `Under`, `underOf`, `carried` (Task 2).
- Produces, in `nav.ts`:
  - `Under` gains `collection?: string`, carried on the same kinds as `ledger`. Leaving goes to the asset, then the group, then the account, then the ledger.
  - `Nav` gains `{ kind: "collection"; id: string }`, `{ kind: "collection-edit"; id: string }` and `{ kind: "collection-assets"; id: string }`.
  - `collectionPageId(nav: Nav): string | null`; `PageKind` gains `"collection"`.
- Produces, in `assets-view.tsx`: `assetList(s: AppState, f: { q: string; shelf: boolean; sort: NameSort }): Account[]`, assets and groups together.
- Produces, in `collection-view.tsx`: `collectionFigure(st: CollectionState, cur: Cur): string` and `collectionLine(st: CollectionState): string` for the card, and `runDeleteCollection(ctx, c, onDone?)`.

- [ ] **Step 1: Write the failing tests**

```ts
// nav.test.ts
expect(fromPage(null, { collection: "cam", asset: "x" })).toEqual({
  kind: "asset", id: "x", collection: "cam" });
expect(fromPage(null, { collection: "cam" })).toEqual({ kind: "collection", id: "cam" });
expect(collectionPageId({ kind: "asset", id: "x", collection: "cam" })).toBe("cam");
expect(collectionPageId({ kind: "collection-assets", id: "cam" })).toBe("cam");

// assets-view.test.ts: group cam "Cameras" with leica (live) and canon (archived); bike in no
// group; lens names a group that is not here
const ids = (f = {}) =>
  assetList(s, { q: "", shelf: false, sort: "name", ...f }).map((a) => a.id);
expect(ids()).toEqual(["bike", "cam", "lens"]);
expect(ids({ q: "leica" })).toEqual(["leica"]);
expect(ids({ shelf: true })).toEqual(["canon"]);

// collection-view.test.ts
expect(collectionFigure(st, "EUR")).toBe("+€250.00 on sold");
expect(collectionFigure({ ...st, gain: null }, "EUR")).toBe("€4,380.00 spent");
expect(collectionLine({ ...st, owned: 5, sold: 3, lost: 0 })).toBe("5 owned · 3 sold");
expect(collectionLine({ ...st, owned: 0, sold: 3, lost: 1 })).toBe("3 sold · 1 lost");
expect(collectionLine({ ...st, owned: 0, sold: 0, lost: 0 })).toBe("No assets yet");

// asset-editor.test.ts
it("keeps a group that is not on this device, and drops one set to None", () => {
  // asset x with collection "gone": open, rename, save
  expect(assetById(renamed, "x")!.collection).toBe("gone");
  // the draft's collection set to ""
  expect(assetById(cleared, "x")).not.toHaveProperty("collection");
});
```

- [ ] **Step 2:** Run the four files. Expected: FAIL.
- [ ] **Step 3: Navigation and list.** In `Pages`, the group's `Layer` goes after the account's and before the asset's. `assetList`: with no search, groups on the shelf in view, plus assets on that shelf; on the active shelf an asset whose group is here is left out. With a search, name or purpose of groups and of every asset on that shelf, grouped ones too. An asset in an archived group counts as on the Archive shelf, and shows there only through its group or a search, unless it is archived itself. A grouped asset's card adds its group's name to its grey line.
- [ ] **Step 4: The page.** `RecordPage`, crumb "Assets", with the rows of the spec's table in its order and wording:
  - "Spent"; "Shared costs"; "Got back"; "Gain on sold" (or "Gain on sold or lost" when `lost > 0`) with "they cost X"; "Still owned"; then "If all sold now" with "about X" or "—", or "Result" once `result` is not null. Gain rows are hidden while `gain` is null.
  - Hints: `unpriced > 0` while `ifAllSold` is not null: "The estimate leaves out 2 assets with no market price." `missing > 0`: "1 asset is left out of these figures (no exchange rate or no buy yet)."
  - "Purpose" row, "Empty" when blank.
  - `MainButton` "Add asset": `{ kind: "asset-edit", id: null, collection: c.id }`.
  - ⋯: "Add shared cost" (`move-edit` with `preset: { kind: "spend", asset: c.id }` and `collection`), "Choose assets", Delete.
  - Lists: "Assets" with `AssetRow`, then "Shared costs" with `MoveRow`, dates ahead included, both given `carried(ctx, { collection: c.id })`.
  - Archived: banner, Restore, no main button and no actions but Delete forever.
- [ ] **Step 5: Delete and archive.** `runDeleteCollection` uses `askRemoval` with `archiveProblem: collectionArchiveProblem(…)` and the detail "Its assets stay, in no group. Its shared costs stay as spending." Toasts: "Group deleted", "Group archived", "Group restored". `runDeleteEnd` first shows `endDeleteProblem` through `tell` and stops.
- [ ] **Step 6: Forms.**
  - `collection-edit`: an `EditorPage` with name, purpose, currency (locked by `currencyLocked`) and colour. Name is required: "Name the group."
  - `collection-assets`: a `FormDialog` "Choose assets" with one tick box row per asset, archived ones too, sorted by name. One in another group reads "in Lenses". Save passes only what changed to `setMembers`. Toast "Group saved".
  - Asset editor: a "Group" `SelectRow` with "None", the groups in use and the asset's own one; one not on this device reads "Removed group". Beside it "+ New group" opens a `FormDialog` with name and currency, starting from the asset's currency, and picks the new group once saved. A new asset starts with `nav.collection`.
  - Asset page: a "Group" row when the group is here.
- [ ] **Step 7:** Run `pnpm check`. Expected: PASS.
- [ ] **Step 8:** In the browser: from an asset already recorded, make a group, choose two more assets, add a shared cost, sell one. Check each figure by hand against the spec's table. Then Back from the sale's page returns to the asset, then the group, then the tab.
- [ ] **Step 9:** Build and commit: `feat(assets): group assets and see what the collection cost`.

---

### Task 8: Sample data, Help and docs

**Files:**
- Modify: `data/seed.js`, `src/lib/seed.test.ts`, `src/components/info-sheets.tsx`, `src/components/group-sheets.tsx`, `README.md`, `AGENTS.md`, `docs/brainstorms/accounts-redesign-requirements.md`

- [ ] **Step 1:** In `seed.test.ts`: the list of types gains `"collection"`; upkeep may name an asset or a group; a new test expects the one group to have at least one owned and one sold asset, `shared > 0` and `ifAllSold` not null. Run it. Expected: FAIL.
- [ ] **Step 2:** Add synthetic records to the seed: a group "Cameras", two owned cameras with market prices, one sold, one shared cost "Film". Keep every balance above zero. Describe the new type and fields in the header comment. Run the test. Expected: PASS.
- [ ] **Step 3:** Help and About: rewrite the lines on Daily, Finances, Assets, the default account and the warnings ("Above the Finances switch" becomes "At the top of Finances"). Add groups, shared costs, All transactions and what it leaves out. Add a `CHANGES` entry `3.2.0` with the day's date. In `group-sheets.tsx`, "Its transaction stays in Daily." becomes "Its transaction stays in All transactions."
- [ ] **Step 4:** `README.md`: the same facts in its feature list.
- [ ] **Step 5:** `AGENTS.md`: the Layout table and dock order, the pages kept underneath (`ledger`, `collection`), and these invariants, each with the failure it prevents:
  - A group is an account of type `collection`, and its figures are never stored.
  - The market price reaches one sum only, a group's estimate, which says "about".
  - An asset without a price leaves the estimate on both sides, or it reads as a loss.
  - An asset keeps the id of a group that is not here, as it may still arrive by sync.
  - A shared cost names the group in `asset`; look it up with `costTarget`, not `assetById`, which would call the group removed.
- [ ] **Step 6:** At the top of `accounts-redesign-requirements.md`, note that the new document replaces its Daily and Finances layouts.
- [ ] **Step 7:** From the workspace root, run the rules check. Expected: nothing to fix.

```bash
uv run --project .claude/skills/sync-app-style .claude/skills/sync-app-style/scripts/rules_check.py money-tracker
```

- [ ] **Step 8:** Check the built app the way the bot does: `scripts/open-local-miniapp.sh` in the snaptic repo, with this app's folder. In Snaptic, check the five-tab dock, search on an account's page, and Back through group, asset and sale.
- [ ] **Step 9:** Run `pnpm check`, build and commit: `docs: describe the account list, the Assets tab and asset groups`.
