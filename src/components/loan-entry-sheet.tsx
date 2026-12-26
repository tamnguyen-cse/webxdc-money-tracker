import { useState } from "react";

import { AccountRows, ENTRY_WORDS, leftOf, loanLabel } from "@/components/loan-sheets";
import { MoneyFields } from "@/components/money-fields";
import { DateRow, FormError, Hint, NotesField } from "@/components/ui";
import { archiveAccount } from "@/lib/accounts";
import {
  type SavedSide,
  type SideDraft,
  type SideInput,
  balanceChange,
  savedSideDraft,
  sideResult,
  startAccount,
} from "@/lib/deal-draft";
import { type EntrySide, dealById, entrySide, writeEntry } from "@/lib/deals";
import { historyProblem, loanState, maxPayment } from "@/lib/loans";
import {
  type AppState,
  type Loan,
  type LoanEntry,
  type LoanEntryKind,
  keepExpr,
  keepOrig,
  today,
  uid,
} from "@/lib/model";
import { type MoneyDraft, moneyDraft, moneyResult } from "@/lib/money-draft";
import { minor, money, moneyMinor, unitOf } from "@/lib/money";
import { type Ctx, type Nav, carried, underOf, useLatest } from "@/lib/nav";
import { FormDialog, Rows, Switch, ask, confirmDelete, tell } from "@/ui";

type EntryDraft = {
  date: string;
  notes: string;
  spread: boolean;
  money: MoneyDraft;
  side: SideDraft;
};
type EntryNav = Extract<Nav, { kind: "loan-entry" }>;

const savedSide = (data: AppState, e: LoanEntry | undefined): SavedSide | undefined =>
  e && { ...entrySide(data, e.id), entryAmount: e.amount };

/** An entry's draft; a new repayment starts at what is overdue, or else at what is due next. */
function entryDraft(
  ctx: Ctx,
  loan: Loan,
  e: LoanEntry | undefined,
  kind: LoanEntryKind,
): EntryDraft {
  const { data, rates } = ctx;
  const saved = savedSide(data, e);
  if (e && saved) {
    const amount = moneyDraft(e, loan.currency, rates);
    const side = savedSideDraft(saved);
    return { date: e.date, notes: e.notes, spread: !!e.spread, money: amount, side };
  }
  const date = today();
  const st = kind === "repay" ? loanState(loan, date) : null;
  const owed = st ? st.overdue || (st.next ? leftOf(st.next) : 0) : 0;
  const due = owed / unitOf(loan.currency);
  const amount = moneyDraft(due ? { amount: due } : null, loan.currency, rates);
  const side = { account: startAccount(data), typed: null };
  return { date, notes: "", spread: true, money: amount, side };
}

/** The loan with `entry` put in place of the one with its id, or left out when `entry` is null. */
function withEntry(loan: Loan, id: string, entry: LoanEntry | null): Loan {
  const others = loan.entries.filter((e) => e.id !== id);
  return { ...loan, entries: entry ? [...others, entry] : others };
}

/** What the account side of the pane's entry is worked out from. */
const sideInput = (
  ctx: Ctx,
  loan: Loan,
  d: EntryDraft,
  original: LoanEntry | undefined,
): SideInput => ({
  money: d.money,
  cur: loan.currency,
  rates: ctx.rates,
  saved: savedSide(ctx.data, original),
});

/** "" or why nothing on this deal may change: the pane can be open when its loss arrives. */
export const closedProblem = (loan: Loan): string =>
  loan.closed === undefined ? "" : "This debt was closed when its asset was not redeemed.";

/** "" or why the entry has to stay. */
export const deleteEntryProblem = (loan: Loan, id: string): string =>
  closedProblem(loan) || historyProblem(withEntry(loan, id, null));

type Field = "money" | "date" | "side" | "form";
/** `field` is the one the problem is about. */
type Made = { entry: LoanEntry | null; side: EntrySide; problem: string; field: Field };
const NO_SIDE: EntrySide = { account: "", amount: 0 };
const refused = (problem: string, field: Field): Made => ({
  entry: null,
  side: NO_SIDE,
  problem,
  field,
});

