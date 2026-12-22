# Finances Tab (Loans and Investments) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`)
> syntax for tracking.

**Goal:** Add a Finances tab where people record money lent, borrowed or invested outside banks,
with interest and schedules worked out by the app, and move Settings from the dock to the title
bar.

**Architecture:** A new `loans` collection in the existing state (`money-tracker-v1`), added by a
`_loanV` migration. All interest maths lives in a pure engine (`src/lib/loans.ts`) that derives
balances, schedules and payment splits from a loan's terms and entries; nothing derived is
stored. A sync module writes the loan's money movements into Transactions the way `splits.ts`
does, through a linked-transaction helper shared with splits. The UI follows the Splits tab's
pattern: a view with a band, a record page, and an editor pane.

**Tech Stack:** React 19, Vite 8, Tailwind v4, TypeScript, Vitest, Liquid Glass UI via `@/ui`.

**Spec:** `docs/brainstorms/finances-tab-requirements.md` (approved 2026-12-21). Read it first;
this plan argues from it.

## Global Constraints

- Read `AGENTS.md` before any task. Its invariants bind every task; the ones most at risk here:
  never edit `src/components/liquid-glass/` or `src/ui/`; import glass only from `@/ui`; every
  view stays mounted; every page, pane, alert and menu registers with `useBackScreen`; panes
  take `PANE_GLASS`; a record page's buttons are tinted.
- `STORAGE_KEY` stays `money-tracker-v1`. The model change is one migration flag, `_loanV: 1`.
- All amounts are worked out in minor units (`minor()`, `unitOf()` from `@/lib/money`).
- Interest by days: `base × rate × days / 365`, leap years included, and only for payback
  `due` and `whenever`. Periodic amounts are `rate ÷ periods per year`.
- Payment order: due interest (oldest first), then charges, then base. Overpaying is refused.
- Periods count from the loan's `start`; a day 29–31 falls on the month's last day in shorter
  months, always anchored to `start` (31 Jan → 28 Feb → 31 Mar), never chained.
- Equal payments: style `flat` (default) or `declining`; off-schedule money counts as paid ahead.
- New categories added once by the migration if missing: `Interest` (green), `Fees` (orange).
- Loan transactions carry `loan: { loan, entry, part }` and are written only by their loan.
- The dock has four icons: Transactions, Splits, Finances, Summary. Settings opens from a gear in
  the title bar, as `../wise-cart/src/app.tsx` does it.
- Files kebab-case, imports via `@/`, functions ≤100 lines, 100-char lines. `pnpm check` passes
  before every commit (the pre-commit hook runs it, plus the build-freshness check: run
  `pnpm build` before committing any `src/` change).
- The repo has uncommitted work on `script.js`, `style.css`, `src/components/ui.tsx` from before
  this plan. Ask the user what to do with it before Task 1; never commit it unasked.

## Review Focus

1. **A back-dated or edited entry.** Entries are stored in any order and edited later. Expected:
   the engine sorts by date (ties: lend before repay before charge, then id) and recomputes every
   split after it. Test in Task 2.
2. **Deleting a lend, or editing it down, below what was already repaid.** Expected: refused
   with the amount that would be overpaid, never a negative balance. Test in Task 2
   (`historyProblem`).
3. **A loan whose account keeps another currency, offline with no rate.** Expected: its
   transactions stay in the loan's currency, as splits do. Test in Task 4.
4. **A monthly loan started on the 31st.** Expected: due 28 Feb (29 in a leap year), 31 Mar,
   30 Apr. Test in Task 3.
5. **Nonsense terms:** rate 0 or blank with earn `rate`, term 0, due date before start, a fixed
   total below the amount lent. Expected: Save stays open and says why. Test in Task 2
   (`termsProblem`).

---

### Task 1: Data model and migration

**Files:**
- Modify: `src/lib/model.ts`
- Test: `src/lib/model.test.ts`

**Interfaces:**
- Produces (in `@/lib/model`):

