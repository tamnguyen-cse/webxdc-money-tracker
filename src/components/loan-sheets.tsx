import { useRef, useState } from "react";

import { ask, confirmArchive, confirmDelete, tell } from "@/components/ask";
import { MoneyFields } from "@/components/money-fields";
import { type MoreAction, RecordPage } from "@/components/record-page";
import { Sheet } from "@/components/sheet";
import {
  Banner,
  BlockTitle,
  DangerButton,
  Hint,
  Pill,
  Row,
  Rows,
  fieldClass,
} from "@/components/ui";
import {
  type Instalment,
  type LoanState,
  dayMonth,
  historyProblem,
  loanState,
  maxPayment,
  owedNow,
  reminderText,
} from "@/lib/loans";
import { loanTxns, removeLoan, syncLoanTxns } from "@/lib/loan-txns";
import {
  type AppState,
  type Loan,
  type LoanEntry,
  type LoanEntryKind,
  type LoanKind,
  type Period,
  keepExpr,
  keepOrig,
  plural,
  today,
  uid,
} from "@/lib/model";
import { type MoneyDraft, moneyDraft, moneyResult } from "@/lib/money-draft";
import { minor, money, moneyMinor, unitOf } from "@/lib/money";
import { type Ctx, type Nav, useLatest } from "@/lib/nav";
import { inMessenger, shareText } from "@/lib/webxdc";
import { GlassButton, GlassDialogClose, Switch, TINTED } from "@/ui";

const loanById = (s: AppState, id: string | null | undefined) => s.loans.find((l) => l.id === id);
const loanLabel = (l: Loan) => l.name || l.person;

const KIND_LABEL: Record<LoanKind, string> = {
  lent: "Lent",
  borrowed: "Borrowed",
  invested: "Invested",
};
const OWED_LABEL: Record<LoanKind, string> = {
  lent: "Owes you",
  borrowed: "You owe",
  invested: "Worth",
};
/** What each entry is called on the page, and the title of its editor when it is new. */
const ENTRY_WORDS: Record<LoanEntryKind, Record<LoanKind, { name: string; add: string }>> = {
  lend: {
    lent: { name: "Lent", add: "Lend More" },
    borrowed: { name: "Borrowed", add: "Borrow More" },
    invested: { name: "Put in", add: "Add More" },
  },
  repay: {
    lent: { name: "Repayment", add: "Record Repayment" },
    borrowed: { name: "Payment", add: "Record Payment" },
    invested: { name: "Return", add: "Record Return" },
  },
  charge: {
    lent: { name: "Charge", add: "Add Charge" },
    borrowed: { name: "Charge", add: "Add Charge" },
    invested: { name: "Charge", add: "Add Charge" },
  },
};
/** The page's main action and the ⋯ menu's way to add money, by kind. */
const RECORD_LABEL: Record<LoanKind, string> = {
  lent: "Record repayment",
  borrowed: "Record payment",
  invested: "Record return",
};
const MORE_LABEL: Record<LoanKind, string> = {
  lent: "Lend more",
  borrowed: "Borrow more",
  invested: "Add more",
};
const EVERY: Record<Period, string> = {
  month: "monthly",
  quarter: "quarterly",
  half: "half-yearly",
  year: "yearly",
};

function termsLine(l: Loan): string {
  const t = l.terms;
  const earn =
    t.earn === "rate"
      ? `${t.rate ?? 0}%/yr`
      : t.earn === "fixed"
        ? `${money(t.fixed ?? 0, l.currency)} a period`
        : t.earn === "total"
          ? `${money(t.total ?? 0, l.currency)} in total`
          : "no interest";
  const every = EVERY[t.period ?? "month"];
  const payback =
    t.payback === "period"
      ? every
      : t.payback === "equal"
        ? `${plural(t.term ?? 1, "payment")} ${every}`
        : t.payback === "due" && t.due
          ? `due ${t.due}`
          : "pay back whenever";
  return [KIND_LABEL[l.kind], earn, payback].join(" · ");
}

