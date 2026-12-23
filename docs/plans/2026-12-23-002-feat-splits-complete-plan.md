# Splits: Covering Account and Complete Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to
> implement this plan group by group. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a wallet or fund cover a split, show what it will leave there, and turn a settled
split into one spending transaction when it is completed.

**Architecture:** A split gains `account` and `completed`; a move gains `split` and `parts`. The
estimate is worked out on read by a new pure module, `covering.ts`, which also completes a split.
`bookings.ts` books a move with parts as one line per category, so every total follows without
changes of its own. Shared files are finished first, two groups then build the screens in
parallel, and a last group cleans up and writes the docs.

**Tech Stack:** React 19, Vite 8, Tailwind v4, TypeScript, Vitest, Liquid Glass UI via `@/ui`. No
new dependencies.

**Spec:** `docs/brainstorms/accounts-redesign-requirements.md`, sections Splits, Data and "Calls
made while writing". Read it first. This plan is its build step 3, done before Finances because a
share of a split counts in no spending total until then.

## Global Constraints

- Read `AGENTS.md` first. Its style, glass, Back and offline rules bind every task. Its "Splits
  never write moves" rule is replaced in Task 11.
- Never edit `src/components/liquid-glass/` or `src/ui/`; import glass only from `@/ui`.
- Work in minor units: `minor()`, `unitOf()`, `moneyMinor()` from `@/lib/money`.
- The estimate uses **your share**, never what you paid up front. It is never stored, never added
  to a total, and always carries the word "about".
- Settle-up payments never touch an account. Only completing writes a move, and only one.
- The default account is never chosen for a split: the covering account starts at "None".
- A completed split is read-only, cannot be reopened, and can only be deleted. Deleting it keeps
  its transaction.
- No migration: `archived` on a split is dropped, not converted.
- Out of this plan: assets, pawning, the Finances warnings, any Summary redesign.
- Files kebab-case, imports via `@/`, functions ≤100 lines, 100-char lines.
- Before each commit run `pnpm build`; the hook runs `pnpm check` and refuses a stale build. Stage
  by path, with `index.html`, `script.js` and `style.css` when they changed. Never `--no-verify`.
  Run checks with a limit: `timeout 100 pnpm check`.
- **Touch only the files your task lists.** If another file has to change, stop and report it.

## Calls made in this plan

The spec leaves these open. Each is easy to change before building.

1. **Moving a completed split's transaction** offers only accounts in the same currency. Its
   amounts are fixed, so another currency would re-read €75.50 as $75.50.
2. **No exchange rate, and the account is in another currency:** the estimate leaves that split
   out and says so. Complete asks for the amount in the account's currency.
3. **Settled up** means everyone in the split, not only you.
4. **An empty split can be completed.** Your share is zero, so it adds no transaction.
5. **The transaction's id is `split-<split id>`.** Two devices completing the same split offline
   then sync to one transaction, not two.
6. **Complete sits first in the split's ⋯ menu.** When it cannot run yet, it says why, as
   archiving an account does today.
7. **An account covering a split in progress cannot be deleted either,** for the same reason it
   cannot be archived.

## Review Focus

1. **A split in JPY or VND covered by a EUR account, with no rate** (normal in the messenger).
   Expected: no estimate figure and never NaN; Complete stays closed until the amount is typed;
   the parts add up to exactly that amount. Tests in Task 3.
2. **The covering account was archived or removed on another device.** Expected: Complete explains
   instead of writing a move to nowhere; nothing throws. Test in Task 3.
3. **A balance everyone sees as settled but is not,** because an expense names someone missing from
   the split, so `settleUp` suggests nothing. Expected: not settled. Test in Task 2.
4. **An editor still open on a split that has just been completed.** Expected: the write does
   nothing. Test in Task 2.
5. **Editing the name of a completed split's transaction.** Expected: amount, parts and split link
   stay exactly as they were. Test in Task 8.

## Execution Groups

Four subagents in three waves. One subagent takes one group and does its tasks in order. Only
wave 2 runs in parallel, and no file there has two owners.

```
Wave 1   G1 Logic and contract (Tasks 1-4)
Wave 2   G2 Split screens (5-6) | G3 Accounts and transactions (7-8)
         coordinator merges and checks the whole (Task 9)
Wave 3   G4 Cleanup and docs (Tasks 10-11)
```