```ts
export type LoanKind = "lent" | "borrowed" | "invested";
export type Period = "month" | "quarter" | "half" | "year";
export type Earn = "none" | "rate" | "fixed" | "total";
export type Payback = "period" | "equal" | "due" | "whenever";
export type Terms = {
  earn: Earn; payback: Payback;
  rate?: number;        // % per year, e.g. 12
  fixed?: number;       // whole units per period (earn "fixed")
  total?: number;       // whole units to be paid back in all (earn "total")
  period?: Period;      // payback "period" | "equal", and earn "fixed"
  term?: number;        // number of periods, payback "equal"
  style?: "flat" | "declining"; // payback "equal"; absent means "flat"
  due?: string;         // YYYY-MM-DD, payback "due"
  compound?: Period;    // earn "rate" with payback "due" | "whenever" only
};
export type LoanEntryKind = "lend" | "repay" | "charge";
export type LoanEntry = {
  id: string; date: string; kind: LoanEntryKind; amount: number; notes: string;
  spread?: boolean;     // lend on an "equal" loan: spread over the remaining payments
  orig?: Orig; expr?: Expr;
};
export type Loan = {
  id: string; kind: LoanKind; person: string; name?: string; currency: Cur; account: string;
  start: string; notes: string; updated: string; archived?: string;
  terms: Terms; entries: LoanEntry[];
};
export type LoanRef = { loan: string; entry: string; part: "base" | "interest" | "fees" };
// Txn gains:   loan?: LoanRef
// AppState gains: loans: Loan[]; _loanV?: number
export const PERIODS: { value: Period; label: string; perYear: number }[]; // 12, 4, 2, 1
```

- [ ] **Step 1: Write the failing tests** in `model.test.ts`, `describe("loans migration")`:
  - `upgrade({ transactions: [] })` → `loans` is `[]`, `_loanV` is `1`, categories include
    `{ name: "Interest", color: "green" }` and `{ name: "Fees", color: "orange" }`.
  - Data with `_loanV: 1` and categories `[]` keeps categories `[]` (no re-add).
  - Data at `_settingsV: 1, _curV: 1` with a category named `Interest` already: it is not
    added twice.
  - A loan from a backup missing `entries` and `terms` normalizes to `entries: []`,
    `terms: { earn: "none", payback: "whenever" }`, and an invalid `currency` to the main one.
  - `loadState` → `saveState` → `loadState` round-trips a loan unchanged.
