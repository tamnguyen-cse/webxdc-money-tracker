# Accounts and Daily Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`)
> syntax for tracking.

> The type called Current here was renamed Wallet (`type: "wallet"`) after this plan was built.

**Goal:** Make accounts real records with balances, replace the Transactions tab with Daily, and
move deals onto the new model.

**Architecture:** `accounts` and `moves` replace `transactions`, `loans` and the Settings account
list. A move is stored once with a `from` and a `to`; balances, interest lines and totals are
derived by pure modules. An adapter turns a deal account and its moves into the `Loan` the
interest engine already takes. New modules are added beside the old ones (Tasks 1 to 4), the
shared screen contract is fixed (Task 5), four groups move the screens in parallel (Tasks 6 to 9),
then the old model is removed (Task 11).

**Tech Stack:** React 19, Vite 8, Tailwind v4, TypeScript, Vitest, Liquid Glass UI via `@/ui`. No
new dependencies.

**Spec:** `docs/brainstorms/accounts-redesign-requirements.md` (approved 2026-12-23). Read it
first. This plan is its build step 1. Steps 2 (Finances: warnings, assets, pawning) and 3 (Splits:
covering account, Complete) get their own plans once this one has landed, as they build on the
interfaces below.

## Global Constraints

- Read `AGENTS.md` first. Its style, glass, Back and offline rules bind every task. Its rules on
  the storage key, migrations and linked transactions are replaced in Task 12.
- Never edit `src/components/liquid-glass/` or `src/ui/`; import glass only from `@/ui`.
- Work in minor units: `minor()`, `unitOf()`, `moneyMinor()` from `@/lib/money`.
- The calculations in `src/lib/loans.ts` do not change, and no expected value in
  `loans.test.ts` changes. Only the signatures named in Task 4 do.
- Moving money between accounts never counts as spending or income.
- A balance below zero is shown, never blocked. Copy: "Overspent by {amount}".
- Purpose is optional free text on an account. Nothing filters, groups or totals by it.
- Categories stay optional. Spending without one shows as "Uncategorised".
- Out of this plan: assets, pawning, the two Finances warnings, covering a split. Do not add
  their types or fields.
- Files kebab-case, imports via `@/`, functions ≤100 lines, 100-char lines.
- Before each commit run `pnpm build`; the hook runs `pnpm check` and refuses a stale build. Stage
  by path, and include `index.html`, `script.js` and `style.css` when they changed. Never use
  `--no-verify`. Leave `docs/migration_note.md` alone until Task 12.
- **Touch only the files your task lists.** If another file has to change, stop and report it: it
  belongs to another group.

## Review Focus

1. **A move between two currencies with no exchange rate** (the normal case inside the
   messenger). Expected: Save stays closed until the arriving amount is typed; never a zero or
   NaN. Tests in Tasks 5 and 7.
2. **A move whose account has not arrived by sync.** Expected: the known side still counts, the
   other shows "Removed account", nothing throws. Tests in Tasks 2 and 4.
3. **A spend dated next week.** Expected: listed, but not in today's balance or alert. Test in
   Task 2.
4. **Editing a transaction whose account is archived.** Expected: that account stays selected and
   selectable for that transaction. Test in Task 2.
5. **Restoring a backup from before this change.** Expected: refused with a message, current data
   untouched. Test in Task 11.

## Execution Groups

Seven subagents in four waves. One subagent takes one group and does its tasks in order, so tasks
that depend on each other share a context. Only wave 3 runs in parallel, and no file there has two
owners.

```
Wave 1   G1 Logic (Tasks 1-4)
Wave 2   G2 Contract (Task 5)
Wave 3   G3 Accounts (6) | G4 Daily (7) | G5 Deals (8) | G6 Splits + Summary (9)
         coordinator merges and checks the whole (Task 10)
Wave 4   G7 Cleanup and docs (Tasks 11-12)
```

| Group | Needs | Owns (may change) |
|---|---|---|
| G1 Logic | – | `src/lib/`: `model`, `fixtures`, `accounts`, `deals`, `bookings`, `ledger`, `loans` and their tests; the two calls named in Task 4 |
| G2 Contract | G1 | `nav.ts`, `app.tsx`, `money-draft.ts` and test, `pickers.tsx`, `move-row.tsx`, `cross-field.tsx`, the stubs |
| G3 Accounts | G2 | `account-editor.tsx`, `account-view.tsx`, `account-row.tsx` |
| G4 Daily | G2 | `move-draft.ts` and test, `move-sheets.tsx`, `daily-view.tsx` |
| G5 Deals | G2 | `loan-editor.tsx`, `loan-entry-sheet.tsx`, `loan-view.tsx`, `loan-sheets.tsx`, `finances-view.tsx` |
| G6 Splits + Summary | G2 | `splits.ts` and test, `splits-view.tsx`, `group-sheets.tsx`, `expense-sheet.tsx`, `summary-view.tsx` |
| G7 Cleanup | Task 10 | Everything Tasks 11 and 12 list |

**Why this avoids conflicts.** The files every screen needs (`nav.ts`, `app.tsx`, shared fields and
all of `src/lib/` but `move-draft` and `splits`) are finished in waves 1 and 2 and frozen in wave 3.
Each wave 3 component already exists as a mounted stub, so a group fills in its own file and never
edits the shell. Old files stay until wave 4, so nothing disappears under another group.

**Branches.** `feat/accounts-daily` is the integration branch. Its first commit holds this plan and
the spec, so every worktree has both. Waves 1, 2 and 4 commit to it. In
wave 3 each group works in its own worktree, cut from its tip after wave 2:

```bash
git worktree add .claude/worktrees/g3-accounts -b feat/accounts-daily-g3 feat/accounts-daily
```

and the same for `g4-daily`, `g5-deals` and `g6-splits`. Run `pnpm install --frozen-lockfile` in
each. Give each group its own dev server port (5203 to 5206), so browser checks and their
`localStorage` stay apart.

**The built files always conflict.** `index.html`, `script.js` and `style.css` are generated, and
every branch rebuilds them. Never merge them by hand; rebuild, as Task 10 says.

