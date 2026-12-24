import { useRef, useState } from "react";

import { ask, confirmDelete, tell } from "@/components/ask";
import { AccountRows, ENTRY_WORDS, leftOf, loanLabel } from "@/components/loan-sheets";
import { MoneyFields } from "@/components/money-fields";
import { Sheet } from "@/components/sheet";
import { BlockTitle, DangerButton, Hint, Row, Rows, fieldClass } from "@/components/ui";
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
import { type Ctx, type Nav, carried, useLatest } from "@/lib/nav";
import { GlassDialogClose, Switch } from "@/ui";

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

type Made = { entry: LoanEntry | null; side: EntrySide; problem: string };
const NO_SIDE: EntrySide = { account: "", amount: 0 };
const refused = (problem: string): Made => ({ entry: null, side: NO_SIDE, problem });

/** The entry the draft makes and the account side it uses, or why it cannot be saved. */
export function makeEntry(
  ctx: Ctx,
  loan: Loan,
  kind: LoanEntryKind,
  id: string,
  d: EntryDraft,
): Made {
  const closed = closedProblem(loan);
  if (closed) return refused(closed);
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
  // a charge moves no money, so it has no account
  const original = loan.entries.find((x) => x.id === id);
  const input = sideInput(ctx, loan, d, original);
  const used = kind === "charge" ? null : sideResult(ctx.data, d.side, input);
  if (used?.problem) return refused(used.problem);
  const problem = historyProblem(withEntry(loan, id, e));
  return { entry: e, side: used?.side ?? NO_SIDE, problem };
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
  ctx.change((s) => archiveAccount(s, loan.id, today()));
  ctx.go(null);
  ctx.notify("Archived");
}

/** The pane's draft, reset whenever it opens for another entry. */
function useEntryDraft(ctx: Ctx, value: EntryNav | null) {
  const { loan, original, kind } = pickEntry(ctx.data, value);
  const initial = () => (loan ? entryDraft(ctx, loan, original, kind) : null);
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
  const made = loan && draft ? makeEntry(ctx, loan, kind, id, draft) : null;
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
  const at = carried(ctx, value ?? {});

  const save = () => {
    setTried(true);
    if (!loan || !made) return;
    const { entry, side, problem } = made;
    if (!entry || problem) throw new Error(problem);
    paidOff.current = false;
    if (original && !dirty) return;
    const next = withEntry(loan, entry.id, entry);
    paidOff.current = !loanState(loan, today()).paidOff && loanState(next, today()).paidOff;
    ctx.change((s) => writeEntry(s, loan.id, entry, side));
    // a payment that pays it off is followed by the offer to archive it instead
    if (!paidOff.current) ctx.notify(text.saved);
  };

  const back = () => at.go(loan ? { kind: "loan", id: loan.id } : null);
  const onClose = (v: string) => {
    back();
    if (v === "save" && paidOff.current && loan) void offerArchive(at, loan, text.saved);
  };

  const remove = async () => {
    if (!loan || !original) return;
    const problem = deleteEntryProblem(loan, original.id);
    if (problem) return tell("This entry can’t be deleted.", problem);
    const label = `${text.name} of ${money(original.amount, loan.currency)}`;
    const drop = (s: AppState) => {
      s.moves = s.moves.filter((m) => m.id !== original.id);
    };
    const change = balanceChange(ctx.data, drop);
    const detail = change ? `${change[0]?.toUpperCase()}${change.slice(1)}.` : "";
    if (!(await confirmDelete(label, detail))) return;
    ctx.change(drop);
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
          input={sideInput(ctx, loan, draft, original)}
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
  input,
}: {
  loan: Loan;
  kind: LoanEntryKind;
  editing: string | undefined;
  draft: EntryDraft;
  ctx: Ctx;
  set: (patch: Partial<EntryDraft>) => void;
  input: SideInput;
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
        {kind !== "charge" && (
          <AccountRows
            ctx={ctx}
            draft={draft.side}
            input={input}
            onChange={(side) => set({ side })}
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