- [ ] **Step 2: Run** `pnpm vitest run src/lib/model.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** `migrateLoans(s: Loose): Loose` (guarded by `_loanV`, chained last in
  `upgrade`), the types above, and the loan branch of `normalize` (keep `_loanV` on the output as
  `_settingsV` is kept). Update the model's header comment with the new collection.
- [ ] **Step 4: Run** `pnpm vitest run src/lib/model.test.ts`. Expected: PASS, the old tests
  too.
- [ ] **Step 5: Commit** `feat(model): add loans collection and _loanV migration`.

### Task 2: Engine — accrual, compounding, payment splits, validation

**Files:**
- Create: `src/lib/loans.ts`
- Test: `src/lib/loans.test.ts`

**Interfaces:**
- Consumes: Task 1 types.
- Produces:

```ts
export type Split = { interest: number; fees: number; base: number }; // minor units
export type Instalment = { date: string; interest: number; base: number; paid: number };
export type LoanState = {
  lent: number;          // all lend entries
  base: number;          // base owed now
  interest: number;      // interest owed now (due-and-unpaid; for due/whenever: accrued to asOf)
  fees: number;          // charges unpaid
  paidBase: number; paidInterest: number; paidFees: number;
  schedule: Instalment[];        // "period" and "equal" only, up to the last one due
  next: Instalment | null;       // first instalment not fully paid, dated after asOf
  overdue: number;               // unpaid amount of instalments dated on or before asOf
  overdueCount: number;
  paidOff: boolean;              // base + interest + fees === 0 and lent > 0
  splits: Record<string, Split>; // repay entry id → how it was split
};
export function loanState(loan: Loan, asOf: string): LoanState;
export function owedNow(st: LoanState): number;   // base + interest + fees
export function maxPayment(loan: Loan, date: string, exceptEntry?: string): number;
export function termsProblem(loan: Pick<Loan, "kind" | "start" | "terms">, firstLend: number): string;
export function historyProblem(loan: Loan): string; // "" or why a repay would overpay
export function addPeriods(start: string, period: Period, k: number): string;
export const yearInterest: (base: number, ratePct: number, days: number) => number;
```

`loans.ts` keeps payback `period`/`equal` schedules out of this task: `loanState` handles
earn `none | rate | total` with payback `due | whenever` here; Task 3 adds the rest behind the
same signature.

- [ ] **Step 1: Write the failing tests** (VND has unit 1, so minor = đồng):
  - `example 1`: lent 20,000,000 on 2026-01-01, rate 12, whenever; repay 5,000,000 on
    2026-07-01. `splits[repay] = { interest: 1_190_137, fees: 0, base: 3_809_863 }`;
    at 2026-12-31 `base 16_190_137`, `interest 974_070`.
  - `example 2`: lent 20,000,000 on 2026-01-01, rate 10, whenever, compound `year`, no
    repayments. At 2027-01-01 `base 22_000_000`, `interest 0`; at 2028-01-01 `base 24_200_000`.
  - `example 4`: lent 20,000,000, earn total 22,000,000, payback whenever: at start
    `interest 2_000_000`, `owedNow 22_000_000`. Lend more 5,000,000 later: total unchanged,
    `owedNow 27_000_000` (lend more never changes a fixed amount).
  - `due date`: lent 10,000,000 on 2026-01-01, rate 10, due 2026-07-01. On 2026-04-01
    `overdueCount 0`; on 2026-07-02 `overdue` = base + 181 days' interest, `overdueCount 1`.
  - `charge order`: interest 100, charge 50, base 1000 owed; a repay of 120 splits
    `{ interest: 100, fees: 20, base: 0 }`.
  - `lend more accrues from its own date`: 10M at 12% from 2026-01-01, lend 10M on 2026-07-02;
    at 2026-12-31 interest = `yearInterest(10M,12,364) + yearInterest(10M,12,182)`.
  - `paid off`: repaying exactly `owedNow` gives `paidOff true` and all three owed parts 0.
  - `maxPayment` equals `owedNow` at that date; `historyProblem` names the overpay when a lend
    is deleted under a later repay (Review Focus 2).
  - `entry order`: the same entries given in reverse order produce the same state
    (Review Focus 1).
  - `termsProblem` returns a message for: earn rate with rate ≤ 0 or blank; payback due without
    `due` or with `due` before `start`; earn total below the first lend; compound with payback
    `period` or `equal`; earn fixed with payback other than `period`; earn total with payback
    `period`. Returns `""` for each valid combination in the spec's "allowed combinations"
    (Review Focus 5).
  - `addPeriods("2026-01-31","month",1)` → `"2026-02-28"`, `k=2` → `"2026-03-31"`,
    `("2028-01-31","month",1)` → `"2028-02-29"` (Review Focus 4).
  - borrowed and invested give the same numbers as lent (the sign is the UI's).
- [ ] **Step 2: Run** `pnpm vitest run src/lib/loans.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** the signatures above. Approach: sort entries (date, then
  lend < repay < charge, then id); walk them with a running `{ base, accrued, fees }`. Between
  events accrue `yearInterest(base, rate, days)` (round half up, once per stretch). Events are
  entries, and for `compound` the anniversaries `addPeriods(start, compound, k)`, where unpaid
  `accrued` joins `base`. A repay allocates to `accrued`, then `fees`, then `base`, recording
  its `Split`. `total`: on the first lend, `accrued += total*unit − firstLend` once. Stop at
  `asOf`, accruing the last stretch.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(loans): interest engine for due-date and open-ended deals`.

### Task 3: Engine — periodic and equal-payment schedules

**Files:**
- Modify: `src/lib/loans.ts`
- Test: `src/lib/loans.test.ts`

**Interfaces:**
- Consumes/produces: the Task 2 signatures, unchanged; `schedule`, `next`, `overdue*` now filled
  for payback `period` and `equal`.

- [ ] **Step 1: Write the failing tests:**
  - `example 3`: 20,000,000 at 12, payback period month, from 2026-01-01. Instalments dated
    2026-02-01, 2026-03-01 … each `interest 200_000, base 0`, February too (not by days).
    At 2026-03-15 with nothing repaid: `overdueCount 2`, `overdue 400_000`, `next.date
    2026-04-01`.
  - `period, lend more mid-period`: 10M from 2026-01-01 monthly at 12; lend 10M on
    2026-01-16. The 2026-02-01 instalment is `100_000 + 100_000 × 16/31` rounded
    (prorated within the period); 2026-03-01 is `200_000`.
  - `fixed per period`: invested 50M, earn fixed 1,000,000, period month: every instalment
    `interest 1_000_000`; lend more leaves it at 1,000,000.
  - `equal flat`: 20M at 12, 12 months: instalments `1_866_667` (`200_000` interest +
    `1_666_667` base), last one absorbs rounding so the 12 add to `22_400_000`.
  - `equal declining`: same deal, style declining: payment `1_776_976`; first instalment
    interest `200_000`; the 12 add to `21_323_709` ± rounding absorbed by the last; base parts
    add to exactly 20,000,000.
  - `equal with earn total`: 20M, total 22.8M, 12 months: each instalment `1_900_000`.
  - `paid ahead`: on `equal flat`, a repay of 3,733,334 on 2026-02-01 pays instalments 1 and 2;
    at 2026-03-02 `overdueCount 0`, `next.date 2026-04-01`.
  - `short payment`: a repay of 1,000,000 on 2026-02-01 leaves 866,667 of instalment 1
    overdue on 2026-02-02.
  - `lend more without spread`: on `equal flat`, lend 6M on 2026-04-15: the last instalment's
    base grows by 6,000,000. With `spread: true`: the 6M (plus flat interest on it per period)
    is divided over the instalments dated after 2026-04-15.
  - `month-end`: a monthly deal from 2026-01-31 has instalments 2026-02-28, 2026-03-31.
- [ ] **Step 2: Run** the tests. Expected: new ones FAIL.
- [ ] **Step 3: Implement.** Build the schedule first from terms and lend entries alone
  (instalment k dated `addPeriods(start, period, k)`):
  - `period` + `rate`: interest of instalment k = Σ over the base's sub-stretches in that
    period of `base × rate/100/perYear × daysInStretch / daysInPeriod`; base 0, except the
    whole base on the last instalment when a `term` is given.
  - `period` + `fixed`: interest = `fixed × unit` each.
  - `equal` + `flat`: interest = `B × rate/100/perYear` (or `(total−B)/term` for earn total),
    base = `B/term`; last instalment takes the rounding.
  - `equal` + `declining`: `r = rate/100/perYear`, payment `P = round(B·r / (1 − (1+r)^−term))`;
    interest_k = `round(remaining × r)`, base_k = `P − interest_k`; last clears `remaining`.
  - Spread lend entries rebuild the instalments after their date over the remaining count, as
    a fresh flat or declining schedule on the remaining base.

  Then pay instalments in date order from repay entries (each instalment's interest, then
  charges due, then its base; extra money continues into later instalments = paid ahead),
  recording each repay's `Split`.
- [ ] **Step 4: Run** `pnpm vitest run src/lib/loans.test.ts`. Expected: PASS, Task 2 tests too.
- [ ] **Step 5: Commit** `feat(loans): periodic and equal-payment schedules`.

### Task 4: Writing a loan's transactions

**Files:**
- Create: `src/lib/linked.ts` (moved out of `splits.ts`)
- Create: `src/lib/loan-txns.ts`
- Modify: `src/lib/splits.ts`
- Test: `src/lib/loan-txns.test.ts` (and `src/lib/splits.test.ts` stays green unchanged)

**Interfaces:**
- Produces:

```ts
// linked.ts — generalised from splits.ts' writeLinked / linkedMoney, behaviour unchanged
export type LinkedFields = Pick<Txn, "name"|"kind"|"date"|"category"|"account"|"notes">
  & { amount: number; cur: Cur; orig: Orig | null };