| Group | Needs | Owns (may change) |
|---|---|---|
| G1 Logic | – | `src/lib/`: `money`, `model`, `fixtures`, `splits`, `accounts`, `covering`, `bookings`, `ledger`, `nav` and their tests; `app.tsx`, `money-fields.tsx`, `account-editor.tsx`, `loan-editor.tsx`, the stub of `complete-split.tsx`; in Task 1 only, `settings-view.tsx` and `group-sheets.tsx` |
| G2 Split screens | G1 | `group-sheets.tsx`, `splits-view.tsx`, `expense-sheet.tsx`, `complete-split.tsx` |
| G3 Accounts and transactions | G1 | `account-view.tsx`, `account-row.tsx`, `move-draft.ts`, `move-sheets.tsx`, `move-row.tsx` and their tests |
| G4 Cleanup | Task 9 | Everything Tasks 10 and 11 list |

**Branches.** `feat/splits-complete` is the integration branch, cut from `main`; its first commit
is this plan. Waves 1 and 3 commit to it. In wave 2 each group has its own worktree, cut from its
tip after wave 1:

```bash
git worktree add .claude/worktrees/g2-splits -b feat/splits-complete-g2 feat/splits-complete
```

```bash
git worktree add .claude/worktrees/g3-accounts -b feat/splits-complete-g3 feat/splits-complete
```

Run `pnpm install --frozen-lockfile` in each. Dev server ports: 5203 for G2, 5204 for G3.

**The built files always conflict.** Never merge `index.html`, `script.js` or `style.css` by hand;
rebuild, as Task 9 says.

**Review gate.** After each group a fresh reviewer checks its diff against its tasks and the spec,
and its fixes land before the group is merged. After Task 11 one last reviewer reads the whole
branch. Nothing is pushed, opened as a PR or merged into `main` without the user's word.

## File Structure

| File | Responsibility |
|---|---|
| `src/lib/splits.ts` | Shares, balances, settle-up; your share by category; which splits are open, and who covers them |
| `src/lib/covering.ts` (new) | A split and its account together: the estimate, what stops Complete, completing |
| `src/lib/bookings.ts` | Books a move with `parts` as one line per category |
| `src/components/complete-split.tsx` (new) | The Complete pane |

---

### Task 1: The new fields, and unknown currencies

**Files:** Modify `src/lib/model.ts`, `money.ts`, `fixtures.ts`, `accounts.ts` (`sideMinor` only),
`src/components/money-fields.tsx`, `account-editor.tsx`, `loan-editor.tsx`, `group-sheets.tsx`,
`settings-view.tsx` (currency options only). Test `model.test.ts`, `money.test.ts`,
`accounts.test.ts`.

**Interfaces produced:**

```ts
// model.ts
export type SharePart = { category: string; amount: number }; // whole units; "" is uncategorised
// Move gains:  split?: string (the split's id);  parts?: SharePart[]
// Group gains: account?: string (an account's id);  completed?: string (ISO date)
// Group.archived stays until Task 10, so the old screens compile.

// money.ts
export const isCode: (c: unknown) => c is Cur;   // three capital letters, known here or not
export const curLabel: (c: Cur) => string;       // "EUR · Euro", or "SEK" when unknown

// money-fields.tsx, replacing the constant `curOptions`
export const curOptions: (value: Cur) => { value: Cur; label: string }[]; // adds an unknown `value`

// fixtures.ts
export const group: (over?: Partial<Group>) => Group;
export const expense: (over: Partial<Expense> & { id: string }) => Expense;
```

`group()` is the builder now in `splits.test.ts` (id "g", "Trip", EUR, You, Ann `a`, Bo `b`).
`expense()` defaults: title = id, amount 1, date "2026-12-01", payer "me", category "", mode
"even", parts `{ me: 1, a: 1 }`, notes "".

- [ ] **Step 1: Write the failing tests**

