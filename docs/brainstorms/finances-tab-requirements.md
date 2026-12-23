# Finances tab: loans and investments — requirements

Date: 2026-12-21 · Status: approved 2026-12-21

`accounts-redesign-requirements.md` replaces the parts here on how deals are stored, their link to
Transactions, and the "no market value" non-goal; the interest rules still apply.

## Intent

People lend money to friends and family, borrow from them, and put money into someone's
venture, all outside any bank. These deals run for months, get repaid in parts, sometimes carry
interest, and grow when the other person borrows again. Today none of it has a place in Money
Tracker: Splits covers one shared bill between people, and accounts hold no balances.

The Finances tab gives every such deal one record, shows what is owed each way and what is due,
works out the interest so nobody has to, and keeps the monthly picture in Transactions true.
The app is public, so the rules must fit many people's deals, not one person's.

## Goals

- R1. Record three kinds of deal: **Lent** (they owe you), **Borrowed** (you owe them),
  **Invested** (you put money into their venture and get returns).
- R2. Each deal is with one named person, in one currency, from or to one of your accounts.
- R3. Each deal shows: what is owed now (base and interest separately), what has been paid,
  what is due next and when, and what is overdue.
- R4. Money moves in parts and at any time: lend more, repay part, repay all.
- R5. Interest and returns follow the deal's terms (below) and are worked out by the app.
- R6. Money that moves writes to Transactions, so the month's income and spending stay true.
- R7. You see what is due soon (yours to collect and yours to pay) on the Summary tab.
- R8. On an overdue deal you can draft a reminder into the chat to send yourself.

## Non-goals (this version)

- Penalty or late-fee rates. An overdue amount shows as overdue, nothing more. A one-off
  extra charge can be added by hand (entry kind `charge`).
- Reminders sent by the app. It cannot send on its own; R8 only drafts the message.
- Market value of an investment. An investment is worth what went in plus returns earned minus
  what was paid out. No "update value" entries, no gain/loss line.
- Changing terms part-way through a deal. A deal has one set of terms; editing them recomputes
  its whole history. (See open question Q3.)

## Anti-goals

- The app adds or charges anything the terms do not say. Interest is derived from the terms,
  never invented, and nothing reaches Transactions until money actually moves.
- Lending or repaying counts as spending or income. It is money moving; only interest is income
  (or spending, when borrowed).
- Saved data on any phone fails to load after the update.

## Terms

A deal's terms have three parts.

**How it earns**

| Option | Meaning | For |
|---|---|---|
| None | No interest | all |
| Yearly rate | `rate` % per year, accrued by days | all |
| Fixed amount per period | e.g. ₫1.000.000 a month | all (mostly Invested) |
| Fixed total up front | e.g. pay back ₫22M for ₫20M; the difference is owed from the start | all |

**How it is paid back**

| Option | Meaning |
|---|---|
| Interest each period | Each period the interest (or fixed return) is due; the base comes back at the end or whenever |
| Equal payments over a term | `term` periods; each payment covers part of the base plus interest; style Flat (default) or Declining; the app builds the schedule |
| At the due date | Base plus all interest, once, on `due` |
| Whenever | No schedule; interest accrues by days until paid |

Period: monthly, quarterly, half-yearly or yearly.

**Compounding** (only with a yearly rate): off, or on with a period — yearly (default),
half-yearly, quarterly, monthly. At the end of each compounding period, interest accrued and
not yet paid joins the base and earns interest from then on. For an investment this is
"reinvest the returns". With compounding off, interest never earns interest.

## Rules

- **Day count:** only "At the due date" and "Whenever" deals count days; every periodic amount
  (interest each period, equal payments, compounding steps) is rate ÷ periods per year.
  Interest for a stretch = base × rate × days / 365, leap years included (user, 2026-12-21:
  simple logic).
- **Lend more** joins the base from its own date and accrues from that day. On an equal-payments
  deal the app offers to rebuild the schedule over the remaining periods.