export function writeLinkedTxn(state: AppState, find: (t: Txn) => boolean,
  stamp: Partial<Txn>, fields: LinkedFields | null): void;
export function linkedMoney(state: AppState, rates: Rates | null, from: Cur,
  old: Txn | undefined, c: number, account: string): Pick<LinkedFields, "amount"|"cur"|"orig">;
// loan-txns.ts
export function syncLoanTxns(state: AppState, rates: Rates | null, loan: Loan): void;
export const loanTxns: (state: AppState, loan: Loan) => Txn[];
export function removeLoan(state: AppState, loanId: string): void; // loan and its txns
```

- [ ] **Step 1: Write the failing tests** in `loan-txns.test.ts`:
  - A lend of 20M on a `lent` loan writes one `transfer`, `loan.part "base"`, named
    `Lent to Minh`; on `borrowed`, `Borrowed from Minh`; on `invested`, `Invested with Minh`.
  - Repay 5M of example 1 writes a `transfer` 3,809,863 (`part base`, `Minh paid you back`) and
    an `income` 1,190,137, category `Interest`. On `borrowed` the interest part is an
    `expense`. A split with fees writes a third txn, category `Fees`.
  - A repay that is all interest writes no base transfer (zero parts write nothing).
  - Editing an earlier entry re-splits later repays: syncing again updates amounts in place,
    keeping txn ids.
  - Account in EUR, loan in VND, `rates = null`: txns stay in VND with no `orig`
    (Review Focus 3); with rates, amounts convert and keep `orig` as splits do.
  - `removeLoan` removes the loan and every txn with `loan.loan === id`.
- [ ] **Step 2: Run** `pnpm vitest run src/lib/loan-txns.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Move `writeLinked`/`linkedMoney` into `linked.ts` with the
  signatures above and call them from `splits.ts` (`find` matches `t.split`, `stamp` is
  `{ split: ref }`). `syncLoanTxns` computes `loanState(loan, "9999-12-31").splits`, writes
  one txn per non-zero part per entry, and removes txns of entries or parts that no longer
  exist. Notes read `Loan “<name or person>”`.
