# Finances: Warnings, Assets and Pawning Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to
> implement this plan group by group. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Warn about upcoming debts and about depending on one person, and let a user own, pawn,
sell and lose assets with the money always adding up.

**Architecture:** An asset is an account with no stored status. Its buy, its sale or its loss are
moves, and a pawn is an ordinary debt with `pawnOf`. A new pure module, `assets.ts`, works out
status, gain or loss and result from those records; `bookings.ts` books the gain or loss, so every
total follows. A second pure module, `warnings.ts`, writes the two warnings. Shared files are
finished first, three groups then build the screens in parallel, and a last group cleans up and
writes the docs.

**Tech Stack:** React 19, Vite 8, Tailwind v4, TypeScript, Vitest, Liquid Glass UI via `@/ui`. No
new dependencies.

**Spec:** `docs/brainstorms/accounts-redesign-requirements.md`, sections Asset, Finances, Data and
"Calls made while writing". The interest rules are in `finances-tab-requirements.md` beside it.
Read both first. This plan is the spec's build step 2, the last one before the Summary redesign.

## Global Constraints

- Read `AGENTS.md` first. Its style, glass, Back and offline rules bind every task. Its sentence
  "Finances warnings, assets and pawning are not built yet" is lifted by this plan and removed in
  Task 13.
- Never edit `src/components/liquid-glass/` or `src/ui/`; import glass only from `@/ui`.
- `src/lib/loans.ts` and `loans.test.ts` do not change.
- Work in minor units: `minor()`, `unitOf()`, `moneyMinor()` from `@/lib/money`.
- Buying, pawning and paying a pawn back are never spending or income. Upkeep is ordinary spending
  in the month it is paid. Only sell price minus buy price, or the loss, is booked at the end.
- Status, gain, loss, result and estimates are derived, never stored.
- The market price is used only for an estimate. An estimate says "about" and is never added to a
  balance or a total.
- Debts are compared with the money in **wallets**. Funds and money owed to you are left out.
- Purpose is free text. Nothing filters, groups or totals by it.
- No migration, and no change to the storage key or the three collections, so the bot config stays
  as it is. Never edit it.
- Files kebab-case, imports via `@/`, functions ≤100 lines, 100-char lines.
- A pane whose first field is a date passes `initialFocus="content"` to `Sheet`.
- Before each commit run `pnpm build`; the hook runs `pnpm check` and refuses a stale build. Stage
  by path, with `index.html`, `script.js` and `style.css` when they changed. Never `--no-verify`.
  Run checks with a limit: `timeout 100 pnpm check`.
- **Touch only the files your task lists.** If another file has to change, stop and report it.

## Calls made in this plan

The spec leaves these open. Each is easy to change before building.

1. **A sale and a loss share one id, `end-<asset id>`.** If one device sells an asset and another
   marks it lost, one of the two edits wins. With random ids both would stay and be booked twice.
2. **"Not redeemed" writes one record, the loss.** The debt has no "closed" flag: it reads as closed
   because its asset has a loss. Two records could arrive one without the other, leaving the asset
   lost with the debt still owed. Deleting the loss undoes both.
3. **The pawn debt is always in the asset's currency.** The loss is one minus the other, and there
   is normally no exchange rate in the messenger. The money can still land in an account in any
   currency, with the amount typed.
4. **Pawned for more than it cost, and never redeemed:** you came out ahead, so the difference
   counts as income, "Asset gain". The spec gives the formula but not this case.
5. **Deleting an asset that was not redeemed also deletes that pawn debt,** and the alert says so.
   Without the asset's loss the debt would read as owed again. For the same reason that debt cannot
   be deleted by itself. A pawn debt that was paid off stays, as an ordinary debt.
6. **An asset sold on one device and pawned on another** reads Sold, and its page says that a pawn
   debt is still open. The debt keeps counting in the warnings.
7. **A lost asset's result** is minus the loss, minus upkeep: €2,000 bike, pawned for €800, €200
   upkeep gives −€1,400.
8. **A loss shows in Summary, not in Daily's figures,** as it belongs to no account.
9. **Overdue money with no exchange rate** is shown in its own currency. The app says it cannot
   compare instead of leaving the debt out. The "at least half" rule waits until everything owed to
   you can be compared.
10. **A sale needs an account,** as the spec's table has no "none" for it. A buy may have none:
    "Already owned".
11. **`lose` is stored with `amount: 0`,** so every move keeps a number. The spec says it has none.

## Review Focus

1. **Records that arrive one without the other:** a sale without its buy, a loss before its pawn, a
   pawn debt without its asset. Expected: nothing is booked from half the facts (never the whole
   sale price as a gain), nothing throws, and it corrects itself when the rest arrives. Tests in
   Tasks 2 and 3.
2. **No exchange rate, with JPY or VND on one side.** Expected: the amount in the account's currency
   is asked for, gains convert at the sale's own rate, and warnings never show NaN or compare
   unlike amounts. Tests in Tasks 3 and 4.
3. **A pawn debt with compounding interest.** `LoanState.base` then holds interest too. Expected: the
   loss leaves interest out. Test in Task 2.
4. **A pawn paid off on one device and marked not redeemed on another.** Expected: the loss is the
   full buy price, so cash and totals still agree. Test in Task 2.
5. **Upkeep paid from an account in another currency, then moved to an account in the asset's
   currency.** Expected: `toAmount` goes away and the asset's upkeep follows. Test in Task 9.

## Execution Groups

Five subagents in three waves. One subagent takes one group and does its tasks in order. Only
wave 2 runs in parallel, and no file there has two owners.

```
Wave 1   G1 Logic and contract (Tasks 1-5)
Wave 2   G2 Asset screens (6-7) | G3 Finances and pawning (8) | G4 Transactions (9-10)
         coordinator merges and checks the whole (Task 11)
Wave 3   G5 Sample and docs (Tasks 12-13)
```

| Group | Needs | Owns (may change) |
|---|---|---|
| G1 Logic | – | `src/lib/`: `model`, `accounts`, `deals`, `assets`, `bookings`, `ledger`, `warnings`, `nav` and their tests; `app.tsx`; the stubs; the call sites Task 5 names |
| G2 Asset screens | G1 | `asset-view.tsx`, `asset-editor.tsx`, `asset-entry-sheet.tsx`, `asset-price.tsx` and tests |
| G3 Finances | G1 | `finances-view.tsx`, `finances-warnings.tsx`, `asset-row.tsx`, `loan-view.tsx`, `loan-editor.tsx` and tests |
| G4 Transactions | G1 | `move-draft.ts`, `move-sheets.tsx`, `move-row.tsx`, `pickers.tsx` and tests |
| G5 Sample and docs | Task 11 | Everything Tasks 12 and 13 list |

**Branches.** `feat/finances-assets` is the integration branch, cut from `main`; its first commit is
this plan. Waves 1 and 3 commit to it. In wave 2 each group has its own worktree, cut from its tip
after wave 1:

```bash
git worktree add .claude/worktrees/g2-assets -b feat/finances-assets-g2 feat/finances-assets
```

```bash
git worktree add .claude/worktrees/g3-finances -b feat/finances-assets-g3 feat/finances-assets
```

```bash
git worktree add .claude/worktrees/g4-moves -b feat/finances-assets-g4 feat/finances-assets
```