- **A payment covers interest first, then base.** Already-due interest first, oldest first.
- **Overdue:** a scheduled amount not paid by its date is overdue. No penalty. With compounding
  on, unpaid interest still joins the base at the compounding date; with it off, it never earns.
- **Paid off:** when base and interest owed both reach zero the deal shows Paid off and offers
  Archive.
- **Currency** is set per deal and fixed once it has entries, as a split's is. Totals on the
  tab's band convert to the main currency the way Summary does, leaving out what has no rate.
- **Amounts in minor units** (`minor()`), as everywhere in the app.

Worked examples (test anchors):

1. Lent ₫20.000.000 on 2026-01-01, 12%/yr, Whenever, no compounding. ₫5.000.000 repaid on
   2026-07-01 (181 days): interest ₫1.190.137 is paid first, ₫3.809.863 goes to base, base is
   now ₫16.190.137. By 2026-12-31 (183 more days) interest owed is ₫974.070.
2. Lent ₫20.000.000 on 2026-01-01, 10%/yr, compounding yearly, nothing paid. 2027-01-01:
   ₫2.000.000 joins the base (₫22.000.000). 2028-01-01: owed ₫24.200.000.
3. Lent ₫20.000.000, 12%/yr, interest each month: ₫200.000 due each month, base returned at
   the end.
4. Lent ₫20.000.000, fixed total ₫22.000.000: owed ₫22.000.000 from day one.

## Where it lives

- **A Finances tab in the dock**, between Splits and Summary, with a switch at the top:
  **Loans | Investments**. Loans lists Lent and Borrowed; Investments lists Invested.
- **Settings leaves the dock for the title bar** (user, 2026-12-21), as in `wise-cart`: a gear
  button in the bar opens Settings over the current tab, the messenger's Back (and Escape)
  returns to the tab you came from, and `,` opens it on a computer. The dock stays at four
  icons: Transactions, Splits, Finances, Summary.
- **Band** (the house `TabHero`): on Loans, owed to you, you owe, number overdue; on
  Investments, put in, returns received, next payout.