```ts
// model.test.ts; in the existing "repairs…" test change "ZZZ" to "zz"
it("keeps a currency code it does not know", () => {
  const s = parseState({
    accounts: [{ id: "a", type: "wallet", name: "Kr", currency: "SEK" }],
    moves: [],
    groups: [{ id: "g", currency: "SEK" }],
    settings: { currency: "SEK" },
  });
  expect([s.accounts[0]?.currency, s.groups[0]?.currency, s.settings.currency]).toEqual([
    "SEK", "SEK", "SEK",
  ]);
});
it("keeps a split's account and completion, and a move's split and parts", () => {
  const parts = [{ category: "Fun", amount: 5 }];
  const s = parseState({
    accounts: [],
    moves: [{ id: "m", kind: "spend", amount: 5, split: "g", parts }],
    groups: [{ id: "g", account: "bank", completed: "2026-12-20" }],
  });
  expect(s.moves[0]).toMatchObject({ split: "g", parts });
  expect(s.groups[0]).toMatchObject({ account: "bank", completed: "2026-12-20" });
});
it("drops parts that are not a list", () => {
  const s = parseState({ accounts: [], moves: [{ id: "m", kind: "spend", amount: 5, parts: 3 }] });
  expect(s.moves[0]).not.toHaveProperty("parts");
});

// money.test.ts
it("shows and leaves unconverted a currency it does not know", () => {
  const sek = "SEK" as Cur;
  expect(money(12.5, sek)).toContain("12.50");
  expect(convertMinor({ USD: 2 }, 100, sek, "EUR")).toBeNaN();
  expect([curLabel("EUR"), curLabel(sek)]).toEqual(["EUR · Euro", "SEK"]);
});

// accounts.test.ts
it("counts moves in a currency it does not know", () => {
  const x = state({
    accounts: [account({ id: "kr", currency: "SEK" as Cur })],
    moves: [move({ id: "m", kind: "income", to: "kr", amount: 5 })],
  });
  expect(balanceOf(x, "kr", DAY)).toBe(500);
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib`. Expected: FAIL on the five new tests.
- [ ] **Step 3: Implement.** `parseState` keeps any code that passes `isCode`; anything else still
  becomes the main currency (EUR for the main currency itself). `sideMinor` guards with `isCode`.
  Every currency `<select>` uses `curOptions(value)`, and the amount's own list in `MoneyFields`
  adds `draft.inCur` the same way, so an unknown code is shown instead of the first option.
  The split page's Currency row uses `curLabel`. Move `splits.test.ts` to the shared `group()`.
- [ ] **Step 4: Run** `timeout 100 pnpm check`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(model): add split coverage fields and keep unknown currencies`

---

### Task 2: Your share, and who covers what

**Files:** Modify `src/lib/splits.ts`, `accounts.ts`. Test `splits.test.ts`, `accounts.test.ts`.

**Interfaces produced** (`splits.ts`; it must not import `accounts.ts`, which imports it):

```ts
/** `total` shared out by weight, in minor units; leftovers go to the largest fractions. */
export function allocate(total: number, weights: number[]): number[];
export type MyPart = { category: string; c: number };
/** Your share by category, minor units of the split's currency, largest first, no zeros. */
export function myParts(g: Group): MyPart[];
export const myShare: (g: Group) => number;
/** Every balance is zero; stricter than an empty `settleUp`. */
export const allSettled: (g: Group) => boolean;
export const openSplits: (s: AppState) => Group[];                  // not completed
export const openSplit: (s: AppState, id: string) => Group | undefined;
export const coveredSplits: (s: AppState, accountId: string) => Group[]; // open ones only
export function chooseCover(s: AppState, groupId: string, accountId: string): void; // "" clears
```

- [ ] **Step 1: Write the failing tests**

```ts
const trip = (over: Partial<Group> = {}) =>
  group({
    expenses: [
      expense({ id: "food", payer: "a", amount: 240, category: "Food" }),
      expense({ id: "bus", payer: "a", amount: 160, category: "Transport" }),
    ],
    ...over,
  });
const paid = [{ id: "p", date: "2026-12-02", from: "me", to: "a", amount: 200 }];

it("adds up your share by category, whoever paid", () => {
  expect(myParts(trip())).toEqual([{ category: "Food", c: 12000 }, { category: "Transport", c: 8000 }]);
  expect(myShare(trip())).toBe(20000);
  expect(myParts(group({ expenses: [expense({ id: "x", amount: 9, parts: { a: 1 } })] }))).toEqual([]);
});
it("shares out a total without losing a unit", () => {
  expect(allocate(23001, [12000, 8000])).toEqual([13801, 9200]);
  expect(allocate(611, [333, 667])).toEqual([203, 408]);
  expect(allocate(5, [])).toEqual([]);
});
it("is settled only when every balance is zero", () => {
  expect([allSettled(trip()), allSettled(trip({ payments: paid })), allSettled(group())]).toEqual([
    false, true, true,
  ]);
  const gone = expense({ id: "x", amount: 9, mode: "exact", parts: { gone: 9 } });
  expect(allSettled(group({ expenses: [gone] }))).toBe(false);
});
it("changes nothing in a completed split", () => {
  const s = state({ groups: [trip({ payments: paid, completed: "2026-12-20" })] });
  const before = structuredClone(s);
  recordSettle(s, "g", { from: "me", to: "a", c: 100 });
  removePayment(s, "g", "p");
  removeExpense(s, "g", "food");
  chooseCover(s, "g", "bank");
  expect(s).toEqual(before);
});
it("chooses, changes and clears the covering account", () => {
  const s = state({ groups: [trip()] });
  chooseCover(s, "g", "bank");
  expect(coveredSplits(s, "bank").map((g) => g.id)).toEqual(["g"]);
  chooseCover(s, "g", "");
  expect(s.groups[0]).not.toHaveProperty("account");
});