Run `pnpm install --frozen-lockfile` in each. Dev server ports: 5203, 5204 and 5205.

**The built files always conflict.** Never merge `index.html`, `script.js` or `style.css` by hand;
rebuild, as Task 11 says.

**Review gate.** After each group a fresh reviewer checks its diff against its tasks and the spec,
and its fixes land before the group is merged. After Task 13 one last reviewer reads the whole
branch. Nothing is pushed, opened as a PR or merged into `main` without the user's word.

## File Structure

| File | Responsibility |
|---|---|
| `src/lib/assets.ts` (new) | An asset's records: status, gain or loss, result, estimate; writing and removing them |
| `src/lib/warnings.ts` (new) | The two warnings, in words, across currencies |
| `src/lib/deals.ts` | Gains pawns: `pawnOf`, a debt closed by a loss, what is unpaid without interest |
| `src/components/asset-view.tsx` (new) | An asset's page: figures, upkeep, history, actions |
| `src/components/asset-editor.tsx` (new) | A new asset with its buy; an asset's name, colour and purpose |
| `src/components/asset-entry-sheet.tsx` (new) | The pane for its buy, sale or loss |
| `src/components/asset-price.tsx` (new) | The pane for the latest market price |
| `src/components/asset-row.tsx` (new) | An asset's row in Finances |
| `src/components/finances-warnings.tsx` (new) | The warnings above the switch |

---

### Task 1: The new types and safe loading

**Files:** Modify `src/lib/model.ts`, `accounts.ts` (`currencyLocked` only),
`src/components/move-sheets.tsx` (`TYPE_LABEL` only). Test `model.test.ts`, `accounts.test.ts`.

**Interfaces produced:**

```ts
// model.ts
export type AccountType = EverydayType | DealType | "asset";
// Account gains: pawnOf?: string (a debt's: the asset's id)
//                market?: { price: number; date: string } (an asset's, whole units)
export type MoveKind = /* today's */ | "buy" | "sell" | "lose";
// Move gains:    asset?: string (on upkeep, a `spend`; `toAmount` is then the amount in the
//                asset's currency, set only when it differs from the account's)
// Loan gains:    pawnOf?: string;  closed?: string (the date its asset was not redeemed)
export const SYSTEM_CATEGORIES = ["Interest", "Fees", "Asset gain", "Asset loss"] as const;
// DEFAULT_CATEGORIES ends with ["Asset gain", "green"], ["Asset loss", "red"]
```

- [ ] **Step 1: Write the failing tests**

```ts
// model.test.ts
it("keeps an asset with its market price, and drops a price it cannot read", () => {
  const read = (market: unknown) =>
    parseState({ accounts: [{ id: "x", type: "asset", name: "Bike", market }], moves: [] })
      .accounts[0];
  expect(read({ price: 1900, date: "2026-12-01" })?.market).toEqual({
    price: 1900, date: "2026-12-01",
  });
  for (const bad of [{ price: "1900", date: "2026-12-01" }, { price: 0, date: "" }, 5]) {
    expect(read(bad)).not.toHaveProperty("market");
  }
});
it("gives a loss with no amount a zero, and adds the asset categories to an old list", () => {
  const s = parseState({
    accounts: [],
    moves: [{ id: "m", kind: "lose", from: "x" }],
    settings: { categories: [{ name: "Food", color: "green" }] },
  });
  expect(s.moves[0]?.amount).toBe(0);
  expect(s.settings.categories.map((c) => c.name)).toEqual([
    "Food", "Interest", "Fees", "Asset gain", "Asset loss",
  ]);
});
it("drops parts that do not add up to the amount", () => {
  const parts = (amount: number, list: number[]) =>
    parseState({
      accounts: [],
      moves: [{ id: "m", kind: "spend", amount, parts: list.map((n) => ({ category: "", amount: n })) }],
    }).moves[0]?.parts;
  expect(parts(1.23, [0.74, 0.49])).toHaveLength(2);
  expect(parts(200, [120, 70])).toBeUndefined();
});

// accounts.test.ts
it("fixes an asset's currency once upkeep or a pawn names it", () => {
  const x = state({ accounts: [account({ id: "x", type: "asset" })] });
  expect(currencyLocked(x, "x")).toBe(false);
  x.moves.push(move({ id: "m", from: "bank", asset: "x" }));
  expect(currencyLocked(x, "x")).toBe(true);
  x.moves = [];
  x.accounts.push(account({ id: "d", type: "debt", pawnOf: "x" }));
  expect(currencyLocked(x, "x")).toBe(true);
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib/model.test.ts src/lib/accounts.test.ts`.
  Expected: FAIL.
- [ ] **Step 3: Implement.** Parts add up when they are within 0.005 of the amount; otherwise the
  move books its full amount as uncategorised, as for malformed parts today. Every
  `Record<MoveKind, …>` that stops compiling gets its entry: "Bought", "Sold", "Lost" in
  `TYPE_LABEL`.
- [ ] **Step 4: Run** `timeout 100 pnpm check`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(model): add assets, their moves and pawn debts`

---

### Task 2: An asset's records

**Files:** Modify `src/lib/deals.ts`. Create `src/lib/assets.ts`, `assets.test.ts`. Test
`deals.test.ts`.

**Interfaces produced:**

```ts
// deals.ts. It finds a pawn's loss from the moves alone (kind "lose", `from` = pawnOf), so a debt
// whose asset has not arrived still reads right.
// dealOf sets `pawnOf`, and `closed` to the loss's date when the debt was not paid off by then.
// writeDeal keeps `pawnOf`, and writes a new deal's.
/** loanState, with nothing owed, due or scheduled on a closed deal. */
export function dealState(loan: Loan, asOf: string): LoanState;
/** Not archived and not closed. */
export const openDeals: (s: AppState) => Loan[];
/** Lent and never repaid over all entries, minor units, without interest or charges. */
export const unpaidBase: (loan: Loan) => number;
/** "" or why this deal has to stay: its asset's loss is worked out from it. */
export function dealDeleteProblem(s: AppState, id: string): string;

// assets.ts
export type AssetStatus = "owning" | "pawned" | "sold" | "lost";
export const isAsset: (a: Account) => boolean;
export const assetById: (s: AppState, id?: string) => Account | undefined; // assets only
export const assetsOf: (s: AppState) => Account[];
export const buyOf: (s: AppState, id: string) => Move | undefined;
/** Its sale or its loss. A sale comes first if hand-edited data holds both. */
export const endOf: (s: AppState, id: string) => Move | undefined;
/** Its pawn debts neither paid off nor closed, archived ones included. */
export const openPawns: (s: AppState, id: string, asOf: string) => Loan[];
export function assetStatus(s: AppState, id: string, asOf: string): AssetStatus;
export const upkeepOf: (s: AppState, id: string, asOf: string) => Move[];
/** What its sale or loss made, in its minor units: − is a loss. null: not ended, or no buy here. */
export function assetGain(s: AppState, id: string): number | null;
/** Minor units of the asset's currency; null where a record is missing or it does not apply. */
export type AssetState = {
  status: AssetStatus; buy: number | null; sell: number | null; upkeep: number;
  owed: number; result: number | null; ifSold: number | null; cashLeft: number | null;
};
export function assetState(s: AppState, a: Account, asOf: string): AssetState;