- [ ] **Step 4: Run** `pnpm test`. Expected: PASS, splits tests unchanged.
- [ ] **Step 5: Commit** `feat(loans): write loan money into Transactions`.

### Task 5: Settings moves to the title bar

**Files:**
- Modify: `src/app.tsx`
- Modify: `src/components/info-sheets.tsx` (Help text naming the Settings tab, if any)

**Interfaces:**
- Produces: `type Tab = "txns" | "splits" | "finances" | "summary" | "settings"`; `TABS` lists
  the four dock tabs (Finances added in Task 6 — here add the gear and keep three dock tabs
  plus Settings out of the dock).

- [ ] **Step 1: Implement** following `../wise-cart/src/app.tsx` (`Header` controls,
  `toggleSettings`, `leaveSettings`, `prevTab`, `useBackScreen(tab === "settings", …)`): a
  tinted `GlassButton` with `GearIcon`, `aria-label="Settings"`, in the header and in the
  `TitleBar` row; Escape and `,` as wise-cart's `useShortcuts` does them. Settings stays a
  mounted `<section>`; the dock's value shows no tab while Settings is open.
- [ ] **Step 2: Verify** with `pnpm dev`: the gear opens Settings, the browser's Back and Escape
  return to the tab you came from, the dock has three icons. `pnpm check` passes.
- [ ] **Step 3: Commit** `feat(shell): open Settings from the title bar`.

### Task 6: Finances tab — list and band

**Files:**
- Create: `src/components/finances-view.tsx`
- Modify: `src/app.tsx`, `src/lib/nav.ts`, `src/components/icons.tsx`, `src/lib/ledger.ts`
- Test: `src/lib/loans.test.ts` (totals)

**Interfaces:**
- Consumes: `loanState`, `owedNow` (Task 2).
- Produces:

```ts
// nav.ts: Nav gains
| { kind: "loan"; id: string }
| { kind: "loan-edit"; id: string | null; fromView: boolean; kind0?: LoanKind }
| { kind: "loan-entry"; loan: string; entry: LoanEntryKind; id: string | null }
// ledger.ts
export function loanTotals(state: AppState, rates: Rates | null, to: Cur, asOf: string):
  { owedToYou: number; youOwe: number; overdue: number; putIn: number; returns: number;
    missing: number };
// icons.tsx
export function HandCoinsIcon(): JSX.Element; // the dock icon, drawn with Line
```

- [ ] **Step 1: Write the failing test** for `loanTotals`: one lent (owed 1M VND), one borrowed
  (owe 500k), one invested (put in 50M, 2M returns), archived ones left out, a VND loan with
  `to = "EUR"` and no rates counts in `missing`.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement** `loanTotals`, then `FinancesView` like `SplitsView`: `TabHero`
  (tone of your choice not used by another tab, `HandCoinsIcon`, title "Finances"); a
  `GlassTabs` switch **Loans | Investments** under the band; `ListTools` with search, a filter
  menu (Loans: All / Lent / Borrowed; both: Active / Archive), `+` opening `loan-edit` with
  `kind0` from the sub-tab. Band stats — Loans: owed to you, you owe, overdue count;
  Investments: put in, returns received, next payout date. Rows: person, kind pill, `owedNow`,
  next due date or an orange "Overdue" pill, "Paid off" blue pill. Add the tab to `TABS`
  between Splits and Summary and its mounted `<section>`.
- [ ] **Step 4: Run** `pnpm check`; open `pnpm dev`, check the dock's four icons fit at 320 px.
- [ ] **Step 5: Commit** `feat(finances): Finances tab with Loans and Investments`.

### Task 7: Loan page and money entries

**Files:**
- Create: `src/components/loan-sheets.tsx` (`LoanView`, `LoanEntryEditor`)
- Modify: `src/app.tsx` (mount them), `src/lib/webxdc.ts`

**Interfaces:**
- Consumes: `loanState`, `maxPayment`, `historyProblem`, `syncLoanTxns`, `removeLoan`.
- Produces: `export async function shareText(text: string): Promise<void>` in `webxdc.ts`
  (`sendToChat({ text })` in the messenger; elsewhere `navigator.clipboard.writeText` and the
  caller toasts "Copied"); `export function reminderText(loan: Loan, st: LoanState): string` in
  `loans.ts` — e.g. `Hi Minh, ₫200.000 was due on 01 Jan for the loan of ₫20.000.000.`

- [ ] **Step 1: Write the failing test** for `reminderText` (overdue amount, oldest due date,
  `money()` formatting) in `loans.test.ts`; run it, FAIL; implement; PASS.
- [ ] **Step 2: Implement `LoanView`** on `RecordPage`, crumb "Finances": summary block (owes
  you / you owe / worth, base + interest + fees), next due line, schedule list (date, amount,
  paid/overdue), entry history newest first. Main action: lent "Record repayment", borrowed
  "Record payment", invested "Record return". ⋯ menu: Lend more (borrowed: "Borrow more", invested:
  "Add more"), Add charge, Share reminder (only when `overdueCount > 0`), Edit terms, Archive,
  Delete — each through `ask.tsx` helpers. Paid off offers Archive once.
- [ ] **Step 3: Implement `LoanEntryEditor`** through `Sheet`: amount (`money-fields`
  formula input), date, notes; for lend on an `equal` loan a "Spread over remaining payments"
  `Switch`. Save throws `"At most <maxPayment>"` when a repay exceeds `maxPayment`, and the
  `historyProblem` message when an edit or delete would overpay a later repay. On save:
  `syncLoanTxns`.
- [ ] **Step 4: Verify** in `pnpm dev`: the four worked examples entered by hand show the
  spec's numbers; Back closes the entry editor onto the page, then the page.
- [ ] **Step 5: Commit** `feat(finances): loan page, payments and reminders`.

### Task 8: Loan editor (terms)