**Review gate.** After each group, a fresh reviewer checks its diff against its tasks and the spec,
and its fixes land before the group is merged. The next wave starts only when every group before it
is clean. After Task 12 one last reviewer reads the whole branch.

**Conflicts of design, not files.** A group that finds the contract wrong stops and reports. The
coordinator changes the contract on the integration branch and every wave 3 worktree merges it.

## File Structure

| File | Responsibility |
|---|---|
| `src/lib/model.ts` | Types, defaults, normalize, load, save |
| `src/lib/fixtures.ts` | Builders for tests: `account()`, `move()`, `state()` |
| `src/lib/accounts.ts` | Balances, default account, set balance, archive and delete rules |
| `src/lib/deals.ts` | Deal account + moves ⇄ the engine's `Loan`; writing deals and entries |
| `src/lib/bookings.ts` | What each move counts as: spending and income lines |
| `src/lib/ledger.ts` | Daily's list, filters, totals, titles; Summary's months |
| `src/lib/move-draft.ts` | The transaction editor's draft, its problems, the move it makes |
| `src/components/daily-view.tsx` | The Daily tab (replaces `transactions-view.tsx`) |
| `src/components/account-row.tsx` | The accounts strip at the top of Daily |
| `src/components/account-view.tsx` | An account's page, with the overspent alert |
| `src/components/account-editor.tsx` | New and edit pane for a current or fund; Set Balance pane |
| `src/components/move-sheets.tsx` | A transaction's page and editor (replaces `txn-sheets.tsx`) |
| `src/components/move-row.tsx`, `cross-field.tsx` | A transaction's list row; the amount on the other side of a currency change |
| `src/components/pickers.tsx` | `categoryOptions`, `accountOptions` for `Select` |

Removed in Task 11: `linked.ts`, `loan-txns.ts` and its test, `transactions-view.tsx`,
`txn-sheets.tsx`.

---

### Task 1: Account and move types

**Files:** Modify `src/lib/model.ts`, `src/lib/model.test.ts`. Create `src/lib/fixtures.ts`.

**Interfaces produced** (added beside the old types; `AppState` gains `accounts` and `moves`, and
`Settings` gains `defaultAccount?: string`):

```ts
export type EverydayType = "current" | "fund";
export type DealType = "loan" | "debt" | "investment";
export type AccountType = EverydayType | DealType;
export type Account = {
  id: string; type: AccountType; name: string; color: Colour; currency: Cur;
  purpose: string; updated: string; archived?: string;
  target?: number; targetDate?: string;               // fund
  person?: string; start?: string; terms?: Terms;     // deal
};
export type MoveKind = "spend" | "income" | "move" | "adjust" | "lend" | "repay" | "charge";
export type Move = {
  id: string; kind: MoveKind; date: string; from?: string; to?: string;
  amount: number; toAmount?: number; category?: string;
  name: string; notes: string; updated: string; spread?: boolean; orig?: Orig; expr?: Expr;
};
```

`fixtures.ts`: `account(over: Partial<Account> & { id: string }): Account` (defaults: current,
EUR, gray, name = id, purpose ""), `move(over: Partial<Move> & { id: string }): Move` (defaults:
spend, amount 1, date "2026-12-01"), `state(over?: Partial<AppState>): AppState` (empty lists,
main currency EUR).

- [ ] **Step 1: Write the failing tests** in `model.test.ts`

```ts
describe("accounts and moves", () => {
  it("reads missing lists as empty", () => {
    const s = upgrade({ transactions: [] });
    expect(s.accounts).toEqual([]);
    expect(s.moves).toEqual([]);
  });
  it("repairs an unknown currency and colour, and a deal without terms", () => {
    const s = upgrade({
      transactions: [],
      settings: { currency: "USD" },
      accounts: [{ id: "l", type: "loan", name: "Ann", currency: "ZZZ", color: "teal" }],
    });
    expect(s.accounts[0]).toMatchObject({
      currency: "USD", color: "gray", purpose: "", person: "Ann",
      terms: { earn: "none", payback: "whenever" },
    });
  });
  it("keeps the default account through save and load", () => {
    const storage = memoryStorage();
    const s = state({ accounts: [account({ id: "a" })] });
    s.settings.defaultAccount = "a";
    saveState(storage, s);
    expect(loadState(storage, undefined).settings.defaultAccount).toBe("a");
  });
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib/model.test.ts`. Expected: FAIL, `accounts` undefined.
- [ ] **Step 3: Implement** the types, the fixtures, and `normalize` for both lists. A record with
  no `id` is dropped. An account with an unknown `type` is kept as it is and shown nowhere, so an
  older copy of the app never damages a type added later. Test that too.
- [ ] **Step 4: Run** `pnpm check`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(model): add account and move records`

---

### Task 2: Balances and account rules

**Files:** Create `src/lib/accounts.ts`, `src/lib/accounts.test.ts`.

**Interfaces:**
- Consumes: Task 1.
- Produces (writers change the state they are given: call them on a copy):

```ts
export const isEveryday: (a: Account) => boolean;
export const accountById: (s: AppState, id?: string) => Account | undefined;
export const accountName: (s: AppState, id?: string) => string;   // "Removed account" if unknown
export function sideMinor(s: AppState, m: Move, side: "from" | "to"): number; // 0 if unknown
export function balances(s: AppState, asOf: string): Map<string, number>; // everyday only, minor
export function balanceOf(s: AppState, id: string, asOf: string): number;
export function everydayAccounts(s: AppState, shelf?: boolean): Account[]; // live, or archived
export function selectable(s: AppState, current?: string): Account[]; // live everyday + current
export function defaultAccountId(s: AppState): string;            // "" when none is usable
export function addAccount(s: AppState, a: Account): void;
export function setBalance(s: AppState, id: string, target: number, date: string, moveId: string): void;
export const currencyLocked: (s: AppState, id: string) => boolean; // has a move
export function archiveProblem(s: AppState, id: string): string;   // "" when allowed
export function deleteProblem(s: AppState, id: string): string;
export function archiveAccount(s: AppState, id: string, on: string): void;
export function removeAccount(s: AppState, id: string): void;
```

- [ ] **Step 1: Write the failing tests**

```ts
const s = () => state({
  accounts: [account({ id: "bank" }), account({ id: "fund", type: "fund" }),
             account({ id: "usd", currency: "USD" })],
  moves: [
    move({ id: "0", kind: "adjust", to: "bank", amount: 1000 }),
    move({ id: "1", kind: "move", from: "bank", to: "fund", amount: 200 }),
    move({ id: "2", kind: "spend", from: "fund", amount: 90 }),
    move({ id: "3", kind: "move", from: "bank", to: "usd", amount: 80, toAmount: 100 }),
  ],
});
const DAY = "2026-12-23";