// accounts.test.ts
it("keeps an account that covers a split in progress", () => {
  const x = state({ accounts: [account({ id: "a" })], groups: [group({ account: "a" })] });
  const why = "It covers the split “Trip”. Choose another account there first.";
  expect([archiveProblem(x, "a"), deleteProblem(x, "a")]).toEqual([why, why]);
  x.groups.push(group({ id: "h", name: "Flat", account: "a" }));
  expect(archiveProblem(x, "a")).toBe(
    "It covers 2 splits in progress. Choose another account there first.",
  );
  for (const g of x.groups) g.completed = "2026-12-20";
  expect([archiveProblem(x, "a"), deleteProblem(x, "a")]).toEqual(["", ""]);
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib/splits.test.ts src/lib/accounts.test.ts`.
  Expected: FAIL.
- [ ] **Step 3: Implement.** `shareCents` uses `allocate`; its tests do not change. Every write
  function finds its split with `openSplit`, except `removeGroup`. The balance reason comes before
  the covering one in `archiveProblem`, and the transactions reason before it in `deleteProblem`.
  `groupMeta` ends with "completed {date}" in place of "archived {date}".
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(splits): work out your share and the covering account`

---

### Task 3: Estimate, Complete, and what it books

**Files:** Create `src/lib/covering.ts`, `covering.test.ts`. Modify `bookings.ts`, `ledger.ts` and
their tests.

**Interfaces:**
- Consumes: Tasks 1 and 2; `crossAmount` from `money-draft.ts`; `niceRate`, `readCalc`.
- Produces:

```ts
/** `after` in the account's minor units, null when no share could be converted. */
export type Estimate = { after: number | null; missing: number };
/** null when no split in progress takes a share from the account. `balance` in minor units. */
export function splitEstimate(
  s: AppState, a: Account, balance: number, rates: Rates | null,
): Estimate | null;
/** The wallet or fund that covers a split, if it is here. */
export function coverOf(s: AppState, g: Group): Account | undefined;
/** "" or why the split cannot be completed yet. */
export function completeProblem(s: AppState, g: Group): string;

/** `amount` is typed text, used only when the account's currency differs from the split's. */
export type CompleteDraft = { date: string; amount: string };
export function newCompleteDraft(s: AppState, g: Group, rates: Rates | null): CompleteDraft;
export function completeDraftProblem(s: AppState, g: Group, d: CompleteDraft): string;
/** Marks the split completed on `d.date` and adds its one transaction, if you had a share. */
export function completeSplit(s: AppState, groupId: string, d: CompleteDraft): void;
```

- [ ] **Step 1: Write the failing tests** (`trip` and `paid` as in Task 2; `s()` holds bank EUR,
  usd USD, dong VND, and `trip({ account: "bank", payments: paid })`)

```ts
const at = (cur: Cur, account: string) => {
  const x = s();
  Object.assign(x.groups[0]!, { currency: cur, account });
  return x;
};
const done = { date: "2026-12-20", amount: "" };

describe("splitEstimate", () => {
  const est = (x: AppState, id: string, rates: Rates | null) =>
    splitEstimate(x, accountById(x, id)!, 50000, rates);
  it("takes your share, not what you paid", () => {
    expect(est(s(), "bank", null)).toEqual({ after: 30000, missing: 0 });
  });
  it("is nothing without a share to take", () => {
    const x = s();
    x.groups[0]!.completed = "2026-12-20";
    expect([est(s(), "usd", null), est(x, "bank", null)]).toEqual([null, null]);
  });
  it("leaves out a split with no rate, and says so", () => {
    expect(est(at("JPY", "bank"), "bank", null)).toEqual({ after: null, missing: 1 });
    expect(est(at("USD", "bank"), "bank", { USD: 2 })).toEqual({ after: 40000, missing: 0 });
  });
});

describe("completeProblem", () => {
  it("needs everyone settled and an account in use", () => {
    const x = s();
    const g = x.groups[0]!;
    expect(completeProblem(x, g)).toBe("");
    expect(completeProblem(x, { ...g, payments: [] })).toBe("Settle everyone up first.");
    const none = "Choose the account that covers it first.";
    expect(completeProblem(x, { ...g, account: undefined })).toBe(none);
    expect(completeProblem(x, { ...g, account: "gone" })).toBe(none);
    accountById(x, "bank")!.archived = "2026-12-01";
    expect(completeProblem(x, g)).toBe("“bank” is archived. Choose another account.");
  });
  it("needs no account when your share is zero", () => {
    expect(completeProblem(s(), group())).toBe("");
  });
});

describe("completeSplit", () => {
  it("adds one spending transaction with its parts", () => {
    const x = s();
    completeSplit(x, "g", done);
    expect(x.moves).toEqual([
      expect.objectContaining({
        id: "split-g", kind: "spend", date: "2026-12-20", from: "bank", amount: 200,
        name: "Trip", split: "g",
        parts: [{ category: "Food", amount: 120 }, { category: "Transport", amount: 80 }],
      }),
    ]);
    expect(x.moves[0]).not.toHaveProperty("orig");
    expect(x.groups[0]?.completed).toBe("2026-12-20");
    completeSplit(x, "g", done);
    expect(x.moves).toHaveLength(1);
  });
  it("adds none when your share is zero", () => {
    const x = state({ groups: [group()] });
    completeSplit(x, "g", done);
    expect([x.moves, x.groups[0]?.completed]).toEqual([[], "2026-12-20"]);
  });
  it("needs the amount typed when there is no rate", () => {
    const x = at("JPY", "bank");
    const d = newCompleteDraft(x, x.groups[0]!, null);
    expect(d.amount).toBe("");
    expect(completeDraftProblem(x, x.groups[0]!, d)).toBe("Type the amount in EUR.");
    expect(completeDraftProblem(x, x.groups[0]!, { ...d, amount: "0" })).toBe("Type the amount in EUR.");
    completeSplit(x, "g", { ...d, amount: "1.23" });
    expect(x.moves[0]).toMatchObject({
      amount: 1.23, orig: { cur: "JPY", amount: 200, rate: 0.00615 },
      parts: [{ category: "Food", amount: 0.74 }, { category: "Transport", amount: 0.49 }],
    });
  });
  it("starts from the rate when there is one, in whole dong", () => {
    const x = at("EUR", "dong");
    expect(newCompleteDraft(x, x.groups[0]!, { VND: 30000 }).amount).toBe("6000000");
  });
  it("needs a date", () => {
    const x = s();
    expect(completeDraftProblem(x, x.groups[0]!, { ...done, date: "" })).toBe("Pick a date.");
  });
  it("keeps the transaction when the split is deleted", () => {
    const x = s();
    completeSplit(x, "g", done);
    removeGroup(x, "g");
    expect(x.moves).toHaveLength(1);
  });
});

// bookings.test.ts
it("books a completed split by its parts", () => {
  const parts = [{ category: "Food", amount: 120 }, { category: "", amount: 80 }];
  const s = state({
    accounts: [account({ id: "bank" })],
    moves: [move({ id: "m", from: "bank", amount: 200, split: "g", parts })],
  });
  expect(lines(s)).toEqual([
    ["expense", "Food", "bank", 12000, "EUR"],
    ["expense", "", "bank", 8000, "EUR"],
  ]);
});

// ledger.test.ts, with the move above in `s`
it("finds uncategorised spending by its label, and counts only the part filtered", () => {
  expect(ids(dailyMoves(s, { ...NO_FILTER, q: "uncategorised" }))).toEqual(["m"]);
  const food = dailyBookings(s, { ...NO_FILTER, cat: "Food" });
  expect(bookingTotals(food, "EUR", null).expense).toBe(12000);
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib`. Expected: FAIL.
- [ ] **Step 3: Implement.** Parts are `allocate(minor(amount), myParts)` in the account's
  currency, leaving out any that come to zero. `orig` is set only when the currencies differ, with
  `niceRate(amount / share)`. `completeSplit` does nothing when `completeProblem` or
  `completeDraftProblem` finds something, and never replaces an existing `split-<id>` move.
  In `ledger.ts`, `matchesText` uses `b.category || UNCATEGORISED`, and `splitsOwing` reads
  `openSplits`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(splits): estimate and complete a split into one transaction`

---

### Task 4: The shell for the Complete pane

**Files:** Modify `src/lib/nav.ts`, `src/app.tsx`. Create `src/components/complete-split.tsx`.

**Interfaces produced:** `Nav` gains `{ kind: "group-complete"; id: string }`.
`export function CompletePane({ ctx, nav }: { ctx: Ctx; nav: Nav })`, a stub that returns `null`,
mounted in `app.tsx` after `ExpenseEditor`.

- [ ] **Step 1: Implement**, then run `timeout 100 pnpm check`. Expected: PASS.
- [ ] **Step 2: Commit** `feat(shell): mount the Complete pane`

---

### Task 5: The split's page

**Files:** Modify `src/components/group-sheets.tsx`, `expense-sheet.tsx`. Create
`src/components/group-sheets.test.ts`.

**Interfaces:** Consumes Tasks 1 to 4. Produces
`groupActions(g: Group, act: { complete(): void; remove(): void }): MoreAction[]`, exported for its
test, and `runDeleteGroup`, unchanged.

- [ ] **Step 1: Write the failing test:** `groupActions` gives `["Complete", "Delete"]` for a split
  in progress and `["Delete"]` for a completed one.
- [ ] **Step 2: Covering account.** Under You, a row "Covered by" with a `Select` of
  `accountOptions(s, g.account ?? "", "None")`; a change calls `chooseCover` at once. Hint under
  the rows: "Your share is spent from this account when you complete the split. Until then the
  account shows an estimate." When the currencies differ no other field appears here.
- [ ] **Step 3: Complete replaces Archive.** Choosing it with a `completeProblem` shows
  `tell("“Trip” can’t be completed yet", problem)`; otherwise it goes to `group-complete`. The page
  stays open under that pane (`groupPageId`). Restore and `confirmArchive` go. The settled hint
  reads "Everyone is settled up. When nothing more is coming, choose Complete from the ⋯ menu."
- [ ] **Step 4: Completed split.** No main button. Banner: pill "Completed {date}" and "It can’t be
  changed or reopened." "Covered by" is plain text, left out when there is none. No Add Expense,
  Record or remove buttons; expense rows are disabled, as for archived ones today.
- [ ] **Step 5: Deleting.** For a completed split whose `split-<id>` move exists, the alert adds
  "Its transaction stays in Daily."
- [ ] **Step 6: Expense editor.** Its save finds the split with `openSplit`. The hint becomes "Your
  share counts as spending once the split is completed."
- [ ] **Step 7: Run** `timeout 100 pnpm check`, then **commit**
  `feat(splits): choose the covering account on a split's page`

---

### Task 6: The Complete pane and the Completed list

**Files:** Modify `src/components/complete-split.tsx`, `splits-view.tsx`.

**Interfaces:** Consumes Task 3's draft functions. Produces `CompletePane`, unchanged.

- [ ] **Step 1: The pane** is a `Sheet` titled "Complete Split", its draft restarted on each opening
  as in `GroupEditor`. Rows: "Your share" ("€200.00"), "Paid from" (the account's name), "Date", and
  a `CrossField` "In {account}" when the currencies differ. Below, one row per category of `myParts`
  with a `Pill`, "Uncategorised" for none. With a zero share only Date shows, with the hint "Your
  share is zero, so no transaction is added."
- [ ] **Step 2: Completing.** The footer is Cancel and Complete. The Close part's async `action`
  throws on a problem, which shows in the pane; then asks
  `ask("Complete “Trip”?", "It will be archived and can’t be reopened. €200.00 is spent from Bank.",
  "Complete")`, without the last sentence for a zero share; throws when declined, so the pane stays
  open; then calls `completeSplit`. A declined alert shows no error. Every way out returns to the
  split's page. Toast: "Split completed".
- [ ] **Step 3: The list.** The filter offers "In progress (n)" and "Completed (n)"; the summary
  reads "2 splits · 1 completed"; the shelf's kicker and figure say Completed. A completed row has
  the pill "completed" instead of its balance pill. Empty shelf: "Nothing completed yet."
- [ ] **Step 4: Verify in the browser** (port 5203, 393 × 852, light and dark), with a wallet Bank at
  €500 put into `localStorage`: Complete says why it is closed, first unsettled, then with no
  account; settle, choose Bank, complete, decline once, then accept; `moves` holds one record; the
  split is read-only and under Completed; Back and Escape close the alert, pane and page one at a
  time. Again with a JPY split and rates cleared.
- [ ] **Step 5: Run** `timeout 100 pnpm check`, then **commit** `feat(splits): complete a split`

---

### Task 7: The estimate on an account

**Files:** Modify `src/components/account-view.tsx`, `account-row.tsx`. Test `account-view.test.ts`.

**Interfaces:** Consumes `splitEstimate`. Produces, exported for its test,
`estimateLines(e: Estimate | null, balance: number, cur: Cur): { value: string; note: string; low: boolean }`.

- [ ] **Step 1: Write the failing test**

```ts
it("words the estimate, and warns only when splits take it below zero", () => {
  expect(estimateLines(null, 100, "EUR")).toEqual({ value: "", note: "", low: false });
  expect(estimateLines({ after: 30000, missing: 0 }, 50000, "EUR")).toEqual({
    value: "about €300.00", note: "", low: false,
  });
  expect(estimateLines({ after: -5000, missing: 0 }, 15000, "EUR").low).toBe(true);
  expect(estimateLines({ after: -5000, missing: 0 }, -1000, "EUR").low).toBe(false);
  expect(estimateLines({ after: null, missing: 1 }, 100, "EUR")).toEqual({
    value: "", note: "The estimate leaves out 1 split (no exchange rate yet).", low: false,
  });
});
```

- [ ] **Step 2: Account page.** A row "After splits" under Balance, in muted text with no bold, when
  there is a value; the note as a `Hint`. When `low`, a `Hint warn`: "Your share of splits would
  take this account below zero." The overspent alert still follows the real balance only.
- [ ] **Step 3: Account card.** A small muted line "about €300.00 after splits", only when nothing
  is missing, as the card has no room to say what was left out. No estimate on archived accounts.
- [ ] **Step 4: Run** `timeout 100 pnpm check`, then **commit**
  `feat(accounts): show what splits will leave`

---

### Task 8: A completed split's transaction

**Files:** Modify `src/lib/move-draft.ts`, `src/components/move-sheets.tsx`, `move-row.tsx`. Test
`move-draft.test.ts`.

**Interfaces:** Consumes Task 1's `split` and `parts`. `Saved` gains `fixed?: true`, set by
`moveDraftOf` when the move has a `split`. `MoveDraft` gains
`left?: Pick<MoveDraft, "from" | "money" | "arrives" | "arrivesSet">`.

- [ ] **Step 1: Write the failing tests** (`s` as in that file: bank and cash EUR, usd USD)

```ts
const shared = move({
  id: "split-g", from: "bank", amount: 1.23, name: "Trip", split: "g",
  orig: { cur: "JPY", amount: 200, rate: 0.00615 },
  parts: [{ category: "Food", amount: 0.74 }, { category: "", amount: 0.49 }],
});
it("changes only the name, date, account and notes of a completed split's transaction", () => {
  const x = { ...s, moves: [shared] };
  const d = patchDraft(x, moveDraftOf(x, shared, null), { name: "Weekend", from: "cash" }, null);
  expect(moveDraftProblem(x, d)).toBe("");
  expect(draftMove(x, d, "split-g")).toEqual({
    ...shared, name: "Weekend", from: "cash", updated: today(),
  });
  expect(moveDraftProblem(x, { ...d, from: "usd" })).toBe("Choose an account in EUR.");
});
it("brings a move's amount back after a look at Income", () => {
  const start = patchDraft(s, newMoveDraft(s, { kind: "move", to: "usd" }, null), {
    money: { text: "80", inCur: "EUR", rate: "", rateSet: false },
  }, null);
  const d = patchDraft(s, start, { arrives: "100", arrivesSet: true }, null);
  const income = patchDraft(s, d, { kind: "income" }, null);
  expect(income.money).toMatchObject({ text: "100", inCur: "USD" });
  expect(patchDraft(s, income, { kind: "move" }, null)).toEqual(d);
  const typed = patchDraft(s, income, { money: { ...income.money, text: "120" } }, null);
  expect(patchDraft(s, typed, { kind: "move" }, null).money.text).toBe("120");
});
```

- [ ] **Step 2: Run** `pnpm vitest run src/lib/move-draft.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** For a fixed draft `draftMove` spreads the old record and sets only
  those fields, and the amount check is skipped. `left` is kept when a move becomes income, put
  back when it becomes a move again, and dropped on any edit of the amount or account in between.
- [ ] **Step 4: Editor.** For a fixed draft: no type switch, amount or category; an "Amount" row as
  text; accounts limited to its currency; hint "This came from a split, so its amounts are fixed."
- [ ] **Step 5: Page and row.** The page's banner reads "From the split “Trip”. Its amounts are
  fixed.", or "From a split that is not on this device. Its amounts are fixed." Category becomes one row per
  part with its `Pill` and amount. The list row shows one pill per part. Edit and Delete stay.
- [ ] **Step 6: Verify in the browser** (port 5204), with a split and its transaction put into
  `localStorage`: rename it, move it to Cash, filter Daily by Food and see only that part in the
  totals line; check the estimate in Task 7 at 393 × 852, light and dark.
- [ ] **Step 7: Run** `timeout 100 pnpm check`, then **commit**
  `feat(daily): show a completed split's transaction by category`

---

### Task 9: Merge wave 2 and check it as one app

Done by the coordinator on `feat/splits-complete`, once both groups passed review.

- [ ] **Step 1: Confirm ownership.** `git diff --name-only feat/splits-complete...<branch>` lists
  only that group's files and the three built files.
- [ ] **Step 2: Merge** G2, then G3. For each: `git merge --no-ff --no-commit <branch>`; for a
  conflict in the built files `git checkout --ours -- index.html script.js style.css`; then
  `pnpm build`, stage the three, commit. A conflict anywhere else means a shared file: stop.
- [ ] **Step 3: Run** `timeout 100 pnpm check`. Expected: PASS.
- [ ] **Step 4: Check across the groups in the browser** (393 × 852, light and dark):
  1. Bank €500 covers a trip where Ann paid €400 for both: Bank reads €500.00 and "about €300.00".
     Daily's total stays €500.00.
  2. Change the cover to a fund, then None: the estimate moves, then goes.
  3. Bank at €0 covering a split is refused by Archive, naming the split.
  4. Settle and complete: Bank €300.00, no estimate, €200.00 spent this month, Food €120 and
     Transport €80 in Daily's filter, on Bank's page and in Summary.
  5. Delete the split: the transaction stays, with the "deleted" banner. Delete it too: €500.00.
  6. A JPY split covered by a VND wallet with no rate, and one with rates.
- [ ] **Step 5: Fix** what this finds, one commit per fault; then `git worktree remove` both
  worktrees and delete their branches.

---

### Task 10: Clean up, Summary, Settings and the sample

**Files:** Modify `src/lib/model.ts`, `src/components/summary-view.tsx`, `settings-view.tsx`,
`data/seed.js`, `src/lib/seed.test.ts`.

- [ ] **Step 1: Remove `Group.archived`** from the type; Summary's open splits read `openSplits`.
  `rg -n "archived" src/lib/splits.ts src/components/splits-view.tsx src/components/group-sheets.tsx`
  prints nothing.
- [ ] **Step 2: Summary.** Under the 12-month chart, when other months of the span leave something
  out: `Hint warn` "{n} transactions in the other months left out: no exchange rate to EUR yet."
  The currency list also offers the one in use when it is unknown. Nothing else changes.
- [ ] **Step 3: Settings.** `usedBy` counts a move once when its category or any of its parts match.
- [ ] **Step 4: Sample.** Add one split in progress, "Weekend trip" with Robin, in EUR, two expenses
  with categories, covered by `sample-main`; update the shape comment (`account?`, `completed?`,
  `split?`, `parts?`, no `archived?` on groups). Seed test: every split's `account` is an account.
- [ ] **Step 5: Run** `timeout 100 pnpm check`, then **commit**
  `refactor(splits)!: drop the archive for completed splits`

---

### Task 11: Docs and acceptance

**Files:** Modify `AGENTS.md`, `README.md`, `src/components/info-sheets.tsx`.

- [ ] **Step 1: `AGENTS.md`.** Take "covering a split" out of the not-built list; add `covering.ts`
  and `complete-split.tsx` to Layout. Replace "Splits never write moves" with these, each with the
  failure it prevents: only completing writes a move, and settle-ups never do; its id is
  `split-<id>`; its amounts and parts are fixed; an estimate is never stored or totalled; a split
  syncs as one record, so two devices editing it offline keep one edit; an unknown currency code is
  kept as it is.
- [ ] **Step 2: `README.md`, Help and About.** Describe covering and completing; update the data
  shape; take splits out of the archive wording. Extend the 3.0.0 entry, as it is not released.
- [ ] **Step 3: Full pass on the built app** (393 × 852 and 1280 × 850, light and dark): fresh
  install shows the sample; every Task 9 check again; backup and restore keep a completed split;
  only the `webxdc.js` 404 in the console.
- [ ] **Step 4: Snaptic check.** Copy the bot config to the scratchpad, set the new `state_key` and
  `collections` in the copy, and run snaptic's `scripts/open-local-miniapp.sh` with
  `SNAPTIC_BOT_CONFIG` pointing at it. Never edit the real config. Complete a split there.
- [ ] **Step 5: Commit** `docs: describe covering and completing a split`

## Left out, for the user

- Archived accounts that cancel out show "€0.00 in archived accounts" (`daily-view.tsx`).
- A deal's colour shows only in its editor (Finances screens; fits the Finances plan).

Folded in: searching "uncategorised" (Task 3), Move to Income and back (Task 8), Summary's missing
rates (Task 10), unknown currency codes (Task 1).