**Files:**
- Modify: `src/components/loan-sheets.tsx` (`LoanEditor`)
- Modify: `src/app.tsx`

**Interfaces:**
- Consumes: `termsProblem`, `PERIODS`, `syncLoanTxns`.

- [ ] **Step 1: Implement `LoanEditor`** through `Sheet`: kind (Lent / Borrowed / Invested),
  person, name (optional), currency (fixed once the loan has entries, as a split's), account,
  start date, amount (the first lend; new loans only), notes, then terms:
  - **Earns:** None / Yearly rate / Fixed amount per period / Fixed total.
  - **Paid back:** Interest each period / Equal payments / At a due date / Whenever — only the
    combinations `termsProblem` allows for the chosen Earns are offered.
  - Shown only when they apply: rate %, fixed amount, total, period, term, style
    (Flat / Declining, Flat preselected), due date, compounding (Off / Yearly / Half-yearly /
    Quarterly / Monthly; Yearly preselected when turned on).
  - Under "Interest each period" with a rate, a **Pay out / Reinvest** choice: Reinvest stores
    payback `whenever` with `compound` = the chosen period (the spec's "reinvest the returns").
  Save throws `termsProblem(...)` when non-empty. Saving an existing loan's changed terms
  asks first ("Recalculate this deal from the start?") then re-syncs its transactions.
- [ ] **Step 2: Verify** in `pnpm dev`: each Earns choice shows only its fields; an invalid
  combination cannot be saved and says why; the four examples can be created from the editor.
  `pnpm check` passes.
- [ ] **Step 3: Commit** `feat(finances): loan editor with interest terms`.

### Task 9: Due soon on Summary

**Files:**
- Modify: `src/components/summary-view.tsx`, `src/lib/loans.ts`
- Test: `src/lib/loans.test.ts`

**Interfaces:**
- Produces: `export function dueSoon(state: AppState, asOf: string, days = 14):
  { loan: Loan; date: string; amount: number; overdue: boolean }[]` — live loans only, overdue
  first, then by date; payback `due` contributes its due date; `whenever` contributes nothing.

- [ ] **Step 1: Write the failing test**: an overdue monthly instalment, one due in 10 days,
  one in 20 days (left out), an archived loan (left out); order overdue → soonest.
- [ ] **Step 2: Run**, FAIL; **implement** `dueSoon`; run, PASS.
- [ ] **Step 3: Add a "Due soon" card** to `SummaryView` after the open splits: each row shows
  person, "you collect" / "you pay", amount in the loan's currency, date or "overdue", and opens
  the loan page. Hidden when the list is empty.
- [ ] **Step 4: Commit** `feat(summary): due-soon card for loans and investments`.

### Task 10: Sample data, help text, docs, build

**Files:**
- Modify: `data/seed.js` (synthetic only), `src/components/info-sheets.tsx`, `README.md`,
  `AGENTS.md`, `index.html`/`script.js`/`style.css` (via `pnpm build`)

- [ ] **Step 1:** Add two synthetic loans to `data/seed.js` (one lent with monthly interest, one
  invested with a fixed monthly return) and document the `loans` shape in its header comment.
  Invented names only.
- [ ] **Step 2:** Help: a quick-guide step for Finances and the gear for Settings; About: a
  version-history entry. README features list: the Finances tab.
- [ ] **Step 3:** `AGENTS.md`: Layout rows for `loans.ts`, `loan-txns.ts`, `linked.ts`,
  `finances-view.tsx`, `loan-sheets.tsx`; invariants: "a transaction with `loan` is written only
  by its loan (`syncLoanTxns`)" and "interest is derived, never stored", each with the failure it
  prevents; `_loanV` in the migrations list; the four-tab dock and Settings in the title bar.
- [ ] **Step 4:** `pnpm build && pnpm check`. Expected: both pass; the built files are staged
  with the commit.
- [ ] **Step 5: Commit** `docs(finances): sample data, help and agent notes`.
- [ ] **Step 6 (release, the user's machine):** add `loans` to money-tracker's `collections` in
  Snaptic's `bot.toml` before packing. Remind the user; do not edit it unasked.