/** `amount` in the asset's currency, `side` the wallet or fund as in deals.ts. */
export type AssetEntry = {
  kind: "buy" | "sell" | "lose"; date: string; amount: number; side: EntrySide; notes: string;
  orig?: Orig; expr?: Expr;
};
export function writeAssetEntry(s: AppState, assetId: string, e: AssetEntry): void;
/** The wallet or fund a buy or sale used, for editing it. */
export function assetSide(m: Move): EntrySide;
/** "" or why a buy, sale or loss cannot be saved. */
export function assetEntryProblem(
  s: AppState, id: string, e: Pick<AssetEntry, "kind" | "date" | "side">, asOf: string,
): string;
/** "" or why it cannot be sold, archived or deleted: a pawn debt is open. */
export function pawnProblem(s: AppState, id: string, asOf: string): string;
export function removeEnd(s: AppState, id: string): void;
export function removeAsset(s: AppState, id: string): void;
```

- [ ] **Step 1: Write the failing tests** in `assets.test.ts`

```ts
const DAY = "2026-12-24";
const NONE = { account: "", amount: 0 };
const at = (amount: number) => ({ account: "bank", amount });
const entry = (kind: AssetEntry["kind"], date: string, amount: number, side = at(amount)) => ({
  kind, date, amount, side, notes: "",
});
/* Bank holds €5,000; the bike costs €2,000 and takes €200 of upkeep. */
function owned(): AppState {
  const s = state({
    accounts: [account({ id: "bank" }), account({ id: "x", type: "asset", name: "Bike" })],
    moves: [
      move({ id: "start", kind: "adjust", to: "bank", amount: 5000, date: "2026-01-01" }),
      move({ id: "fix", from: "bank", amount: 200, date: "2026-03-01", asset: "x" }),
    ],
  });
  writeAssetEntry(s, "x", entry("buy", "2026-02-01", 2000));
  return s;
}
function pawn(s: AppState, amount = 800, terms: Terms = { earn: "none", payback: "whenever" }) {
  writeDeal(s, {
    id: "d", kind: "borrowed", person: "Shop", currency: "EUR", start: "2026-04-01", notes: "",
    updated: "", terms, entries: [], pawnOf: "x",
  });
  writeEntry(s, "d", { id: "d1", date: "2026-04-01", kind: "lend", amount, notes: "" }, at(amount));
}
const repay = (s: AppState, amount: number, date = "2026-05-01") =>
  writeEntry(s, "d", { id: "d2", date, kind: "repay", amount, notes: "" }, at(amount));
const lose = (s: AppState) => writeAssetEntry(s, "x", entry("lose", "2026-06-01", 0, NONE));
const get = (s: AppState) => assetState(s, assetById(s, "x")!, DAY);
const bank = (s: AppState) => balanceOf(s, "bank", DAY);