/** The entry the draft makes and the account side it uses, or why it cannot be saved. */
export function makeEntry(
  ctx: Ctx,
  loan: Loan,
  kind: LoanEntryKind,
  id: string,
  d: EntryDraft,
): Made {
  const closed = closedProblem(loan);
  if (closed) return refused(closed, "form");
  const m = moneyResult(d.money, loan.currency);
  if (m.problem) return refused(m.problem, "money");
  if (!d.date) return refused("Pick a date.", "date");
  if (d.date < loan.start) {
    return refused(`Pick a date on or after ${loan.start}.`, "date");
  }
  const e: LoanEntry = { id, date: d.date, kind, amount: m.amount, notes: d.notes.trim() };
  if (kind === "lend" && loan.terms.payback === "equal") e.spread = d.spread;
  keepOrig(e, m.orig);
  keepExpr(e, m.expr);
  if (kind === "repay") {
    const most = maxPayment(loan, d.date, id);
    if (minor(m.amount, loan.currency) > most) {
      return refused(`At most ${moneyMinor(most, loan.currency)}.`, "money");
    }
  }
  // a charge moves no money, so it has no account
  const original = loan.entries.find((x) => x.id === id);
  const input = sideInput(ctx, loan, d, original);
  const used = kind === "charge" ? null : sideResult(ctx.data, d.side, input);
  if (used?.problem) return refused(used.problem, "side");
  const problem = historyProblem(withEntry(loan, id, e));
  return { entry: e, side: used?.side ?? NO_SIDE, problem, field: "form" };
}

/** The loan the pane is for, the entry it edits (if any), and the entry's kind. */
function pickEntry(data: AppState, value: EntryNav | null) {
  const loan = dealById(data, value?.loan);
  const original = loan?.entries.find((e) => e.id === value?.id);
  const kind: LoanEntryKind = original?.kind ?? value?.entry ?? "repay";
  return { loan, original, kind };
}

/** The pane's title, the entry's name and the toast after Save. */
function entryText(loan: Loan | undefined, kind: LoanEntryKind, editing: boolean) {
  const words = ENTRY_WORDS[kind][loan?.kind ?? "lent"];
  return {
    name: words.name,
    title: editing ? `Edit ${words.name.toLowerCase()}` : words.add,
    saved: editing ? "Entry saved" : "Entry added",
  };
}

/** Deletes one of a deal's entries once confirmed, unless its history needs it. */
export async function runDeleteEntry(ctx: Ctx, loan: Loan, e: LoanEntry): Promise<void> {
  const problem = deleteEntryProblem(loan, e.id);
  if (problem) return tell("This entry can’t be deleted", problem);
  const drop = (s: AppState) => {
    s.moves = s.moves.filter((m) => m.id !== e.id);
  };
  const change = balanceChange(ctx.data, drop);
  const sure = await confirmDelete({
    name: `${ENTRY_WORDS[e.kind][loan.kind].name} · ${money(e.amount, loan.currency)}`,
    canArchive: false,
    ...(change ? { detail: `${change[0]?.toUpperCase()}${change.slice(1)}.` } : {}),
  });
  if (!sure) return;
  ctx.change(drop);
  ctx.notify("Entry deleted");
}

async function offerArchive(ctx: Ctx, loan: Loan, savedText: string) {
  const yes = await ask(
    `“${loanLabel(loan)}” is paid off. Archive it?`,
    "It leaves the list and waits in the archive, where you can restore it.",
    "Archive",
  );
  if (!yes) return ctx.notify(savedText);
  ctx.change((s) => archiveAccount(s, loan.id, today()));
  ctx.go(null);
  ctx.notify(loan.kind === "invested" ? "Investment archived" : "Loan archived");
}

