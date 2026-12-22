import { useRef, useState } from "react";

import { ask, confirmDelete, tell } from "@/components/ask";
import { ENTRY_WORDS, leftOf, loanById, loanLabel } from "@/components/loan-sheets";
import { MoneyFields } from "@/components/money-fields";
import { Sheet } from "@/components/sheet";
import { BlockTitle, DangerButton, Hint, Row, Rows, fieldClass } from "@/components/ui";
import { historyProblem, loanState, maxPayment } from "@/lib/loans";
import { syncLoanTxns } from "@/lib/loan-txns";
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
import { type Ctx, type Nav, useLatest } from "@/lib/nav";
import { GlassDialogClose, Switch } from "@/ui";

type EntryDraft = { date: string; notes: string; spread: boolean; money: MoneyDraft };
type EntryNav = Extract<Nav, { kind: "loan-entry" }>;

/** An entry's draft; a new repayment starts at what is overdue, or else at what is due next. */
function entryDraft(
  loan: Loan,
  e: LoanEntry | undefined,
  kind: LoanEntryKind,
  rates: Ctx["rates"],
): EntryDraft {
  if (e) {
    const amount = moneyDraft(e, loan.currency, rates);
    return { date: e.date, notes: e.notes, spread: !!e.spread, money: amount };
  }
  const date = today();
  const st = kind === "repay" ? loanState(loan, date) : null;
  const owed = st ? st.overdue || (st.next ? leftOf(st.next) : 0) : 0;
  const due = owed / unitOf(loan.currency);
  const amount = moneyDraft(due ? { amount: due } : null, loan.currency, rates);
  return { date, notes: "", spread: true, money: amount };
}

/** The loan with `entry` put in place of the one with its id, or left out when `entry` is null. */
function withEntry(loan: Loan, id: string, entry: LoanEntry | null): Loan {
  const others = loan.entries.filter((e) => e.id !== id);
  return { ...loan, entries: entry ? [...others, entry] : others };
}

/** Writes `next`'s entries into the stored loan and brings its transactions in line. */
function commit(ctx: Ctx, next: Loan) {
  ctx.change((s) => {
    const x = loanById(s, next.id);
    if (!x) return;
    x.entries = structuredClone(next.entries);
    x.updated = today();
    syncLoanTxns(s, ctx.rates, x);
  });
}

type Made = { entry: LoanEntry | null; problem: string };
const refused = (problem: string): Made => ({ entry: null, problem });

/** The entry the draft makes, or why it cannot be saved. */
function makeEntry(loan: Loan, kind: LoanEntryKind, id: string, d: EntryDraft): Made {
  const m = moneyResult(d.money, loan.currency);
  if (m.problem) return refused(m.problem);
  if (!d.date) return refused("Pick a date.");
  if (d.date < loan.start) return refused(`Pick a date on or after ${loan.start}.`);
  const e: LoanEntry = { id, date: d.date, kind, amount: m.amount, notes: d.notes.trim() };
  if (kind === "lend" && loan.terms.payback === "equal") e.spread = d.spread;
  keepOrig(e, m.orig);
  keepExpr(e, m.expr);
  if (kind === "repay") {
    const most = maxPayment(loan, d.date, id);
    if (minor(m.amount, loan.currency) > most) {
      return refused(`At most ${moneyMinor(most, loan.currency)}`);
    }
  }
  return { entry: e, problem: historyProblem(withEntry(loan, id, e)) };
}

/** The loan the pane is for, the entry it edits (if any), and the entry's kind. */
function pickEntry(data: AppState, value: EntryNav | null) {
  const loan = loanById(data, value?.loan);
  const original = loan?.entries.find((e) => e.id === value?.id);
  const kind: LoanEntryKind = original?.kind ?? value?.entry ?? "repay";
  return { loan, original, kind };
}

/** The pane's title, the entry's name and the toast after Save. */
function entryText(loan: Loan | undefined, kind: LoanEntryKind, editing: boolean) {
  const words = ENTRY_WORDS[kind][loan?.kind ?? "lent"];
  return {
    name: words.name,
    title: editing ? `Edit ${words.name}` : words.add,
    saved: editing ? "Saved" : `${words.name} recorded`,
  };
}