it("adds the to side and takes the from side, each in its own currency", () => {
  expect(Object.fromEntries(balances(s(), DAY)))
    .toEqual({ bank: 72000, fund: 11000, usd: 10000 });
});
it("does not drift on cents", () => {
  const x = state({ accounts: [account({ id: "a" })], moves: [0.1, 0.2].map((amount, i) =>
    move({ id: `${i}`, kind: "income", to: "a", amount })) });
  expect(balanceOf(x, "a", DAY)).toBe(30);
});
it("leaves out a move dated after the day asked for", () => {
  const x = s();
  x.moves.push(move({ id: "9", from: "bank", amount: 5000, date: "2026-12-30" }));
  expect(balanceOf(x, "bank", DAY)).toBe(72000);
  expect(balanceOf(x, "bank", "2026-12-30")).toBe(-428000);
});
it("counts the known side of a move whose other account is missing", () => {
  const x = s();
  x.moves.push(move({ id: "9", kind: "move", from: "gone", to: "bank", amount: 10 }));
  expect(balanceOf(x, "bank", DAY)).toBe(73000);
  expect(accountName(x, "gone")).toBe("Removed account");
});
it("sets a balance up, down and below zero, and writes nothing when it is right", () => {
  const x = s();
  setBalance(x, "bank", -40, DAY, "c1");
  expect(balanceOf(x, "bank", DAY)).toBe(-4000);
  expect(x.moves.at(-1)).toMatchObject({ id: "c1", kind: "adjust", from: "bank", amount: 760 });
  setBalance(x, "bank", 10, DAY, "c2");
  expect(x.moves.at(-1)).toMatchObject({ kind: "adjust", to: "bank", amount: 50 });
  setBalance(x, "bank", 10, DAY, "c3");
  expect(x.moves.some((m) => m.id === "c3")).toBe(false);
});
it("makes the first current or fund the default, and clears it on archive", () => {
  const x = state();
  addAccount(x, account({ id: "l", type: "loan" }));
  expect(defaultAccountId(x)).toBe("");
  addAccount(x, account({ id: "a" }));
  addAccount(x, account({ id: "b" }));
  expect(defaultAccountId(x)).toBe("a");
  archiveAccount(x, "a", DAY);
  expect(defaultAccountId(x)).toBe("");
  addAccount(x, account({ id: "c" }));
  expect(defaultAccountId(x)).toBe("");
});
it("archives only at zero, deletes only without movements", () => {
  const x = s();
  expect(archiveProblem(x, "bank")).toBe("Its balance is €720.00. Move it or set it to zero first.");
  expect(deleteProblem(x, "bank")).toBe("It has transactions, so it can only be archived.");
  addAccount(x, account({ id: "new" }));
  expect([archiveProblem(x, "new"), deleteProblem(x, "new")]).toEqual(["", ""]);
});
it("offers an archived account only to the record that uses it", () => {
  const x = s();
  addAccount(x, account({ id: "old", archived: DAY }));
  expect(selectable(x).map((a) => a.id)).toEqual(["bank", "fund", "usd"]);
  expect(selectable(x, "old").map((a) => a.id)).toContain("old");
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib/accounts.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `accounts.ts`. `sideMinor` for `to` uses `toAmount ?? amount`.
  `archiveProblem` counts every move, including future ones. `setBalance` works from
  `balanceOf(s, id, date)` and names its move "Balance set".
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(accounts): derive balances and add account rules`

---

### Task 3: Deals over accounts and moves

**Files:** Create `src/lib/deals.ts`, `src/lib/deals.test.ts`.

**Interfaces:**
- Consumes: Tasks 1 and 2; `Loan`, `LoanEntry`, `loanState`, `loanSplits` as they are.
- Produces:

```ts
export const DEAL_KIND: Record<DealType, LoanKind>; // loan→lent, debt→borrowed, investment→invested
export const isDeal: (a: Account) => boolean;
export function dealOf(s: AppState, a: Account): Loan;
export function dealsOf(s: AppState): Loan[];       // archived ones included
export function dealById(s: AppState, id?: string | null): Loan | undefined;
export function dealIdOf(s: AppState, m: Move): string;   // "" when the move is not a deal's
/** The current or fund an entry used: "" for none; `amount` is in its currency. */
export type EntrySide = { account: string; amount: number };
export function entrySide(s: AppState, entryId: string): EntrySide;
export function writeDeal(s: AppState, loan: Loan): void;  // the account only, never entries
export function writeEntry(s: AppState, dealId: string, e: LoanEntry, side: EntrySide): void;
export function removeDeal(s: AppState, id: string): void; // the account and its moves
```

Rules the types do not show:
- The deal sits at `to` for a loan or investment's `lend` and `charge`, and at `from` for its
  `repay`; a debt is the mirror. A `charge` has only the deal's side.
- `Loan.notes` is the account's `purpose`. `Loan.name` is set only when the account's name differs
  from `person`; `writeDeal` stores `name ?? person`. `Loan.account` is "" until Task 11 removes it.
- An entry's id is its move's id. `orig` and `expr` on a deal's move describe the deal's side.
- `toAmount` is written only when the two currencies differ.
- New deal colours: loan green, debt orange, investment purple.

- [ ] **Step 1: Write the failing tests**

```ts
const deal = account({ id: "d", type: "loan", name: "Bike", person: "Robin", currency: "USD",
  start: "2026-10-01",
  terms: { earn: "rate", rate: 12, payback: "period", period: "month" } });
const base = () => state({ accounts: [account({ id: "bank" }), structuredClone(deal)] });
const lend: LoanEntry = { id: "e1", date: "2026-10-01", kind: "lend", amount: 2000, notes: "" };
const repay: LoanEntry = { id: "e2", date: "2026-11-01", kind: "repay", amount: 520, notes: "" };

it("round-trips entries and works out the same split as the engine", () => {
  const s = base();
  writeEntry(s, "d", lend, { account: "bank", amount: 1600 });
  writeEntry(s, "d", repay, { account: "bank", amount: 416 });
  expect(s.moves[0]).toMatchObject({ from: "bank", to: "d", amount: 1600, toAmount: 2000 });
  expect(s.moves[1]).toMatchObject({ from: "d", to: "bank", amount: 520, toAmount: 416 });
  const loan = dealById(s, "d")!;
  expect(loan).toMatchObject({ kind: "lent", person: "Robin", name: "Bike", currency: "USD" });
  expect(loan.entries).toEqual([lend, repay]);
  expect(loanSplits(loan).e2).toEqual({ interest: 2000, fees: 0, base: 50000 });
  expect(balanceOf(s, "bank", "2026-12-23")).toBe(-118400);
});
it("mirrors the sides for a debt", () => {
  const s = base();
  s.accounts[1] = { ...deal, type: "debt", currency: "EUR" };
  writeEntry(s, "d", lend, { account: "bank", amount: 2000 });
  expect(s.moves[0]).toMatchObject({ from: "d", to: "bank", amount: 2000 });
  expect(s.moves[0]).not.toHaveProperty("toAmount");
  expect(balanceOf(s, "bank", "2026-12-23")).toBe(200000);
});
it("records an entry that used no account", () => {
  const s = base();
  writeEntry(s, "d", lend, { account: "", amount: 0 });
  expect(s.moves[0]).toMatchObject({ to: "d", amount: 2000 });
  expect(s.moves[0]).not.toHaveProperty("from");
  expect(entrySide(s, "e1")).toEqual({ account: "", amount: 0 });
});
it("replaces an entry in place and changes its account", () => {
  const s = base();
  writeEntry(s, "d", lend, { account: "bank", amount: 1600 });
  writeEntry(s, "d", { ...lend, amount: 1000 }, { account: "", amount: 0 });
  expect(s.moves).toHaveLength(1);
  expect(balanceOf(s, "bank", "2026-12-23")).toBe(0);
});
it("removes a deal with its moves and nothing else", () => {
  const s = base();
  s.moves.push(move({ id: "x", from: "bank" }));
  writeEntry(s, "d", lend, { account: "bank", amount: 1600 });
  removeDeal(s, "d");
  expect([s.accounts.length, s.moves.map((m) => m.id)]).toEqual([1, ["x"]]);
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib/deals.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `deals.ts`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(deals): read and write deals as accounts and moves`

---

### Task 4: What counts as spending and income

**Files:** Create `src/lib/bookings.ts`, `src/lib/bookings.test.ts`, `src/lib/ledger.test.ts`.
Modify `src/lib/ledger.ts` (add beside the old functions, which stay until Task 11).

**Interfaces:**
- Consumes: Tasks 1 to 3.
- Produces:

```ts
// bookings.ts
export type Booking = { move: string; date: string; kind: "expense" | "income";
  category: string; account: string; minor: number; cur: Cur };
export function bookings(s: AppState): Booking[];
// ledger.ts
export type MoveType = "expense" | "income" | "move";
export type MoveFilter = { q: string; type: "" | MoveType; cat: string; month: string; account: string };
export const NO_FILTER: MoveFilter;
export function dailyMoves(s: AppState, f: MoveFilter): Move[];     // newest first
export function dailyBookings(s: AppState, f: MoveFilter): Booking[];
export function bookingTotals(list: Booking[], to: Cur, rates: Rates | null): Totals;
export function bookingSpend(list: Booking[], to: Cur, rates: Rates | null): [string, number][];
export function moveType(s: AppState, m: Move): MoveType;
export function moveTitle(s: AppState, m: Move): string;
export function moveSigned(s: AppState, m: Move, account?: string): string;
export function moveMeta(s: AppState, m: Move): string;             // date · account(s) · as entered
export function moveMonths(s: AppState): string[];
```

Rules:
- `spend` and `income` book their amount in their account's currency. `repay` books the engine's
  interest and fees as "Interest" and "Fees": income on a loan or investment, expense on a debt.
  Every other kind books nothing.
- With an everyday account, a repayment's lines are converted at the move's own rate:
  `Math.round(partMinor × accountSideMinor / dealSideMinor)`. Without one they stay in the deal's
  currency with `account: ""`.
- A move whose needed account is unknown books nothing.
- `dailyMoves` holds every move with a current or fund on either side. `cat` matches a move by its
  bookings; `account` matches either side. `dailyBookings` applies the same filter to the lines.
- `moveTitle` is `name`, or for a deal's move the words `loan-txns.ts` uses today ("Lent to Robin",
  "Robin paid you back", "Paid Robin back", "Return from …"), or "{from} to {to}" for a move.
- `moveSigned`: "−" for money leaving, "+" for money arriving. A move between two everyday
  accounts has no sign unless `account` says which side to show, in that side's currency.

- [ ] **Step 1: Write the failing tests**

```ts
// bookings.test.ts: `s` has bank (EUR) and Task 3's USD deal with both entries, plus:
//   spend 40 "Groceries" from bank, spend 5 with no category, move bank→fund 200, adjust, income 10
it("books spending, income and interest, and nothing for moves", () => {
  expect(bookings(s).map((b) => [b.kind, b.category, b.account, b.minor, b.cur])).toEqual([
    ["income", "Interest", "bank", 1600, "EUR"],
    ["expense", "Groceries", "bank", 4000, "EUR"],
    ["expense", "", "bank", 500, "EUR"],
    ["income", "", "bank", 1000, "EUR"],
  ]);
});
it("books a debt's interest as spending", () => {
  expect(bookings(debtState)).toMatchObject([{ kind: "expense", category: "Interest", minor: 2000 }]);
});
it("keeps interest in the deal's currency when no account was used", () => {
  expect(bookings(noAccountState)).toMatchObject([{ account: "", minor: 2000, cur: "USD" }]);
});
it("books nothing for a spend whose account is missing", () => {
  expect(bookings(state({ moves: [move({ id: "a", from: "gone" })] }))).toEqual([]);
});
// ledger.test.ts, over the same state
it("reads one account's spending by category", () => {
  const list = dailyBookings(s, { ...NO_FILTER, account: "bank" });
  expect(bookingSpend(list, "EUR", null)).toEqual([["Groceries", 4000], ["Uncategorised", 500]]);
});
it("finds a repayment under Interest and under the deal's name", () => {
  expect(dailyMoves(s, { ...NO_FILTER, cat: "Interest" }).map((m) => m.id)).toEqual(["e2"]);
  expect(dailyMoves(s, { ...NO_FILTER, q: "robin" }).map((m) => m.id)).toEqual(["e2", "e1"]);
});
it("signs a move by the account it is seen from", () => {
  const m = move({ id: "m", kind: "move", from: "bank", to: "fund", amount: 200 });
  expect([moveSigned(s, m), moveSigned(s, m, "bank"), moveSigned(s, m, "fund")])
    .toEqual(["€200.00", "−€200.00", "+€200.00"]);
});
it("counts what has no rate instead of guessing", () => {
  expect(bookingTotals(bookings(noAccountState), "EUR", null)).toEqual({ income: 0, expense: 0, missing: 1 });
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib/bookings.test.ts src/lib/ledger.test.ts`.
  Expected: FAIL.
- [ ] **Step 3: Implement** both modules. Run the engine once per deal, not once per move.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Free the deal totals from the old state.** Change `loanTotals` and `dueSoon` to take
  a list: `loanTotals(loans: Loan[], rates, to, asOf)` and `dueSoon(loans: Loan[], asOf, days?)`,
  both still skipping archived deals. In `loans.test.ts` change only how the tests call them. In
  `finances-view.tsx` and `summary-view.tsx` pass `data.loans` for now.
- [ ] **Step 6: Run** `pnpm check`. Expected: PASS, with no expected value changed in
  `loans.test.ts`.
- [ ] **Step 7: Commit** `feat(ledger): derive spending and income from moves`

---

### Task 5: The shared screen contract

**Files:** Modify `src/lib/nav.ts`, `src/app.tsx`, `src/lib/money-draft.ts`. Create
`src/lib/money-draft.test.ts`, `src/components/pickers.tsx`, `move-row.tsx`, `cross-field.tsx`,
and stubs `account-editor.tsx`, `account-view.tsx`, `account-row.tsx`, `move-sheets.tsx`,
`daily-view.tsx`.

**Interfaces:**
- Consumes: Tasks 1 to 4.
- Produces:

```ts
// nav.ts, added beside today's kinds ("txn" and "txn-edit" stay until Task 11)
export type MovePreset = { kind: "spend" | "income" | "move"; from?: string; to?: string };
| { kind: "account"; id: string }
| { kind: "account-edit"; id: string | null; fromView: boolean }
| { kind: "set-balance"; id: string }
| { kind: "move"; id: string; account?: string }          // account: the page to return to
| { kind: "move-edit"; id: string | null; fromView: boolean; preset?: MovePreset; account?: string }
// "loan-edit" gains: preset?: { account: string; amount: number }

// money-draft.ts
export function crossAmount(amount: number, from: Cur, to: Cur, rates: Rates | null): number;

// components
categoryOptions(s: AppState, value: string)                       // "None" first
accountOptions(s: AppState, value: string, none?: string)         // `none` labels a "" option
MoveRow({ ctx, m, account }: { ctx: Ctx; m: Move; account?: string })
CrossField({ label, cur, value, onChange }: { label: string; cur: Cur; value: string;
  onChange: (text: string) => void })
AccountRow({ ctx, shelf }: { ctx: Ctx; shelf: boolean })
DailyView({ ctx }); AccountView, AccountEditor, SetBalancePane, MoveView, MoveEditor ({ ctx, nav })
```

- [ ] **Step 1: Write the failing test**

```ts
it("converts to the other side's currency, or says it cannot", () => {
  expect(crossAmount(80, "EUR", "USD", { USD: 1.25 })).toBe(100);
  expect(crossAmount(1, "EUR", "JPY", { JPY: 160.4 })).toBe(160);
  expect(crossAmount(80, "EUR", "USD", null)).toBeNaN();
  expect(crossAmount(80, "EUR", "EUR", null)).toBe(80);
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib/money-draft.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `crossAmount`, the pickers, `CrossField` (a `Row` with a formula input)
  and `MoveRow`: title, `moveSigned`, category pill, `moveMeta`, and a tap that opens
  `{ kind: "move", id, account }`. It has the look of today's `TxnRow`, without a delete button.
- [ ] **Step 4: Stubs.** Each pane and page returns `null`. `AccountRow` returns `null`.
  `DailyView` renders a `TabHero` titled "Daily" and `AccountRow`.
- [ ] **Step 5: Shell.** In `app.tsx` label the dock tab "Daily", mount `DailyView` in place of
  `TransactionsView`, and mount the new pages and panes. Pages come before panes, so a pane opens
  over its page. Take out `TxnView` and `TxnEditor`; their files stay until Task 11.
- [ ] **Step 6: Run** `pnpm check` and open the app: every tab switches, with no new console errors.
- [ ] **Step 7: Commit** `feat(shell): add the Daily shell and shared fields`

---

### Task 6: Account pages and editors

**Files:** Fill in `src/components/account-editor.tsx` (with `SetBalancePane`), `account-view.tsx`,
`account-row.tsx`.

**Interfaces:** Consumes Tasks 1, 2, 4 and 5. Produces the components Task 5 names, unchanged.

- [ ] **Step 1: Editor.** Fields: type (Current / Fund, fixed once the account has moves), name
  (required: "Name the account."), purpose (one line, placeholder "What is it for? (optional)"),
  currency (disabled by `currencyLocked`), colour, and for a fund target and target date. A new
  account also has "Balance now", read with `readCalc`, so `-40` is accepted; Save calls
  `addAccount`, then `setBalance` dated today. Under the name field: "A name only, never an
  account number."
- [ ] **Step 2: Set Balance pane.** One amount field holding the current balance, the hint "Records
  the difference. It counts as neither spending nor income.", and Save calling `setBalance`.
- [ ] **Step 3: Account page** as a `RecordPage`, crumb "Daily". Shows the balance, purpose, fund
  progress ("€300.00 of €1,000.00 · 30%", and the date when set), this month's spending by
  category from `dailyBookings` with `account` set, and its transactions as
  `MoveRow` with `account` set (`PAGE` at a time). Main
  action: Edit, or Restore. Menu: Set balance, Use for daily spending (hidden when it is the
  default), Archive, Delete. A refusal from `archiveProblem` or `deleteProblem` shows with `tell`.
- [ ] **Step 4: Account row.** A sideways-scrolling strip of plain cards: name, balance, a
  "Default" pill, and the balance in red with "Overspent" below zero. The last card is "New
  account". With no accounts it is one full-width card: "Create your first account".
- [ ] **Step 5: Overspent alert** on the account page, when the balance today is below zero:
  "Overspent by €40.00" with Add income (`preset: { kind: "income", to: id }`), Move money
  (`preset: { kind: "move", to: id }`) and Borrow (`{ kind: "loan-edit", id: null, fromView: false,
  kind0: "borrowed", preset: { account: id, amount } }`, `amount` in whole units).
- [ ] **Step 6: Page under panes.** The account page stays open under `account-edit` with
  `fromView`, under `set-balance`, and under `move` and `move-edit` that carry its `account`, as
  `txnPageId` does today.
- [ ] **Step 7: Verify in the browser** (393 × 852, light and dark): create a current
  with balance 100 and a fund with target 1,000; set the current to `-40` and see it red; make the
  fund the default; archiving the current is refused with its balance; Escape closes one layer at
  a time; no console errors except the `webxdc.js` 404.
- [ ] **Step 8: Run** `pnpm check`. Expected: PASS.
- [ ] **Step 9: Commit** `feat(accounts): add account pages, editor and row`

---

### Task 7: Daily tab and the transaction editor

**Files:** Create `src/lib/move-draft.ts`, `src/lib/move-draft.test.ts`. Fill in
`src/components/move-sheets.tsx`, `daily-view.tsx`.

**Interfaces:**
- Consumes: Tasks 1, 2, 4 and 5; `MoneyDraft`, `moneyResult`.
- Produces: the components Task 5 names, unchanged, and in `move-draft.ts`:

```ts
export type MoveDraft = { kind: "spend" | "income" | "move"; name: string; date: string;
  from: string; to: string; category: string; notes: string; money: MoneyDraft;
  /** What arrives, when a move changes currency; `arrivesSet` once typed. */
  arrives: string; arrivesSet: boolean };
export function newMoveDraft(s: AppState, preset: MovePreset | undefined, rates: Rates | null): MoveDraft;
export function moveDraftOf(s: AppState, m: Move, rates: Rates | null): MoveDraft;
export function moveDraftProblem(s: AppState, d: MoveDraft): string;
export function draftMove(s: AppState, d: MoveDraft, id: string): Move; // call when there is no problem
```

- [ ] **Step 1: Write the failing tests** (`s` has bank EUR as default, cash EUR, usd USD)

```ts
const typed = (d: MoveDraft, text: string): MoveDraft => ({ ...d, money: { ...d.money, text } });

it("starts spending from, and income into, the default account", () => {
  expect(newMoveDraft(s, undefined, null)).toMatchObject({ kind: "spend", from: "bank" });
  expect(newMoveDraft(s, { kind: "income" }, null)).toMatchObject({ to: "bank" });
  expect(newMoveDraft(s, { kind: "move", to: "cash" }, null)).toMatchObject({ from: "bank", to: "cash" });
  expect(newMoveDraft(s, { kind: "move", to: "bank" }, null)).toMatchObject({ from: "", to: "bank" });
});
it("says what is missing", () => {
  const d = { ...newMoveDraft(s, undefined, null), name: "Market" };
  expect(moveDraftProblem(s, { ...typed(d, "5"), from: "" })).toBe("Choose an account.");
  expect(moveDraftProblem(s, { ...typed(d, "5"), name: "" })).toBe("Say what it was first (the title).");
  const m = typed(newMoveDraft(s, { kind: "move" }, null), "5");
  expect(moveDraftProblem(s, { ...m, to: "" })).toBe("Choose both accounts.");
  expect(moveDraftProblem(s, { ...m, to: "bank" })).toBe("Choose two different accounts.");
});
it("needs the arriving amount when there is no rate", () => {
  const m = typed(newMoveDraft(s, { kind: "move", to: "usd" }, null), "80");
  expect(moveDraftProblem(s, m)).toBe("Type how much arrives in USD.");
  const ok = { ...m, arrives: "100", arrivesSet: true };
  expect(moveDraftProblem(s, ok)).toBe("");
  expect(draftMove(s, ok, "m")).toMatchObject({ from: "bank", to: "usd", amount: 80, toAmount: 100 });
});
it("never stores a category on a move, or an account on the wrong side", () => {
  const m = { ...typed(newMoveDraft(s, { kind: "move", to: "cash" }, null), "5"), category: "Fun" };
  expect(draftMove(s, m, "m")).not.toHaveProperty("category");
  const spend = { ...typed(newMoveDraft(s, undefined, null), "5"), name: "x", to: "cash" };
  expect(draftMove(s, spend, "m")).not.toHaveProperty("to");
});
it("reads a saved move back unchanged", () => {
  const m = move({ id: "m", kind: "move", from: "bank", to: "usd", amount: 80, toAmount: 100, name: "" });
  expect(draftMove(s, moveDraftOf(s, m, { USD: 2 }), "m")).toMatchObject({ amount: 80, toAmount: 100 });
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib/move-draft.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `move-draft.ts`. A name is optional on a move. While `arrivesSet` is
  false, `arrives` follows `crossAmount`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Transaction page and editor.** The editor switches between Spending, Income and
  Move; a move shows From and To, and a `CrossField` "Arrives" when the currencies differ. The page of a deal's
  move has one action, "Open Loan", and no Delete. An `adjust` move can only be deleted. There is
  no Archive. Delete asks first and names the account whose balance changes.
- [ ] **Step 6: Daily view.** Band title "Daily"; summary "{n} accounts"; figures: total of current
  and fund balances in the main currency, spent this month, income this month. Then `AccountRow`,
  the tools row, the list and `ShowMore`. Filter menu: Accounts (Active / Archived, for the row),
  Type, Account, Category, Month. The totals line follows the filters. "+" opens a new transaction,
  or the account editor when there is no account yet.
- [ ] **Step 7: Verify in the browser.** Account screens are stubs here, so put a state with three
  accounts (those of `move-draft.test.ts`) into `localStorage`. Spend €40 from the default and see the band
  and totals change; filter to one account; move €80 to a USD account with rates cleared (Save
  refuses until "Arrives" is typed).
- [ ] **Step 8: Run** `pnpm check`, then **commit**
  `feat(daily): replace Transactions with the Daily tab`

---

### Task 8: Deals on the new model

**Files:** Modify `src/components/loan-editor.tsx`, `loan-entry-sheet.tsx`, `loan-view.tsx`,
`loan-sheets.tsx`, `finances-view.tsx`.

**Interfaces:** Consumes Tasks 1 to 5. Produces nothing another group uses.

- [ ] **Step 1: Move the screens** from `s.loans` to `dealById`, `dealsOf`, `writeDeal`,
  `writeEntry` and `removeDeal`. The deal editor's Notes field becomes Purpose, the same one-line
  field as on a current.
- [ ] **Step 2: Account per entry.** The entry pane, and the first amount of a new deal, get an
  Account row (`accountOptions` with none = "Not from an account"), starting at the default
  account. A charge has no such row. When the account's currency differs from the deal's, a
  `CrossField` "In {account}" starts at `crossAmount`, is editable, and is required when there is no rate:
  "Type the amount in {currency}." The account no longer sits on the deal.
- [ ] **Step 3: Deleting.** A deal's alert names the accounts whose balances change: "Its 3
  entries go with it, and the balance of Bank changes."
- [ ] **Step 4: Borrow.** `preset` fills the first amount and its account in a new Debt.
- [ ] **Step 5: Verify in the browser,** with a state holding one account "Bank" put into
  `localStorage`: lend €2,000 at 12% monthly from Bank dated one month back, record €520; the
  deal's page shows €20.00 of interest and €500.00 of base paid, and `moves` holds two records.
- [ ] **Step 6: Run** `pnpm check`, then **commit** `feat(finances): keep deals as accounts`

---

### Task 9: Splits stand alone; Summary reads the new model

**Files:** Modify `src/lib/splits.ts`, `src/lib/splits.test.ts`, `src/components/splits-view.tsx`,
`group-sheets.tsx`, `expense-sheet.tsx`, `summary-view.tsx`.

**Interfaces:**
- Consumes: Tasks 3, 4 and 5.
- Produces: `recordSettle(state, groupId, s)`, `removePayment`, `removeExpense` and `removeGroup`,
  which change only `groups`. `syncExpenseTxn`, `syncPaymentTxn`, `syncGroupTxns`, `linkedTxn` and
  `groupTxns` are gone.

- [ ] **Step 1: Replace** the linked-transaction tests in `splits.test.ts` with:

```ts
it("never touches accounts or moves", () => {
  const s = state({ groups: [g], accounts: [account({ id: "bank" })] });
  recordSettle(s, "g", { from: "a", to: "me", c: 3000 });
  removeExpense(s, "g", "e");
  removeGroup(s, "g");
  expect([s.moves, s.transactions, s.groups]).toEqual([[], [], []]);
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib/splits.test.ts`. Expected: FAIL (signature).
- [ ] **Step 3: Implement**, take the category options from `pickers.tsx` instead of `txn-sheets.tsx`,
  and drop the wording about linked transactions from the split screens.
  The hint on a split reads: "Splits stay separate from your accounts."
- [ ] **Step 4: Summary.** Replace `monthTotals`, `categorySpend`, `txnMonths` and `signed` with
  `bookings`, `bookingTotals`, `bookingSpend`, `moveMonths` and `moveSigned`. Work out `bookings`
  once per render. `dueSoon` takes `dealsOf(data)`. The calendar opens `{ kind: "move" }`. Layout and content stay as they are.
- [ ] **Step 5: Verify in the browser:** add a split expense and settle it; `accounts` and `moves` in
  `localStorage` stay the same. With a few moves put into `localStorage`, Summary shows their month.
- [ ] **Step 6: Run** `pnpm check`, then **commit** `feat(splits): stop writing transactions`

---

### Task 10: Merge wave 3 and check it as one app

Done by the coordinator on `feat/accounts-daily`, once all four groups passed review.

- [ ] **Step 1: Confirm ownership.** For each branch,
  `git diff --name-only feat/accounts-daily...feat/accounts-daily-g3` lists only that group's files
  and the three built files. Anything else goes back to its group.
- [ ] **Step 2: Merge one branch at a time,** in the order G3, G4, G5, G6. For each:

```bash
git merge --no-ff --no-commit feat/accounts-daily-g3
git checkout --ours -- index.html script.js style.css
pnpm build && git add index.html script.js style.css
git commit -m "merge: account pages"
```

  The first merge has no conflict in the built files; the `checkout` is then skipped. Any conflict
  outside them means two groups shared a file: stop and find out why.
- [ ] **Step 3: Run** `pnpm check`. Expected: PASS.
- [ ] **Step 4: Check across the groups in the browser** (393 × 852, light and dark), from empty data:
  1. Create Bank with €100, spend €140 from Daily: the account shows "Overspent by €40.00".
  2. Tap Borrow and save: Bank reads €0.00 and Finances shows you owe €40.00.
  3. Overspend again and clear it with Add income, then with Move money from a second account.
  4. Lend €2,000 at 12% monthly from Bank dated one month back, record €520: Daily shows €20.00
     of income under Interest, and Bank is €1,480 lower.
  5. Open a transaction from Bank's page, edit it, and land back on Bank's page.
  6. Tap a deal's transaction in Daily: Open Loan leads to the deal.
  7. Summary's month equals Daily's with that month filtered.
  8. Back closes one layer at a time, everywhere.
- [ ] **Step 5: Fix** what this finds, in the group's own files, one commit per fault. Then remove the
  four worktrees with `git worktree remove` and delete their branches.

---

### Task 11: Remove the old model

**Files:** Modify `src/lib/model.ts`, `model.test.ts`, `loans.test.ts`, `splits.test.ts`,
`ledger.ts`, `storage.ts`, `use-app-data.ts`, `deals.ts`, `fixtures.ts`,
`src/components/settings-view.tsx`, `info-sheets.tsx`, `data/seed.js`, `.oxlintrc.json`. Delete
with `git rm`: `src/lib/linked.ts`, `loan-txns.ts`, `loan-txns.test.ts`,
`src/components/txn-sheets.tsx`, `transactions-view.tsx`.

**Interfaces produced:**

```ts
export const STORAGE_KEY = "money-tracker-v2";
export type AppState = { accounts: Account[]; moves: Move[]; groups: Group[]; settings: Settings };
export type Settings = { currency: Cur; categories: ListValue[]; defaultAccount?: string };
export const SYSTEM_CATEGORIES = ["Interest", "Fees"] as const;
export function parseState(input: unknown): AppState;       // replaces upgrade()
export const looksLikeData: (v: unknown) => boolean;        // has accounts and moves lists
export const isOldBackup: (v: unknown) => boolean;          // has transactions, no accounts
```

Default categories, in order: Groceries, Housing, Bills, Transport, Eating out, Party, Shopping,
Health, Fun, Maintenance, Repair, Tax, Salary, Contribution, Other income, Interest, Fees. Colours
stay for existing names; Party pink, Maintenance brown, Repair orange, Tax red, Contribution cyan.

- [ ] **Step 1: Rewrite the tests** in `model.test.ts`; drop the migration ones.

```ts
it("starts empty with 17 categories and no account", () => {
  const s = loadState(memoryStorage(), undefined);
  expect([s.accounts, s.moves, s.groups]).toEqual([[], [], []]);
  expect(s.settings.categories).toHaveLength(17);
});
it("keeps an emptied category list, except the two the app writes", () => {
  const s = parseState({ accounts: [], moves: [], settings: { categories: [] } });
  expect(s.settings.categories.map((c) => c.name)).toEqual(["Interest", "Fees"]);
});
it("ignores data under the old key", () => {
  const storage = memoryStorage({ "money-tracker-v1": '{"transactions":[{"id":"a"}]}' });
  expect(loadState(storage, undefined).moves).toEqual([]);
});
it("tells an old backup from a new one", () => {
  expect(isOldBackup({ transactions: [], groups: [] })).toBe(true);
  expect(isOldBackup({ accounts: [], moves: [] })).toBe(false);
  expect(looksLikeData({ transactions: [], groups: [] })).toBe(false);
});
it("throws on JSON that is not this app's data", () => {
  const storage = memoryStorage({ [STORAGE_KEY]: '{"entries":[]}' });
  expect(() => loadState(storage, undefined)).toThrow("no accounts list");
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib/model.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Remove `Txn`, `Kind`, `SplitRef`, `LoanRef`, every migration and flag,
  `accountCur`, `ListKey` "accounts", `Loan.account` (and that line of the builder in
  `loans.test.ts`), and the old ledger functions. Remove the three flags from the oxlint
  allowance. `use-app-data.ts` still never overwrites data it could not read.
- [ ] **Step 4: Settings.** Remove the Accounts list. Interest and Fees cannot be removed. Restore
  answers an old backup with "This backup is from an older version." and "It can't be restored
  here. Nothing was changed." Counts read "{n} accounts · {n} transactions · {n} splits". Erase
  clears `money-tracker-v2` and `money-tracker-v1`.
- [ ] **Step 5: Seed.** Rewrite `data/seed.js` and its shape comment with synthetic data: a current,
  a cash current, a fund with a target, today's loan and investment, one debt, starting balances,
  a few spends with categories, one income, one move. Set `defaultAccount`. Add a test that
  evaluates the file with a stub `window` and checks `looksLikeData(MT_SEED)` and that every
  `from` and `to` names an account.
- [ ] **Step 6: Check nothing is left:**
  `rg -n "transactions:|\.transactions|\.loans\b|syncLoan|linkedTxn|_loanV|_curV|_settingsV" src`.
  Expected: no output.
- [ ] **Step 7: Run** `pnpm check`. Expected: PASS.
- [ ] **Step 8: Commit** `refactor(model)!: drop the transactions and loans shape`

---

### Task 12: Docs and acceptance

**Files:** Modify `AGENTS.md`, `README.md`, `src/components/info-sheets.tsx`. Delete
`docs/migration_note.md` with `trash` (untracked; confirm with the user first).

- [ ] **Step 1: `AGENTS.md`.** Update the intro and Layout. Replace the storage-key, migration,
  `split` and `loan` transaction invariants with these, each stated with the failure it prevents:
  a movement is stored once; balances, interest and totals are derived, never stored; an account's
  currency is fixed once it has a movement; `orig` and `expr` on a deal's move describe the deal's
  side; splits never write moves; a later shape change after release adds a versioned migration and
  keeps the key.
- [ ] **Step 2: `README.md`, Help and About.** Describe accounts, Daily and the default account;
  replace the data shape; take out the promise that a split's share lands in Transactions.
- [ ] **Step 3: Full pass on the built app** (`pnpm build`, serve the folder, 393 × 852 and
  1280 × 850, light and dark): fresh install shows the seed; every Task 10 check again; Erase;
  backup and restore; an old backup is refused; every page, pane and menu closes one at a time
  with Back; no sideways scroll; only the `webxdc.js` 404 in the console.
- [ ] **Step 4: Snaptic check.** Pack and open it with snaptic's `scripts/open-local-miniapp.sh`.
  Report the bot settings the user must change for the release and do not change them:
  `state_key = "money-tracker-v2"`, `collections = ["accounts", "moves", "groups"]`.
- [ ] **Step 5: Commit** `docs: describe accounts and Daily`