it("follows the spec's motorbike to its sale", () => {
  const s = owned();
  expect(bank(s)).toBe(280000);
  expect(get(s)).toMatchObject({ status: "owning", buy: 200000, upkeep: 20000, ifSold: null });
  assetById(s, "x")!.market = { price: 1900, date: "2026-02-15" };
  expect(get(s)).toMatchObject({ ifSold: -30000, cashLeft: null, result: null });
  writeAssetEntry(s, "x", entry("sell", "2026-06-01", 1700));
  expect(get(s)).toMatchObject({ status: "sold", sell: 170000, result: -50000, ifSold: null });
  expect([bank(s), assetGain(s, "x")]).toEqual([450000, -30000]);
});
it("follows it pawned and never redeemed, and back when the loss is removed", () => {
  const s = owned();
  assetById(s, "x")!.market = { price: 1900, date: "2026-02-15" };
  pawn(s);
  expect(get(s)).toMatchObject({ status: "pawned", owed: 80000, ifSold: -30000, cashLeft: 110000 });
  expect(pawnProblem(s, "x", DAY)).toBe("It has an open pawn debt. Pay that off first.");
  lose(s);
  expect(get(s)).toMatchObject({ status: "lost", owed: 0, result: -140000 });
  expect([bank(s), assetGain(s, "x")]).toEqual([360000, -120000]);
  const debt = dealById(s, "d")!;
  expect(debt.closed).toBe("2026-06-01");
  expect(owedNow(dealState(debt, DAY))).toBe(0);
  expect(openDeals(s)).toEqual([]);
  removeEnd(s, "x");
  expect([get(s).status, openDeals(s).length]).toEqual(["pawned", 1]);
});
it("returns to owning when the pawn is paid off", () => {
  const s = owned();
  pawn(s);
  repay(s, 800);
  expect([get(s).status, pawnProblem(s, "x", DAY)]).toEqual(["owning", ""]);
});
it("loses the full price when it was not pawned, or its pawn was paid off", () => {
  const plain = owned();
  lose(plain);
  const paid = owned();
  pawn(paid);
  repay(paid, 800);
  lose(paid);
  expect([assetGain(plain, "x"), assetGain(paid, "x")]).toEqual([-200000, -200000]);
  expect(dealById(paid, "d")).not.toHaveProperty("closed");
});
it("leaves interest out of the loss, compounded or paid", () => {
  const s = owned();
  pawn(s, 800, { earn: "rate", rate: 120, payback: "whenever", compound: "month" });
  lose(s);
  expect(assetGain(s, "x")).toBe(-120000);
  // €100 paid after 30 days: €78.90 of interest, €21.10 of the €800
  repay(s, 100);
  expect(assetGain(s, "x")).toBe(-122110);
});
it("gains when it was pawned for more than it cost", () => {
  const s = owned();
  pawn(s, 2500);
  lose(s);
  expect(assetGain(s, "x")).toBe(50000);
});
it("keeps one end when two devices close it differently", () => {
  const s = owned();
  writeAssetEntry(s, "x", entry("sell", "2026-06-01", 1700));
  lose(s);
  const ends = s.moves.filter((m) => m.kind === "sell" || m.kind === "lose");
  expect(ends).toEqual([expect.objectContaining({ id: "end-x", kind: "lose", from: "x", amount: 0 })]);
  expect(ends[0]).not.toHaveProperty("to");
});
it("reads records that arrived one without the other", () => {
  const s = owned();
  writeAssetEntry(s, "x", entry("sell", "2026-06-01", 1700));
  const noBuy = { ...s, moves: s.moves.filter((m) => m.kind !== "buy") };
  expect(get(noBuy)).toMatchObject({ status: "sold", buy: null, result: null });
  expect(assetGain(noBuy, "x")).toBeNull();
  const noAsset = { ...s, accounts: s.accounts.filter((a) => a.id !== "x") };
  expect([assetGain(noAsset, "x"), bank(noAsset)]).toEqual([null, 450000]);
  pawn(s);
  expect([get(s).status, openPawns(s, "x", DAY).length]).toEqual(["sold", 1]);
  const early = owned();
  pawn(early);
  lose(early);
  early.accounts = early.accounts.filter((a) => a.id !== "x");
  expect(dealById(early, "d")?.closed).toBe("2026-06-01");
});
it("says why an entry cannot be saved", () => {
  const s = owned();
  const why = (kind: AssetEntry["kind"], date: string, side = at(1)) =>
    assetEntryProblem(s, "x", { kind, date, side }, DAY);
  expect(why("sell", "")).toBe("Pick a date.");
  expect(why("sell", "2026-01-31")).toBe("Pick a date on or after 2026-02-01, when you got it.");
  expect(why("sell", "2026-06-01", NONE)).toBe("Choose the account that received it.");
  expect([why("sell", "2026-06-01"), why("buy", "2026-02-01", NONE)]).toEqual(["", ""]);
  lose(s);
  expect(why("buy", "2026-06-02")).toBe("Pick a date on or before 2026-06-01, when it was lost.");
  removeEnd(s, "x");
  pawn(s);
  expect(why("sell", "2026-06-01")).toBe("It has an open pawn debt. Pay that off first.");
  expect(why("lose", "2026-06-01", NONE)).toBe("");
});
it("goes with its unredeemed debt when deleted, and leaves its upkeep", () => {
  const s = owned();
  pawn(s);
  lose(s);
  expect(dealDeleteProblem(s, "d")).toBe(
    "“Bike” was not redeemed, and its loss is worked out from this debt. Delete the asset instead.",
  );
  removeAsset(s, "x");
  expect(s.accounts.map((a) => a.id)).toEqual(["bank"]);
  expect(s.moves.map((m) => m.id)).toEqual(["start", "fix"]);
  expect(s.moves[1]).not.toHaveProperty("asset");
});
it("leaves a paid-off pawn as an ordinary debt when deleted", () => {
  const s = owned();
  pawn(s);
  repay(s, 800);
  removeAsset(s, "x");
  expect(s.accounts.map((a) => a.id)).toEqual(["bank", "d"]);
  expect(s.accounts[1]).not.toHaveProperty("pawnOf");
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib/assets.test.ts src/lib/deals.test.ts`.
  Expected: FAIL.
- [ ] **Step 3: Implement.** The writer replaces the record `buyOf` or `endOf` finds and keeps its
  id; a new one gets `buy-<asset id>` or `end-<asset id>`. The two amounts follow the rule in
  `deals.ts` `sides()`: `toAmount` only when the currencies differ, and an account that has not
  arrived is compared by amount; export that comparison rather than copying it. `orig` and `expr`
  describe the asset's side. `lose` has only `from`.
  `unpaidBase` is the lend entries minus the `base` parts of `loanSplits`; not
  `LoanState.base`, which holds compounded interest. A pawn debt in another currency (hand-edited
  data only) counts zero towards the loss. `ifSold` and `cashLeft` need a market price, a buy, and a
  status of owning or pawned; `cashLeft` only when pawned, using `owedNow`. `removeAsset` also drops
  `toAmount` from the upkeep it leaves.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(assets): work out status, gain and loss from the records`

---

### Task 3: What assets book, and their words

**Files:** Modify `src/lib/bookings.ts`, `ledger.ts`. Test `bookings.test.ts`, `ledger.test.ts`.

**Interfaces:** Consumes Task 2. Produces, in `ledger.ts`:

```ts
/** Assets in use: how many, how many pawned, and what they cost in minor units of `to`. */
export type AssetTotals = { owned: number; pawned: number; paid: number; missing: number };
export function assetTotals(s: AppState, rates: Rates | null, to: Cur, asOf: string): AssetTotals;
```

- [ ] **Step 1: Write the failing tests**

```ts
// bookings.test.ts, with `lines` as there. Build the assets with writeAssetEntry.
it("books only what a sale lost, on the account that received it", () => {
  // bought for €2,000 from bank, sold for €1,700 to bank
  expect(lines(sold)).toEqual([["expense", "Asset loss", "bank", 30000, "EUR"]]);
});
it("books a gain as income, and nothing at the same price", () => {
  // sold for €2,100, then for €2,000
  expect(lines(gained)).toEqual([["income", "Asset gain", "bank", 10000, "EUR"]]);
  expect(lines(level)).toEqual([]);
});
it("converts at the sale's own rate", () => {
  // JPY asset: bought for ¥300,000, sold for ¥250,000 that arrived as €1,500
  expect(lines(yen)).toEqual([["expense", "Asset loss", "bank", 30000, "EUR"]]);
});
it("books a loss on no account, in the asset's currency", () => {
  // VND asset, already owned at ₫40,000,000, pawned for ₫5,000,000 (€170 to bank), not redeemed
  expect(lines(dong)).toEqual([["expense", "Asset loss", "", 35000000, "VND"]]);
});
it("books nothing for a sale whose buy, asset or account is missing", () => {
  expect([lines(noBuy), lines(noAsset), lines(noBank)]).toEqual([[], [], []]);
});

// ledger.test.ts: Bike bought from bank for €2,000, repaired, then sold or lost as above
it("names an asset's moves", () => {
  expect(titles).toEqual(["Bought Bike", "Sold Bike", "Lost Bike"]);
  expect(moveTitle(s, move({ id: "m", kind: "sell", from: "gone", to: "bank" }))).toBe("Sold an asset");
});
it("shows what moved, and for a loss what was lost", () => {
  expect([moveSigned(s, buy), moveSigned(s, sale), moveSigned(lost, loss)]).toEqual([
    "−€2,000.00", "+€1,700.00", "−€1,200.00",
  ]);
});
it("reads a buy entered in another currency on the asset's side", () => {
  const orig = { cur: "USD" as const, amount: 100, rate: 0.9 };
  // a JPY asset paid from bank (EUR)
  expect(moveOrigLine(s, move({ id: "m", kind: "buy", from: "bank", to: "yen", orig }))).toBe(
    "paid $100.00 at 1 USD = 0.9 JPY",
  );
});
it("finds upkeep by its asset, and leaves a loss out of Daily", () => {
  expect(ids(dailyMoves(s, { ...NO_FILTER, q: "bike" }))).toContain("fix");
  expect(ids(dailyMoves(lost, NO_FILTER))).not.toContain("end-x");
});
it("counts assets in use, and leaves out a price with no rate", () => {
  // Bike €2,000 owning, Ring €500 pawned, Land ₫40,000,000 owning, Phone sold
  expect(assetTotals(many, null, "EUR", DAY)).toEqual({
    owned: 3, pawned: 1, paid: 250000, missing: 1,
  });
});
it("leaves a closed pawn debt out of the band", () => {
  expect(loanTotals(dealsOf(lost), null, "EUR", DAY)).toMatchObject({
    youOwe: 0, overdue: 0, missing: 0,
  });
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib`. Expected: FAIL.
- [ ] **Step 3: Implement.** A sale books `assetGain`, times what arrived over what it sold for,
  rounded once. Only the move `endOf` returns books. `noAccountNote` now ends "that is on no
  account." in place of "that went to or from no account.", as a loss went nowhere; update its three
  expected texts. `loanTotals` skips closed deals.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(assets): book a gain or loss when an asset is sold or lost`

---

### Task 4: The two warnings

**Files:** Create `src/lib/warnings.ts`, `warnings.test.ts`.

**Interfaces:** Consumes `openDeals`. Produces:

```ts
export type Warning = { text: string; warn: boolean };
/** Overdue plus the next 30 days on debts, against wallets; null when nothing is due. */
export function debtWarning(s: AppState, rates: Rates | null, asOf: string): Warning | null;
/** "No due date: Alex, Car repair." or "". */
export function undatedDebts(s: AppState, asOf: string): string;
/** One for each person to watch, the largest first. */
export function personWarnings(s: AppState, rates: Rates | null, asOf: string): Warning[];
```

- [ ] **Step 1: Write the failing tests** (`asOf` 2026-12-24; `debt(id, cur, amount, due)` and
  `loan(id, person, cur, amount, due?)` are local builders over `writeDeal` and `writeEntry` with
  terms `{ earn: "none", payback: "due", due }`, or `whenever` without `due`; `held(cur, amount)`
  adds a wallet with that balance)

```ts
describe("debtWarning", () => {
  it("compares what is due with wallets, not funds or money owed to you", () => {
    // wallet €300, fund €9,000, a loan of €9,000 due tomorrow, a debt of €500 due 2027-01-23
    expect(debtWarning(s, null, DAY)).toEqual({
      text: "€500.00 due in the next 30 days, €300.00 in your wallets.", warn: true,
    });
  });
  it("is plain while there is enough, and null when nothing is due in time", () => {
    // wallet €500, then the same debt due 2027-01-24
    expect(debtWarning(enough, null, DAY)?.warn).toBe(false);
    expect(debtWarning(later, null, DAY)).toBeNull();
  });
  it("says what is overdue", () => {
    // €200 due 2026-12-01; then with €500 due 2027-01-10 too
    expect(debtWarning(over, null, DAY)?.text).toBe("€200.00 overdue, €300.00 in your wallets.");
    expect(debtWarning(both, null, DAY)?.text).toBe(
      "€700.00 overdue or due in the next 30 days, €300.00 in your wallets.",
    );
  });
  it("counts every payment that falls due in the 30 days", () => {
    // €800 at 12% paid each month from 2026-01-31, seen from 2026-01-31: 28 Feb only
    expect(debtWarning(monthly, null, "2026-01-31")?.text).toContain("€8.00 due");
    // seen from 2026-03-01: 28 Feb is overdue and 31 Mar is exactly 30 days away
    expect(debtWarning(monthly, null, "2026-03-01")?.text).toContain("€16.00 overdue or due");
  });
  it("needs no rate when everything is in one currency", () => {
    // main EUR; debt ₫5,000,000, wallet ₫3,000,000 and an empty € wallet
    expect(debtWarning(dong, null, DAY)).toEqual({
      text: "₫5,000,000 due in the next 30 days, ₫3,000,000 in your wallets.", warn: true,
    });
  });
  it("shows each currency and does not compare without a rate", () => {
    // debts ₫5,000,000 and ¥20,000, wallet €300
    expect(debtWarning(mixed, null, DAY)).toEqual({
      text:
        "₫5,000,000 and ¥20,000 due in the next 30 days, €300.00 in your wallets. " +
        "There is no exchange rate to compare them yet.",
      warn: false,
    });
    expect(debtWarning(mixed, { VND: 25000, JPY: 160 }, DAY)).toEqual({
      text: "€325.00 due in the next 30 days, €300.00 in your wallets.", warn: true,
    });
  });
  it("warns without a rate when the wallets are empty", () => {
    expect(debtWarning(mixedEmpty, null, DAY)).toEqual({
      text: "₫5,000,000 and ¥20,000 due in the next 30 days, nothing in your wallets.", warn: true,
    });
  });
  it("leaves out archived, paid-off and closed debts, and archived wallets", () => {
    expect(debtWarning(quiet, null, DAY)).toBeNull();
  });
});
it("names debts with no due date", () => {
  expect(undatedDebts(s, DAY)).toBe("No due date: Alex, Car repair.");
});
describe("personWarnings", () => {
  const texts = (x: AppState, rates: Rates | null = null) =>
    personWarnings(x, rates, DAY).map((w) => w.text);
  it("adds up one person over loans and investments, ignoring case", () => {
    // Minh €1,000 overdue, "minh " €600, MINH invested €500; Lan €900
    expect(texts(two)).toEqual([
      "Minh owes you €2,100.00 over 3 deals, 1 overdue. 70% of what you’re owed.",
    ]);
  });
  it("says nothing of a single person, unless overdue", () => {
    expect([texts(one), texts(oneOverdue)]).toEqual([
      [], ["Minh owes you €1,000.00 over 1 deal, 1 overdue."],
    ]);
  });
  it("warns at exactly half, not below", () => {
    // Minh and Lan €500 each; then Minh, Lan and An €500 each
    expect([texts(half).length, texts(thirds)]).toEqual([2, []]);
  });
  it("still names an overdue person when nothing can be compared", () => {
    // Minh ₫2,000,000 overdue, Lan €900, no rate
    expect(texts(apart)).toEqual(["Minh owes you ₫2,000,000 over 1 deal, 1 overdue."]);
  });
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib/warnings.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** What is due by day D is
  `loanState(loan, D).overdue` plus `next` when it is dated exactly D: `next` alone would miss a
  second payment inside the 30 days. Sums drop zeros first; amounts in one currency add up in it, a
  mix converts to the main currency, and if any rate is missing each currency is listed. Due and
  wallets are compared only in one shared currency. "No due date" means something is owed with
  nothing overdue and no `next`. A person's name is trimmed, and shown as on their largest deal.
  A deal with nothing owed does not count.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(finances): word the upcoming debt and one-person warnings`

---

### Task 5: Navigation, the shell and shared rows

**Files:** Modify `src/lib/nav.ts`, `src/app.tsx`, `src/components/account-view.tsx`
(`accountPageId`), `loan-sheets.tsx` (`AccountRows`, `sideOptions`), `summary-view.tsx` (`DueSoon`),
and the calls to `fromAccount` and `carried` in `move-sheets.tsx`, `loan-editor.tsx`,
`loan-entry-sheet.tsx`, `loan-view.tsx`. Create stubs `asset-view.tsx`, `asset-editor.tsx`,
`asset-entry-sheet.tsx`, `asset-price.tsx`. Test `nav.test.ts`, `account-view.test.ts`.

**Interfaces produced:**

```ts
// nav.ts
/** The pages a record was opened from. They stay under it, and leaving it returns to them. */
export type Under = { account?: string; asset?: string };
// Nav gains:
//   { kind: "asset"; id: string; account?: string }
//   { kind: "asset-edit"; id: string | null; account?: string }
//   { kind: "asset-entry"; id: string; entry: "buy" | "sell" | "lose"; account?: string }
//   { kind: "asset-price"; id: string; account?: string }
// move, move-edit, loan, loan-edit and loan-entry gain `asset?: string`.
// loan-edit gains `pawnOf?: string`. MovePreset gains `asset?: string`.
/** Replaces fromAccount. Leaving (null) returns to the asset's page, else the account's. */
export function fromPage(next: Nav, under: Under): Nav;
export const carried: (ctx: Ctx, under: Under) => Ctx;
/** The asset whose page shows, under its own panes and what was opened from it. */
export function assetPageId(nav: Nav): string | null;

// loan-sheets.tsx: AccountRows gains `none?: string | null` (default "Not from an account"; null
// offers no empty choice, so "" reads "Choose an account") and `label?: string` (default "Account")

// asset-*.tsx, each a stub that returns null
export function AssetView({ ctx, nav }: { ctx: Ctx; nav: Nav });
export function AssetEditor({ ctx, nav }: { ctx: Ctx; nav: Nav });
export function AssetEntryEditor({ ctx, nav }: { ctx: Ctx; nav: Nav });
export function AssetPricePane({ ctx, nav }: { ctx: Ctx; nav: Nav });
```

- [ ] **Step 1: Write the failing tests** (the existing `fromAccount` tests move to `fromPage`)

```ts
it("returns to the asset's page first, then to the account's", () => {
  const under = { account: "a", asset: "x" };
  const page = fromPage(null, under);
  expect(page).toEqual({ kind: "asset", id: "x", account: "a" });
  expect(fromPage({ kind: "loan", id: "d" }, under)).toEqual({ kind: "loan", id: "d", ...under });
  expect(fromPage({ kind: "asset-price", id: "x" }, { account: "a" })).toEqual({
    kind: "asset-price", id: "x", account: "a",
  });
});
it("keeps the asset's page under its panes and what it opened", () => {
  expect(assetPageId({ kind: "asset", id: "x" })).toBe("x");
  expect(assetPageId({ kind: "asset-entry", id: "x", entry: "sell" })).toBe("x");
  expect(assetPageId({ kind: "asset-edit", id: "x" })).toBe("x");
  expect(assetPageId({ kind: "loan-edit", id: null, fromView: false, pawnOf: "x", asset: "x" })).toBe("x");
  expect(assetPageId({ kind: "move", id: "m", asset: "x" })).toBe("x");
  expect([assetPageId({ kind: "asset-edit", id: null }), assetPageId(null)]).toEqual([null, null]);
});
// account-view.test.ts
it("stays under an asset opened from its transactions", () => {
  expect(accountPageId({ kind: "asset", id: "x", account: "a" })).toBe("a");
});
```

- [ ] **Step 2: Implement.** `app.tsx` mounts `AssetView` right after `AccountView`, so a
  transaction or a debt opens over it, and the three panes after `AccountEditor`. Summary's
  `DueSoon` reads `openDeals`. The other files change only their `fromAccount` and `carried` calls.
- [ ] **Step 3: Run** `timeout 100 pnpm check`. Expected: PASS.
- [ ] **Step 4: Commit** `feat(shell): mount the asset page and panes`

---

### Task 6: Adding an asset, and its page

**Files:** Modify `src/components/asset-editor.tsx`, `asset-view.tsx`. Create `asset-view.test.ts`.

**Interfaces:** Consumes Tasks 2, 3 and 5. Produces, exported for its test,
`assetActions(status: AssetStatus, archived: boolean): string[]`, the labels of the ⋯ menu in order;
and for Task 11 `runDeleteAsset(ctx: Ctx, asset: Account, onDone?: () => void): Promise<void>`.

- [ ] **Step 1: Write the failing test**

```ts
it("offers what each status allows", () => {
  expect(assetActions("owning", false)).toEqual([
    "Sell", "Pawn", "Mark as lost", "Set market price", "Edit", "Archive", "Delete",
  ]);
  expect(assetActions("pawned", false)).toEqual([
    "Not redeemed", "Add upkeep", "Set market price", "Edit", "Archive", "Delete",
  ]);
  expect(assetActions("sold", false)).toEqual(["Add upkeep", "Edit", "Archive", "Delete"]);
  expect(assetActions("lost", true)).toEqual(["Delete Forever"]);
});
```

- [ ] **Step 2: Editor.** New: name, `MoneyFields` for the price, date ("Bought"), `AccountRows`
  labelled "Paid from" with `none` "Already owned", currency, colour (default brown), purpose. Until
  the user picks a currency it follows the paying account, as `DealFields` does. Problems: "Name it
  first.", then the amount's, the side's and `assetEntryProblem`. Save adds the account and its buy
  in one `change` and opens the asset's page. Editing: name, colour and purpose only, with the hint
  "Change its price or date under History."; the currency shows as text.
- [ ] **Step 3: Page.** Crumb "Finances", or the account it was opened from. Main button: "Add
  upkeep" when owning, "Repay the debt" when pawned (opens the debt's page, `asset` set), "Restore"
  when archived, none when sold or lost. Rows, each left out when it does not apply: Status (`Pill`:
  Owning green, Pawned orange, Sold blue, Lost red), Bought for, Upkeep, Sold for, Result, Market
  price ("€1,900.00 on 15 Feb"), If sold now ("about −€300.00"), Pawn debt, Cash after the debt
  ("about €1,100.00"), Purpose. A missing buy shows the hint "Its buy hasn’t arrived on this device
  yet, so there is no result."
- [ ] **Step 4: Notes on the page.** Sold with an open pawn: `Banner` "Its pawn debt is still open."
  with a button to the debt. Lost with a closed pawn: `Banner` "Not redeemed. Its debt is closed and
  nothing more is owed."
- [ ] **Step 5: History.** Its buy, its sale or loss, and its pawns, newest first. A buy, sale or
  loss opens `asset-entry`; a pawn opens its debt. Below it "Upkeep": `MoveRow`s that open the
  transaction with `asset` set. "Add upkeep" opens `move-edit` with
  `preset: { kind: "spend", asset: id }`. Pawn opens `loan-edit` with `kind0: "borrowed"`, `pawnOf`
  and `asset`.
- [ ] **Step 6: Archive and Delete.** Both refuse with `tell` and `pawnProblem`. Delete's alert, from
  `balanceChange` over `removeAsset`: "Its buy and sale go with it, and the balance of Bank changes.
  Its upkeep stays as spending.", plus "Its unredeemed pawn debt goes too." when there is one.
- [ ] **Step 7: Run** `timeout 100 pnpm check`, then **commit** `feat(assets): add an asset and its page`

---

### Task 7: Selling, losing and pricing an asset

**Files:** Modify `src/components/asset-entry-sheet.tsx`, `asset-price.tsx`. Create
`asset-entry-sheet.test.ts`.

**Interfaces:** Consumes Tasks 2 and 5. Produces, exported for its test,
`outcomeLine(s: AppState, id: string, e: AssetEntry): string`.

- [ ] **Step 1: Write the failing test** (`owned` and `pawn` as in Task 2)

```ts
it("says what a sale or a loss will count as", () => {
  const s = owned();
  expect(outcomeLine(s, "x", entry("sell", "2026-06-01", 1700))).toBe("€300.00 counts as Asset loss.");
  expect(outcomeLine(s, "x", entry("sell", "2026-06-01", 2100))).toBe("€100.00 counts as Asset gain.");
  expect(outcomeLine(s, "x", entry("sell", "2026-06-01", 2000))).toBe("You got back what you paid.");
  pawn(s);
  expect(outcomeLine(s, "x", entry("lose", "2026-06-01", 0, NONE))).toBe("€1,200.00 counts as Asset loss.");
  expect(outcomeLine(s, "x", entry("buy", "2026-02-01", 2000))).toBe("");
});
```

- [ ] **Step 2: The pane.** One `Sheet` for the three. Titles: "Sell Asset", "Mark as Lost" ("Not
  Redeemed" while pawned), and "Edit Buy", "Edit Sale", "Edit Loss" for a saved one. A buy and a sale
  show `MoneyFields`, Date, `AccountRows` ("Paid from" with "Already owned"; "Received in" with
  `none: null`), Notes. A loss shows Date and Notes, with `initialFocus="content"`. `outcomeLine`
  comes from writing the entry on a copy, and shows as a `Hint` once the amount is valid; for Not
  Redeemed add "Its debt is closed with nothing more owed."
- [ ] **Step 3: Saving.** Problems are the amount's, the side's, then `assetEntryProblem`. An edited
  entry passes its `assetSide` as `saved`, so its own rate holds. A saved sale or loss has Delete,
  confirmed by an alert ending "It goes back to Owning." or, with an open pawn once the loss is
  gone, "It goes back to Pawned, and its debt is owed again." A buy has no Delete.
- [ ] **Step 4: Market price.** Price in the asset's currency (`CrossField`) and its date, today by
  default. Each save replaces the last one. Emptying the price removes it: "Leave it empty to remove
  the price." Hint: "Only used for an estimate. It never changes a balance or a total." Problems: "The
  amount can't be worked out — fix the formula.", "Enter a price above zero.", "Pick a date."
- [ ] **Step 5: Verify in the browser** (port 5203, 393 × 852, light and dark): the spec's motorbike
  row by row, checking the account, Summary and the asset after each. Back and Escape close one layer
  at a time. A JPY asset sold into a EUR wallet with rates cleared asks for the euros.
- [ ] **Step 6: Run** `timeout 100 pnpm check`, then **commit** `feat(assets): sell, lose and price an asset`

---

### Task 8: Finances and pawning

**Files:** Modify `src/components/finances-view.tsx`, `loan-view.tsx`, `loan-editor.tsx`. Create
`finances-warnings.tsx`, `asset-row.tsx`. Test `loan-editor.test.ts`.

**Interfaces:** Consumes Tasks 2 to 5. `closedEditor` keeps its signature.

- [ ] **Step 1: Write the failing test**

```ts
it("returns to the asset from a pawn, saved or cancelled", () => {
  const pawn = {
    kind: "loan-edit", id: null, fromView: false, kind0: "borrowed", pawnOf: "x", asset: "x",
  } as const;
  const page = { kind: "asset", id: "x" };
  expect([closedEditor(pawn, "d", undefined), closedEditor(pawn, null, undefined)]).toEqual([page, page]);
});
```

- [ ] **Step 2: Warnings.** `FinancesWarnings({ ctx })` is the band's first child, above the switch,
  in all three sections: `debtWarning`, then `undatedDebts` in smaller text, then `personWarnings`. A
  plain line is white text on the band; a warning is the same text in a `rounded-2xl` tinted box with
  a warning mark and `role="status"`. With nothing to say it renders nothing.
- [ ] **Step 3: The switch** offers Loans, Investments, Assets. For Assets: kicker "Your assets",
  stats "owned", "paid for them" and "pawned" from `assetTotals`, the filter Active / Archive, + opens
  `asset-edit`, search by name. Empty: "No assets yet — add one with + for a motorbike, gold or
  land." The summary line counts assets and says how many prices had no rate. Move the three
  sections' texts into one table keyed by section.
- [ ] **Step 4: `AssetRow`.** Name; what it was bought for, or the result once sold or lost; status
  `Pill`; the line "about −€300.00 if sold now", the pawn's next due date, or "since 01 Feb". Its
  delete button uses `runDeleteAsset(ctx, asset, onDone?)`, exported by `asset-view.tsx`. That file
  belongs to G2: until the merge, open the asset's page from the row and leave the button out; Task 11
  adds it.
- [ ] **Step 5: Deal rows and page.** Both read `dealState`. A closed deal shows the pill "Not
  redeemed" and no main button; its history is read-only and its menu has only Archive and Delete. A
  pawn's line reads "pawn of Bike", its page has a "Pawn of" row and "Open Bike" in the menu; without
  the asset, "pawn of a removed asset" and no menu entry. Delete refuses with `dealDeleteProblem`. The
  deal's own colour shows as the kind's `Pill` on its row and page.
- [ ] **Step 6: Pawning in the editor.** With `pawnOf`: title "Pawn Asset"; no kind switch; currency
  fixed to the asset's; name starts as "Pawn of Bike"; the person's placeholder is "Who holds it?".
  Problems: the asset's `pawnProblem`, and "Pick a date on or after 2026-02-01, when you got it."
  for a start before the buy. A saved pawn keeps its kind and currency fixed even with no entries.
- [ ] **Step 7: Verify in the browser** (port 5204, 393 × 852, light and dark) with records put into
  `localStorage`: each warning plain and warning, on the band in both themes; a long name and three
  warnings at once do not push the switch off the screen; a pawned, a closed and an archived debt.
- [ ] **Step 8: Run** `timeout 100 pnpm check`, then **commit**
  `feat(finances): add the warnings, the Assets section and pawning`

---

### Task 9: Upkeep in the transaction editor

**Files:** Modify `src/lib/move-draft.ts`, `src/components/pickers.tsx`. Test `move-draft.test.ts`,
`pickers.test.ts`.

**Interfaces produced:** `MoveDraft` gains `asset: string` ("" for none). `arrivingCur` also
answers for a spend whose asset is in another currency.
`assetOptions(s: AppState, value: string): { value: string; label: string }[]`: "None", the assets
not archived, and the record's own.

- [ ] **Step 1: Write the failing tests** (`s` as in that file, plus asset `bike` in EUR and `gold`
  in JPY)

```ts
const upkeep = (asset: string, from = "bank") => ({
  ...patchDraft(s, newMoveDraft(s, { kind: "spend", from, asset }, null), {
    money: { text: "50", inCur: "EUR", rate: "", rateSet: false },
  }, null),
  name: "Service",
});
it("saves upkeep on its asset, with no second amount in one currency", () => {
  const m = draftMove(s, upkeep("bike"), "m");
  expect(m).toMatchObject({ kind: "spend", from: "bank", asset: "bike", amount: 50 });
  expect(m).not.toHaveProperty("toAmount");
});
it("asks for the amount in the asset's currency without a rate", () => {
  const d = upkeep("gold");
  expect(moveDraftProblem(s, d)).toBe("Type the amount in JPY.");
  const typed = patchDraft(s, d, { arrives: "8000", arrivesSet: true }, null);
  expect(draftMove(s, typed, "m")).toMatchObject({ amount: 50, toAmount: 8000, asset: "gold" });
});
it("drops the second amount when it moves to the asset's currency, and the asset with the type", () => {
  const saved = move({ id: "m", from: "bank", amount: 50, toAmount: 8000, asset: "gold", name: "Clean" });
  const x = { ...s, moves: [saved] };
  const d = moveDraftOf(x, saved, null);
  const money = { text: "8000", inCur: "JPY" as const, rate: "", rateSet: false };
  const yen = patchDraft(x, patchDraft(x, d, { from: "yen" }, null), { money }, null);
  expect(moveDraftProblem(x, yen)).toBe("");
  expect(draftMove(x, yen, "m")).toMatchObject({ from: "yen", amount: 8000, asset: "gold" });
  expect(draftMove(x, yen, "m")).not.toHaveProperty("toAmount");
  const income = patchDraft(x, d, { kind: "income" }, null);
  expect(income.money.text).toBe("50");
  expect(draftMove(x, income, "m")).not.toHaveProperty("asset");
});
it("cannot edit upkeep whose asset has not arrived", () => {
  expect(isEditable(s, move({ id: "m", from: "bank", asset: "gone" }))).toBe(false);
});
it("brings a move's accounts back after a look at Spending", () => {
  const d = pay(newMoveDraft(s, { kind: "move", to: "cash" }, null), "80");
  const spend = patchDraft(s, d, { kind: "spend" }, null);
  expect(patchDraft(s, spend, { kind: "move" }, null)).toEqual(d);
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib/move-draft.test.ts src/components/pickers.test.ts`.
  Expected: FAIL.
- [ ] **Step 3: Implement.** `arrivesSet` resets when `arrivingCur` changes, not only when `to` does.
  `receivedMoney` stays for moves only. `keptFields` leaves the old `asset` out, and `hasUnarrived`
  counts it. A completed split's transaction never has one.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(daily): record upkeep on an asset`

---

### Task 10: Assets on transactions

**Files:** Modify `src/components/move-sheets.tsx`, `move-row.tsx`. Test `move-sheets.test.ts`.

- [ ] **Step 1: Write the failing test:** for a buy, a sale and a loss whose asset is here,
  `pageActions` gives the button "Open Asset" and no menu; the button goes to
  `{ kind: "asset", id, account }`. With the asset gone it gives no button and only "Delete".
- [ ] **Step 2: Editor.** For spending, a row "Asset" with `assetOptions`, shown only when there is an
  asset to choose or one is set, and never for a fixed draft. The second amount's label is
  "In {asset}" for upkeep. The other labels stay.
- [ ] **Step 3: Page and row.** Upkeep has a row "Asset" with its name, and "In JPY" with its second
  amount. A buy, sale or loss has the banner "From an asset. Change it there and this follows." A
  sale also has "Asset gain" or "Asset loss" with the amount booked. Buys and sales keep a neutral
  amount colour: a sale at a loss would otherwise show +€1,700.00 in red.
- [ ] **Step 4: Going back.** `MoveView` and `MoveEditor` pass `asset` as well as `account` to
  `fromPage`, so upkeep opened from an asset returns to it. The crumb names the page it returns to.
- [ ] **Step 5: Verify in the browser** (port 5205): add, edit and delete upkeep on an asset put into
  `localStorage`, from a EUR wallet and with rates cleared from a JPY one.
- [ ] **Step 6: Run** `timeout 100 pnpm check`, then **commit** `feat(daily): open an asset from its transactions`

---

### Task 11: Merge wave 2 and check it as one app

Done by the coordinator on `feat/finances-assets`, once the three groups passed review.

- [ ] **Step 1: Confirm ownership.** `git diff --name-only feat/finances-assets...<branch>` lists only
  that group's files and the three built files.
- [ ] **Step 2: Merge** G2, G3, then G4. For each: `git merge --no-ff --no-commit <branch>`; for a
  conflict in the built files `git checkout --ours -- index.html script.js style.css`; then
  `pnpm build`, stage the three, commit. A conflict anywhere else means a shared file: stop.
- [ ] **Step 3: Join the seam.** Add the delete button to `AssetRow` with `runDeleteAsset`. Run
  `timeout 100 pnpm check`. Expected: PASS.
- [ ] **Step 4: Check across the groups in the browser** (393 × 852, light and dark), Bank at €5,000:
  1. The spec's motorbike: buy €2,000 (Bank €3,000, nothing spent), price €1,900 (estimate −€100),
     repair €200 (Bank €2,800, €200 spent, estimate −€300), sell €1,700 (Bank €4,500, €300 Asset
     loss, result −€500).
  2. Delete the sale. Pawn it for €800: Bank €3,600, debt listed under Loans, nothing spent.
  3. Not redeemed: €1,200 loss in Summary only, the debt closed and gone from the warnings. Delete
     the loss: Pawned again, €800 owed again.
  4. Repay €800: Owning again. The offer to archive the debt works from the asset's page.
  5. A pawn due in 10 days with €300 in wallets and €9,000 in a fund warns.
  6. Delete the asset: the alert names Bank, upkeep stays in Daily, Bank follows.
  7. Bank's page, a sale on it, Open Asset, its debt: Back returns one step at a time to Bank.
  8. The same path with a VND asset, a EUR wallet and no rates.
- [ ] **Step 5: Check late records.** With the state from step 4.3, remove in turn the buy, the
  asset, the debt and the debt's first entry from `localStorage` and reload: nothing throws, no NaN,
  and no whole price is booked.
- [ ] **Step 6: Fix** what this finds, one commit per fault; then `git worktree remove` the three
  worktrees and delete their branches.

---

### Task 12: The sample

**Files:** Modify `data/seed.js`, `src/lib/seed.test.ts`.

- [ ] **Step 1: Write the failing test:** the seed's account types also include `"asset"`; the asset
  reads "owning" with an estimate that is not null; every `asset` on a move is an asset.
- [ ] **Step 2: Implement.** Add "City bike": bought 2026-10-05 for €600 from `sample-main`, a €45
  service on 2026-11-20 as Maintenance, market price €520 on 2026-12-10. Update the shape comment:
  the type, `market?`, `pawnOf?`, `asset?`, and the kinds `buy`, `sell`, `lose`.
- [ ] **Step 3: Run** `timeout 100 pnpm check`, then **commit** `feat(seed): add a sample asset`

---

### Task 13: Docs and acceptance

**Files:** Modify `AGENTS.md`, `README.md`, `src/components/info-sheets.tsx`.

- [ ] **Step 1: `AGENTS.md`.** Remove the "not built yet" sentence; add the new files to Layout; name
  `fromPage` in place of `fromAccount`. Add these invariants, each with the failure it prevents: an
  asset's status is never stored; its sale and its loss share the id `end-<asset id>`; not redeemed is
  one record and the debt's closing is derived; a pawn debt is in its asset's currency; the loss uses
  `unpaidBase`, not `LoanState.base`; readers of deals use `dealState` or `openDeals`; a sale without
  its buy books nothing; the market price never reaches a total; the four system categories stay.
- [ ] **Step 2: `README.md`, Help and About.** Describe the warnings, assets and pawning; update the
  data shape. Extend the 3.0.0 entry, as it is not released.
- [ ] **Step 3: Full pass on the built app** (393 × 852 and 1280 × 850, light and dark): fresh
  install shows the sample; every Task 11 check again; backup and restore keep a pawned asset; only
  the `webxdc.js` 404 in the console.
- [ ] **Step 4: Snaptic check.** Run
  `~/Workspace/mine/snaptic/scripts/open-local-miniapp.sh <app folder>` (`--no-build` reuses the last
  simulator build) with the real config, which already has the right values and is not edited. Buy,
  pawn and lose an asset there; the date of Mark as Lost does not open the calendar over the pane.
- [ ] **Step 5: Commit** `docs: describe the warnings, assets and pawning`

## Left out, for the user

Folded in: a deal's colour (Task 8), Move to Spending and back (Task 9), parts that do not add up
(Task 1). Still open, in files this plan does not change:

- Archived accounts that cancel out show "€0.00 in archived accounts" (`daily-view.tsx`).
- `GroupEditor` and `ExpenseEditor` are over the 100-line limit.
- The alert before completing a split says "It will be archived", but the list is called Completed.