/** "01 Jan", with the year when it is not this one. */
const shortDate = (d: string, asOf: string) =>
  d.slice(0, 4) === asOf.slice(0, 4) ? dayMonth(d) : `${dayMonth(d)} ${d.slice(0, 4)}`;

const leftOf = (i: Instalment) => i.interest + i.base - i.paid;

function Summary({ loan, st }: { loan: Loan; st: LoanState }) {
  const m = (c: number) => moneyMinor(c, loan.currency);
  const next = st.next;
  return (
    <Rows>
      <Row label={OWED_LABEL[loan.kind]}>
        <b className="text-lg tabular-nums">{m(owedNow(st))}</b>
      </Row>
      <Row label="Base">
        <span className="tabular-nums">{m(st.base)}</span>
      </Row>
      <Row label="Interest">
        <span className="tabular-nums">{m(st.interest)}</span>
      </Row>
      {st.fees > 0 && (
        <Row label="Charges">
          <span className="tabular-nums">{m(st.fees)}</span>
        </Row>
      )}
      {next && (
        <Row label="Next">
          <span className="tabular-nums">
            {m(leftOf(next))} due {dayMonth(next.date)}
          </span>
        </Row>
      )}
      {st.overdueCount > 0 && (
        <Row label="Overdue">
          <span className="text-orange-600 tabular-nums dark:text-orange-400">
            {m(st.overdue)}
            {st.overdueCount > 1 ? ` · ${plural(st.overdueCount, "payment")}` : ""}
          </span>
        </Row>
      )}
    </Rows>
  );
}

function Schedule({ loan, st, asOf }: { loan: Loan; st: LoanState; asOf: string }) {
  if (!st.schedule.length) return null;
  return (
    <>
      <BlockTitle>Schedule</BlockTitle>
      <Rows>
        {st.schedule.map((i) => {
          const left = leftOf(i);
          const tag = !left ? (
            <Pill text="Paid" colour="green" />
          ) : i.date < asOf ? (
            <Pill text="Overdue" colour="orange" />
          ) : i.paid ? (
            <Pill text="Part paid" colour="blue" />
          ) : null;
          return (
            <Row key={i.date} label={shortDate(i.date, asOf)}>
              <span className="tabular-nums">{moneyMinor(i.interest + i.base, loan.currency)}</span>
              {tag}
            </Row>
          );
        })}
      </Rows>
    </>
  );
}