- **Tools row:** search, filter (Loans: Lent / Borrowed; both: Active / Archive), +.
- **List row:** person, kind, owed now, next due date (or Overdue).
- **Deal page** (`RecordPage`): the summary block, the next due, the schedule when there is
  one, then the entry history. One main action: **Record payment** (Lent, Invested: "Record
  received"). The ⋯ menu: Lend more / Add more, Add charge, Share reminder (when overdue), Edit
  terms, Archive, Delete.
- **Editor pane** (`Sheet`): person, kind, currency, account, start date, amount, then the terms.
  Fields that do not apply to the chosen options stay hidden.
- **Summary tab:** a "Due soon" card listing overdue and next 14 days, both directions.

Sketch of a deal page:

```
Minh · Lent · 12%/yr · monthly          ⋯
Owes you  ₫20.000.000 + interest ₫200.000
Next: ₫200.000 due 01 Jan · 1 overdue
────────────────────────────────────────
12 Dec  Repayment        −₫3.000.000
15 Nov  Lent more       +₫5.000.000
02 Oct  Lent           +₫15.000.000
                    [ Record payment ]
```

## Data

A new collection `loans` in the same state under `money-tracker-v1`, added by a migration with
its own version flag (e.g. `_loanV`) in `upgrade()`, which adds `loans: []` to old data.

```
loans: [{ id, kind: lent|borrowed|invested, person, name?, currency, account, start, notes,
          updated, archived?,
          terms: { earn: none|rate|fixed|total, rate?, fixed?, total?,
                   payback: period|equal|due|whenever, period?: month|quarter|half|year,
                   term?, style?: flat|declining, due?, compound?: month|quarter|half|year },
          entries: [{ id, date, kind: lend|repay|charge, amount, notes, orig? }] }]
```

- Only money that moved (and manual charges) is stored. Interest owed, the schedule, overdue
  and compounding are derived from `terms` and `entries` every time.
- A `repay` entry is split into interest and base when derived, not when stored, so editing an
  earlier entry recomputes everything after it.
- Transactions written by a deal carry `loan: { loan, entry }` and change only through the deal,
  as `split` does today:
  - lend / lend more: a transfer out of `account` (borrowed: in);
  - repay: a transfer for the base part plus an income transaction for the interest part
    (borrowed: an expense for the interest part), category "Interest";
  - charge: no transaction until it is paid.
- Snaptic syncs per collection: the money-tracker entry in the bot's `bot.toml` must list
  `loans` in `collections`, or deals never sync or restore.

## Approaches considered

| Approach | Trade-off | Picked |
|---|---|---|
| A Loans tab of its own | Room for band, filters, schedules; dock goes to five icons | Base of the pick |
| Loans inside Splits, renamed People | Keeps four tabs; mixes groups-sharing-a-bill with one-person-with-interest, muddles band and filters | No |
| Each deal an account in Settings | Fewest new screens; accounts have no balance or page, so the interest work hides in the wrong place | No |
| **Finances tab with Loans / Investments switch** | Own home as in the first row; investments read as their own thing, not a relabelled loan | **Yes (user's choice)** |

## Decided by the user

- Lent, borrowed and invested are all in scope.
- Earn modes: yearly rate, fixed amount per period, fixed total up front.
- Pay back both ways: interest each period, or equal payments over a term; plus at a due date.
- Compounding is a choice with its period, yearly by default, for loans and investments alike.
- Penalties and market value are out; reminders only as a drafted message; a due-soon card on
  Summary.
- One Finances tab with Loans and Investments sub-tabs; Settings moves to the title bar.
- Interest by days uses a 365-day year, and applies to due-date and whenever deals only.

## Calls left to the builder

- Rounding: work in minor units, round half up once per accrual stretch.
- The new category "Interest" is added to the default list by the migration if missing.
- The interest maths lives in one pure, tested module (`src/lib/loans.ts`), as `splits.ts` does
  for splits.

## Settled after the builder check

- **Periodic amounts are per period, not by days** (user: "divide equally each period"):
  12%/yr monthly is ₫200.000 every month whatever its length. Only "At the due date" and
  "Whenever" accrue by days. On a periodic deal, "owed now" shows amounts already due; interest
  of the running period is not shown as owed.
- **Builder's call — allowed combinations.** Fixed amount per period goes only with "Interest
  each period". Fixed total goes with "At the due date", "Whenever" or "Equal payments".
  Yearly rate goes with all four. The editor offers only these.
- **Builder's call — lend more on a fixed deal** keeps the fixed amount or total as it is; the
  user edits the terms if the deal changed (which recomputes, per the non-goal above).
- **Builder's call — periods count from the deal's start date** (a yearly deal opened 15 Mar
  falls due and compounds every 15 Mar). A start on the 29th–31st falls on the month's last day
  in shorter months.
- **Builder's call — payment order:** due interest (oldest first), then charges, then base.
  A paid charge writes income (Lent, Invested) or an expense (Borrowed), category "Fees".
- **Builder's call — a payment over what is owed is refused,** and the editor shows the most
  that can be recorded. Balances never go negative; Paid off is reached exactly.
- **Builder's call — `bot.toml`** is machine-local Snaptic config, not in any repo. Adding `loans`
  to money-tracker's `collections` is a release step, done before the update is packed.

- **Equal payments come in two styles, chosen per deal, Flat by default** (user, 2026-12-21):
  - Flat: interest on the starting base for the whole term, split equally. ₫20M at 12%/yr over
    12 months: 12 × ₫1.866.667, total ₫22.400.000 (last payment absorbs rounding).
  - Declining: interest on what is still owed, payment kept equal (annuity). Same deal:
    12 × ₫1.776.976, total about ₫21.323.709 (last payment absorbs rounding).
- **Off-schedule payments on equal payments count as paid ahead** (user, 2026-12-21): extra
  money covers the next scheduled payments in order; a short payment leaves the rest of that one
  overdue. The schedule itself is a pure function of terms and lend entries and never shifts.
  If the user declines the rebuild offer after lending more, the added base is due with the
  last payment.