async function offerArchive(ctx: Ctx, loan: Loan, savedText: string) {
  const yes = await ask(
    `“${loanLabel(loan)}” is paid off. Archive it?`,
    "It leaves the list and waits in the archive, where you can restore it.",
    "Archive",
  );
  if (!yes) return ctx.notify(savedText);
  ctx.change((s) => {
    const x = loanById(s, loan.id);
    if (x) x.archived = today();
  });
  ctx.go(null);
  ctx.notify("Archived");
}

/** The pane's draft, reset whenever it opens for another entry. */
function useEntryDraft(ctx: Ctx, value: EntryNav | null) {
  const { loan, original, kind } = pickEntry(ctx.data, value);
  const initial = () => (loan ? entryDraft(loan, original, kind, ctx.rates) : null);
  const [forNav, setForNav] = useState(value);
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  const [newId, setNewId] = useState(uid);
  if (value !== forNav) {
    setForNav(value);
    setDraft(initial());
    setTried(false);
    setNewId(uid());
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial());
  const set = (patch: Partial<EntryDraft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const id = original?.id ?? newId;
  const made = loan && draft ? makeEntry(loan, kind, id, draft) : null;
  return { loan, original, kind, draft, set, dirty, tried, setTried, made };
}

/** Records or edits one money entry of a loan: a payment, more lent, or a charge. */
export function LoanEntryEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "loan-entry" ? n : null));
  const { loan, original, kind, draft, set, dirty, tried, setTried, made } = useEntryDraft(
    ctx,
    value,
  );
  const text = entryText(loan, kind, !!original);
  const paidOff = useRef(false);

  const save = () => {
    setTried(true);
    if (!loan || !made) return;
    if (!made.entry || made.problem) throw new Error(made.problem);
    const next = withEntry(loan, made.entry.id, made.entry);
    paidOff.current = !loanState(loan, today()).paidOff && loanState(next, today()).paidOff;
    commit(ctx, next);
    // a payment that pays it off is followed by the offer to archive it instead
    if (!paidOff.current) ctx.notify(text.saved);
  };

  const back = () => ctx.go(loan ? { kind: "loan", id: loan.id } : null);
  const onClose = (v: string) => {
    back();
    if (v === "save" && paidOff.current && loan) void offerArchive(ctx, loan, text.saved);
  };

  const remove = async () => {
    if (!loan || !original) return;
    const problem = historyProblem(withEntry(loan, original.id, null));
    if (problem) return tell("This entry can’t be deleted.", problem);
    const label = `${text.name} of ${money(original.amount, loan.currency)}`;
    if (!(await confirmDelete(label, "Its transactions go with it."))) return;
    commit(ctx, withEntry(loan, original.id, null));
    back();
    ctx.notify("Deleted");
  };

  return (
    <Sheet
      open={open}
      title={text.title}
      dirty={dirty}
      onClose={onClose}
      footer={
        <>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassDialogClose variant="solid" value="save" action={save}>
            Save
          </GlassDialogClose>
        </>
      }
    >
      {loan && draft && (
        <EntryFields
          loan={loan}
          kind={kind}
          editing={original?.id}
          draft={draft}
          ctx={ctx}
          set={set}
        />
      )}
      {tried && made?.problem && (
        <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
          {made.problem}
        </p>
      )}
      {original && <DangerButton onClick={() => void remove()}>Delete</DangerButton>}
    </Sheet>
  );
}

function EntryFields({
  loan,
  kind,
  editing,
  draft,
  ctx,
  set,
}: {
  loan: Loan;
  kind: LoanEntryKind;
  editing: string | undefined;
  draft: EntryDraft;
  ctx: Ctx;
  set: (patch: Partial<EntryDraft>) => void;
}) {
  const most = kind === "repay" && draft.date ? maxPayment(loan, draft.date, editing) : null;
  return (
    <>
      <Rows>
        <MoneyFields
          draft={draft.money}
          cur={loan.currency}
          rates={ctx.rates}
          onChange={(m) => set({ money: m })}
        />
        <Row label="Date">
          <input
            type="date"
            aria-label="Date"
            min={loan.start}
            value={draft.date}
            onChange={(event) => set({ date: event.target.value })}
            className={fieldClass}
          />
        </Row>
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
      <BlockTitle>Notes</BlockTitle>
      <textarea
        aria-label="Notes"
        rows={2}
        placeholder="Add notes…"
        value={draft.notes}
        onChange={(event) => set({ notes: event.target.value })}
        className={`${fieldClass} h-auto w-full py-2`}
      />
    </>
  );
}