/** The form's draft, reset whenever it opens for another entry. */
function useEntryDraft(ctx: Ctx, value: EntryNav | null) {
  const { loan, original, kind } = pickEntry(ctx.data, value);
  const fresh = () => ({
    id: original?.id ?? uid(),
    draft: loan ? entryDraft(ctx, loan, original, kind) : null,
    text: entryText(loan, kind, !!original),
  });
  const [forNav, setForNav] = useState(value);
  // as opened: a new entry is saved while the form closes, which must not retitle it
  const [opened, setOpened] = useState(fresh);
  const [draft, setDraft] = useState(opened.draft);
  const [tried, setTried] = useState(false);
  if (value !== forNav) {
    setForNav(value);
    const next = fresh();
    setOpened(next);
    setDraft(next.draft);
    setTried(false);
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(opened.draft);
  const set = (patch: Partial<EntryDraft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const made = loan && draft ? makeEntry(ctx, loan, kind, opened.id, draft) : null;
  return { loan, original, kind, draft, set, dirty, tried, setTried, made, text: opened.text };
}

/** Records or edits one money entry of a loan: a payment, more lent, or a charge. */
export function LoanEntryEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "loan-entry" ? n : null));
  const { loan, original, kind, draft, set, dirty, tried, setTried, made, text } = useEntryDraft(
    ctx,
    value,
  );
  const at = carried(ctx, underOf(value));
  const leave = () => at.go(loan ? { kind: "loan", id: loan.id } : null);

  const save = () => {
    setTried(true);
    if (!loan || !made?.entry || made.problem) return;
    const { entry, side } = made;
    leave();
    if (original && !dirty) return;
    const next = withEntry(loan, entry.id, entry);
    ctx.change((s) => writeEntry(s, loan.id, entry, side));
    // a payment that pays it off is followed by the offer to archive it instead
    const paidOff = !loanState(loan, today()).paidOff && loanState(next, today()).paidOff;
    if (paidOff) void offerArchive(at, loan, text.saved);
    else ctx.notify(text.saved);
  };

  return (
    <FormDialog open={open} title={text.title} dirty={dirty} onSave={save} onClose={leave}>
      {loan && draft && (
        <EntryFields
          loan={loan}
          kind={kind}
          editing={original?.id}
          draft={draft}
          ctx={ctx}
          set={set}
          input={sideInput(ctx, loan, draft, original)}
          wrong={open && tried && made?.problem ? { field: made.field, text: made.problem } : null}
        />
      )}
    </FormDialog>
  );
}

type FieldsProps = {
  loan: Loan;
  kind: LoanEntryKind;
  editing: string | undefined;
  draft: EntryDraft;
  ctx: Ctx;
  set: (patch: Partial<EntryDraft>) => void;
  input: SideInput;
  /** The problem to show, once Save was tried. */
  wrong: { field: Field; text: string } | null;
};

function EntryFields({ loan, kind, editing, draft, ctx, set, input, wrong }: FieldsProps) {
  const most = kind === "repay" && draft.date ? maxPayment(loan, draft.date, editing) : null;
  const errorOf = (field: Field) => (wrong?.field === field ? wrong.text : undefined);
  return (
    <>
      <FormError text={errorOf("form")} />
      <Rows>
        <MoneyFields
          draft={draft.money}
          cur={loan.currency}
          rates={ctx.rates}
          error={errorOf("money")}
          onChange={(m) => set({ money: m })}
        />
        <DateRow
          min={loan.start}
          value={draft.date}
          onChange={(date) => set({ date })}
          error={errorOf("date")}
        />
        {kind !== "charge" && (
          <AccountRows
            ctx={ctx}
            draft={draft.side}
            input={input}
            onChange={(side) => set({ side })}
            error={errorOf("side")}
          />
        )}
      </Rows>
      {most !== null && (
        <Hint>
          Owed on that date: {moneyMinor(most, loan.currency)}. Interest due is paid first, then
          charges, then the base.
        </Hint>
      )}
      {kind === "lend" && loan.terms.payback === "equal" && (
        <Switch
          label="Spread over remaining payments"
          description={draft.spread ? "" : "Otherwise it is added to the last payment."}
          checked={draft.spread}
          onChange={(spread) => set({ spread })}
        />
      )}
      <NotesField value={draft.notes} onChange={(notes) => set({ notes })} />
    </>
  );
}