function History({ loan, st, ctx }: { loan: Loan; st: LoanState; ctx: Ctx }) {
  if (!loan.entries.length) return <Hint>No money recorded yet.</Hint>;
  const list = [...loan.entries].sort(
    (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
  );
  const m = (c: number) => moneyMinor(c, loan.currency);
  return (
    <div className="soft flex flex-col overflow-hidden rounded-2xl bg-current/5">
      {list.map((e) => {
        const split = st.splits[e.id];
        const detail =
          e.kind === "repay" && split
            ? [
                split.interest ? `interest ${m(split.interest)}` : "",
                split.fees ? `charges ${m(split.fees)}` : "",
                split.base ? `base ${m(split.base)}` : "",
              ]
                .filter(Boolean)
                .join(" · ")
            : e.notes;
        return (
          <button
            key={e.id}
            type="button"
            disabled={!!loan.archived}
            onClick={() => ctx.go({ kind: "loan-entry", loan: loan.id, entry: e.kind, id: e.id })}
            className="flex items-start justify-between gap-3 border-b border-black/5 px-3.5 py-2.5 text-left last:border-b-0 dark:border-white/10"
          >
            <span className="min-w-0">
              <span className="block truncate font-medium">
                {ENTRY_WORDS[e.kind][loan.kind].name}
              </span>
              <span className="block text-sm opacity-60">
                {e.date}
                {detail ? ` · ${detail}` : ""}
              </span>
            </span>
            <span className="shrink-0 tabular-nums">
              {e.kind === "repay" ? "−" : "+"}
              {money(e.amount, loan.currency)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* The page stays under the editors it opens (its terms, an entry), so closing one lands on it. */
const loanPageId = (n: Nav): string | null =>
  n?.kind === "loan"
    ? n.id
    : n?.kind === "loan-edit" && n.fromView
      ? n.id
      : n?.kind === "loan-entry"
        ? n.loan
        : null;

function useLoanActions(ctx: Ctx, loan: Loan | undefined, st: LoanState | null) {
  const close = () => ctx.go(null);
  const setArchived = (on: boolean) =>
    ctx.change((s) => {
      const x = loanById(s, loan?.id);
      if (!x) return;
      if (on) x.archived = today();
      else delete x.archived;
    });
  const archive = async () => {
    if (!loan || !(await confirmArchive(loanLabel(loan)))) return;
    setArchived(true);
    close();
    ctx.notify("Archived");
  };
  const restore = () => {
    setArchived(false);
    ctx.notify("Restored");
  };
  const remove = async () => {
    if (!loan) return;
    const n = loanTxns(ctx.data, loan).length;
    const detail = n ? `Its ${plural(n, "linked transaction")} in Transactions go with it.` : "";
    if (!(await confirmDelete(loanLabel(loan), detail))) return;
    ctx.change((s) => removeLoan(s, loan.id));
    close();
    ctx.notify("Deleted");
  };
  const remind = async () => {
    if (!loan || !st) return;
    try {
      await shareText(reminderText(loan, st));
      if (!inMessenger()) ctx.notify("Copied");
    } catch (error) {
      await tell("The reminder could not be shared.", String(error));
    }
  };
  return { archive, restore, remove, remind };
}

function moreActions(
  ctx: Ctx,
  loan: Loan,
  st: LoanState,
  act: ReturnType<typeof useLoanActions>,
): MoreAction[] {
  const del = { label: "Delete", run: () => void act.remove(), destructive: true };
  if (loan.archived) return [{ ...del, label: "Delete Forever" }];
  const entry = (kind: LoanEntryKind) => () =>
    ctx.go({ kind: "loan-entry", loan: loan.id, entry: kind, id: null });
  const more: MoreAction[] = [
    { label: MORE_LABEL[loan.kind], run: entry("lend") },
    { label: "Add charge", run: entry("charge") },
  ];
  if (st.overdueCount > 0 && loan.kind !== "borrowed") {
    more.push({ label: "Share reminder", run: () => void act.remind() });
  }
  more.push(
    {
      label: "Edit terms",
      run: () => ctx.go({ kind: "loan-edit", id: loan.id, fromView: true }),
    },
    { label: "Archive", run: () => void act.archive() },
    del,
  );
  return more;
}

export function LoanView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const loan = loanById(ctx.data, loanPageId(nav));
  const asOf = today();
  const st = loan ? loanState(loan, asOf) : null;
  const act = useLoanActions(ctx, loan, st);

  const main = !loan ? null : loan.archived ? (
    <GlassButton material="tinted" className={TINTED} onClick={act.restore}>
      Restore
    </GlassButton>
  ) : (
    <GlassButton
      material="tinted"
      className={TINTED}
      onClick={() => ctx.go({ kind: "loan-entry", loan: loan.id, entry: "repay", id: null })}
    >
      {RECORD_LABEL[loan.kind]}
    </GlassButton>
  );

  return (
    <RecordPage
      open={!!loan}
      crumb="Finances"
      title={loan ? loanLabel(loan) : ""}
      main={main}
      more={loan && st ? moreActions(ctx, loan, st, act) : []}
      onClose={() => ctx.go(null)}
    >
      {loan && st && (
        <>
          <p className="-mt-2 px-1 text-sm text-neutral-500">
            {loan.name ? `${loan.person} · ` : ""}
            {termsLine(loan)}
          </p>
          {loan.archived && (
            <Banner>
              <Pill text={`Archived ${loan.archived}`} colour="gray" /> Hidden from the list.
              Restore it to record money.
            </Banner>
          )}
          {st.paidOff && !loan.archived && (
            <Banner>
              <Pill text="Paid off" colour="blue" /> Nothing is owed. Archive it from ⋯ when you are
              done with it.
            </Banner>
          )}
          <Summary loan={loan} st={st} />
          <Schedule loan={loan} st={st} asOf={asOf} />
          <BlockTitle>History</BlockTitle>
          <History loan={loan} st={st} ctx={ctx} />
          {loan.notes && (
            <>
              <BlockTitle>Notes</BlockTitle>
              <p className="px-1 whitespace-pre-line">{loan.notes}</p>
            </>
          )}
        </>
      )}
    </RecordPage>
  );
}

type EntryDraft = { date: string; notes: string; spread: boolean; money: MoneyDraft };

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

/** The entry the draft makes, or why it cannot be saved. */
function makeEntry(
  loan: Loan,
  kind: LoanEntryKind,
  id: string,
  d: EntryDraft,
): { entry: LoanEntry | null; problem: string } {
  const m = moneyResult(d.money, loan.currency);
  if (m.problem) return { entry: null, problem: m.problem };
  if (!d.date) return { entry: null, problem: "Pick a date." };
  const e: LoanEntry = { id, date: d.date, kind, amount: m.amount, notes: d.notes.trim() };
  if (kind === "lend" && loan.terms.payback === "equal") e.spread = d.spread;
  keepOrig(e, m.orig);
  keepExpr(e, m.expr);
  if (kind === "repay") {
    const most = maxPayment(loan, d.date, id);
    if (minor(m.amount, loan.currency) > most) {
      return { entry: null, problem: `At most ${moneyMinor(most, loan.currency)}` };
    }
  }
  return { entry: e, problem: historyProblem(withEntry(loan, id, e)) };
}

export function LoanEntryEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "loan-entry" ? n : null));
  const loan = loanById(ctx.data, value?.loan);
  const original = loan?.entries.find((e) => e.id === value?.id);
  const kind = original?.kind ?? value?.entry ?? "repay";
  const initial = () => (loan ? entryDraft(loan, original, kind, ctx.rates) : null);
  const [forNav, setForNav] = useState(value);
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  const [newId, setNewId] = useState(uid);
  const paidOff = useRef(false);
  if (value !== forNav) {
    setForNav(value);
    setDraft(initial());
    setTried(false);
    setNewId(uid());
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial());
  const set = (patch: Partial<EntryDraft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const words = loan ? ENTRY_WORDS[kind][loan.kind] : null;
  const savedText = original ? "Saved" : `${words?.name ?? "Entry"} recorded`;
  const made = loan && draft ? makeEntry(loan, kind, original?.id ?? newId, draft) : null;

  const save = () => {
    setTried(true);
    if (!loan || !made) return;
    if (!made.entry || made.problem) throw new Error(made.problem);
    const next = withEntry(loan, made.entry.id, made.entry);
    paidOff.current = !loanState(loan, today()).paidOff && loanState(next, today()).paidOff;
    commit(ctx, next);
    // a payment that pays it off is followed by the offer to archive it instead
    if (!paidOff.current) ctx.notify(savedText);
  };

  const back = () => ctx.go(loan ? { kind: "loan", id: loan.id } : null);
  const onClose = (v: string) => {
    back();
    if (v === "save" && paidOff.current && loan) void offerArchive(ctx, loan, savedText);
  };

  const remove = async () => {
    if (!loan || !original) return;
    const problem = historyProblem(withEntry(loan, original.id, null));
    if (problem) return tell("This entry can’t be deleted.", problem);
    const label = `${words?.name ?? "Entry"} of ${money(original.amount, loan.currency)}`;
    if (!(await confirmDelete(label, "Its transactions go with it."))) return;
    commit(ctx, withEntry(loan, original.id, null));
    back();
    ctx.notify("Deleted");
  };

  return (
    <Sheet
      open={open}
      title={original ? `Edit ${words?.name ?? ""}` : (words?.add ?? "")}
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
