import { Fragment, type ReactNode } from "react";

import { confirmArchive, confirmDelete, tell } from "@/components/ask";
import { ENTRY_WORDS, leftOf, loanLabel } from "@/components/loan-sheets";
import { type MoreAction, RecordPage } from "@/components/record-page";
import { Banner, BlockTitle, Hint, Pill, Row, Rows } from "@/components/ui";
import { accountById, accountName, archiveAccount } from "@/lib/accounts";
import { assetById } from "@/lib/assets";
import { balanceChange } from "@/lib/deal-draft";
import {
  dealById,
  dealDeleteProblem,
  dealState,
  defaultColour,
  isUnredeemed,
  removeDeal,
} from "@/lib/deals";
import { type Instalment, type LoanState, owedNow, reminderText, shortDate } from "@/lib/loans";
import {
  type AppState,
  type Colour,
  type Earn,
  type Loan,
  type LoanEntry,
  type LoanEntryKind,
  type LoanKind,
  type Payback,
  type Period,
  type Terms,
  plural,
  today,
} from "@/lib/model";
import { type Cur, money, moneyMinor } from "@/lib/money";
import { type Ctx, type Nav, type Under, carried } from "@/lib/nav";
import { inMessenger, shareText } from "@/lib/webxdc";
import { GlassButton, TINTED } from "@/ui";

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
const EARN_WORDS: Record<Earn, (t: Terms, cur: Cur) => string> = {
  rate: (t) => `${t.rate ?? 0}%/yr`,
  fixed: (t, cur) => `${money(t.fixed ?? 0, cur)} a period`,
  total: (t, cur) => `${money(t.total ?? 0, cur)} in total`,
  none: () => "no interest",
};
const PAYBACK_WORDS: Record<Payback, (t: Terms) => string> = {
  period: (t) => EVERY[t.period ?? "month"],
  equal: (t) => `${plural(t.term ?? 1, "payment")} ${EVERY[t.period ?? "month"]}`,
  due: (t) => `due ${t.due ?? ""}`,
  whenever: () => "pay back whenever",
};

/** The deal's kind, in the colour chosen for it. */
export function KindPill({ s, loan }: { s: AppState; loan: Loan }) {
  const colour = accountById(s, loan.id)?.color ?? defaultColour(loan.kind);
  return <Pill text={KIND_LABEL[loan.kind]} colour={colour} />;
}

/** Whether it is over, and how; null while it runs. */
export function dealStatus(loan: Loan, st: LoanState): { text: string; colour: Colour } | null {
  if (isUnredeemed(loan)) return { text: "Not redeemed", colour: "red" };
  return st.paidOff ? { text: "Paid off", colour: "blue" } : null;
}

/** "pawn of Bike" on a debt an asset was pawned for, else "". */
export function pawnWords(s: AppState, loan: Loan): string {
  if (!loan.pawnOf) return "";
  return `pawn of ${assetById(s, loan.pawnOf)?.name ?? "a removed asset"}`;
}

/** The page that leaving a deal returns to. */
export function dealCrumb(s: AppState, under: Under): string {
  const page = under.asset ?? under.account;
  return page ? accountName(s, page) : "Finances";
}

/** "12%/yr · monthly", and "· compounds yearly" when interest compounds. */
function termsLine(l: Loan): string {
  const t = l.terms;
  const parts = [EARN_WORDS[t.earn](t, l.currency), PAYBACK_WORDS[t.payback](t)];
  if (t.compound) parts.push(`compounds ${EVERY[t.compound]}`);
  return parts.join(" · ");
}

type BodyProps = { ctx: Ctx; loan: Loan; st: LoanState; asOf: string };

function Summary({ ctx, loan, st, asOf }: BodyProps) {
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
            {m(leftOf(next))} due {shortDate(next.date, asOf)}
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
      {loan.pawnOf && (
        <Row label="Pawn of">
          <span className="min-w-0 break-words">
            {assetById(ctx.data, loan.pawnOf)?.name ?? "A removed asset"}
          </span>
        </Row>
      )}
    </Rows>
  );
}

function instalmentTag(i: Instalment, asOf: string): { text: string; colour: Colour } | null {
  if (!leftOf(i)) return { text: "Paid", colour: "green" };
  if (i.date < asOf) return { text: "Overdue", colour: "orange" };
  return i.paid ? { text: "Part paid", colour: "blue" } : null;
}

function Schedule({ loan, st, asOf }: { loan: Loan; st: LoanState; asOf: string }) {
  if (!st.schedule.length) return null;
  return (
    <>
      <BlockTitle>Schedule</BlockTitle>
      <Rows>
        {st.schedule.map((i) => {
          const tag = instalmentTag(i, asOf);
          return (
            <Row key={i.date} label={shortDate(i.date, asOf)}>
              <span className="tabular-nums">{moneyMinor(i.interest + i.base, loan.currency)}</span>
              {tag && <Pill text={tag.text} colour={tag.colour} />}
            </Row>
          );
        })}
      </Rows>
    </>
  );
}

/** A repayment's split, or the entry's notes. */
function entryDetail(loan: Loan, st: LoanState, e: LoanEntry): string {
  const split = st.splits[e.id];
  if (e.kind !== "repay" || !split) return e.notes;
  const m = (c: number) => moneyMinor(c, loan.currency);
  return [
    split.interest ? `interest ${m(split.interest)}` : "",
    split.fees ? `charges ${m(split.fees)}` : "",
    split.base ? `base ${m(split.base)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function History({ loan, st, ctx, asOf }: BodyProps) {
  if (!loan.entries.length) return <Hint>No money recorded yet.</Hint>;
  const list = [...loan.entries].sort(
    (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
  );
  return (
    <div className="soft flex flex-col overflow-hidden rounded-2xl bg-current/5">
      {list.map((e) => {
        const detail = entryDetail(loan, st, e);
        return (
          <button
            key={e.id}
            type="button"
            disabled={!!loan.archived || loan.closed !== undefined}
            onClick={() => ctx.go({ kind: "loan-entry", loan: loan.id, entry: e.kind, id: e.id })}
            className="flex items-start justify-between gap-3 border-b border-black/5 px-3.5 py-2.5 text-left last:border-b-0 dark:border-white/10"
          >
            <span className="min-w-0">
              <span className="block truncate font-medium">
                {ENTRY_WORDS[e.kind][loan.kind].name}
              </span>
              <span className="block text-sm opacity-60">
                {shortDate(e.date, asOf)}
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
function loanPageId(n: Nav): string | null {
  if (n?.kind === "loan") return n.id;
  if (n?.kind === "loan-edit" && n.fromView) return n.id;
  return n?.kind === "loan-entry" ? n.loan : null;
}

/** What the delete alert says goes or changes with the deal. */
function deleteDetail(data: Ctx["data"], loan: Loan): string {
  const n = loan.entries.length;
  if (!n) return "";
  const goes = `Its ${plural(n, "entry")} ${n === 1 ? "goes" : "go"} with it`;
  const change = balanceChange(data, (s) => removeDeal(s, loan.id));
  return change ? `${goes}, and ${change}.` : `${goes}.`;
}

/** Confirm deleting a loan or investment (and its entries) and remove it from state. */
export async function runDeleteLoan(ctx: Ctx, loan: Loan, onDone?: () => void): Promise<void> {
  const problem = dealDeleteProblem(ctx.data, loan.id);
  if (problem) return tell(`“${loanLabel(loan)}” can’t be deleted`, problem);
  if (!(await confirmDelete(loanLabel(loan), deleteDetail(ctx.data, loan)))) return;
  ctx.change((s) => removeDeal(s, loan.id));
  onDone?.();
  ctx.notify("Deleted");
}

function loanActions(ctx: Ctx, loan: Loan, st: LoanState) {
  const close = () => ctx.go(null);
  const setArchived = (on: boolean) =>
    ctx.change((s) => {
      if (on) return archiveAccount(s, loan.id, today());
      delete accountById(s, loan.id)?.archived;
    });
  const archive = async () => {
    if (!(await confirmArchive(loanLabel(loan)))) return;
    setArchived(true);
    close();
    ctx.notify("Archived");
  };
  const restore = () => {
    setArchived(false);
    ctx.notify("Restored");
  };
  const remove = () => runDeleteLoan(ctx, loan, close);
  const remind = async () => {
    try {
      await shareText(reminderText(loan, st, today()));
      if (!inMessenger()) ctx.notify("Copied");
    } catch (error) {
      await tell("The reminder could not be shared.", String(error));
    }
  };
  return { archive, restore, remove, remind };
}

type Actions = ReturnType<typeof loanActions>;

/* The menu is as wide as its longest line, and a full name can push it off the screen. */
const shortName = (name: string): string =>
  name.length > 24 ? `${name.slice(0, 23).trimEnd()}…` : name;

/* A pawn leads to its asset in every state: that is where it is marked lost or deleted. */
function openAsset(ctx: Ctx, loan: Loan): MoreAction[] {
  const asset = assetById(ctx.data, loan.pawnOf);
  if (!asset) return [];
  return [
    { label: `Open ${shortName(asset.name)}`, run: () => ctx.go({ kind: "asset", id: asset.id }) },
  ];
}

export function moreActions(ctx: Ctx, loan: Loan, st: LoanState, act: Actions): MoreAction[] {
  const del = { label: "Delete", run: () => void act.remove(), destructive: true };
  const asset = openAsset(ctx, loan);
  if (loan.archived) return [...asset, { ...del, label: "Delete Forever" }];
  const archive = { label: "Archive", run: () => void act.archive() };
  if (loan.closed !== undefined) return [...asset, archive, del];
  const entry = (kind: LoanEntryKind) => () =>
    ctx.go({ kind: "loan-entry", loan: loan.id, entry: kind, id: null });
  const more: MoreAction[] = [];
  /* Owing on it again would pawn an asset that came back: one since sold, or pawned anew. */
  if (!(loan.pawnOf && st.paidOff)) {
    more.push(
      { label: MORE_LABEL[loan.kind], run: entry("lend") },
      { label: "Add charge", run: entry("charge") },
    );
  }
  if (st.overdueCount > 0 && loan.kind !== "borrowed") {
    more.push({ label: "Share reminder", run: () => void act.remind() });
  }
  more.push(
    {
      label: "Edit terms",
      run: () => ctx.go({ kind: "loan-edit", id: loan.id, fromView: true }),
    },
    ...asset,
    archive,
    del,
  );
  return more;
}

function MainAction({ ctx, loan, act }: { ctx: Ctx; loan: Loan; act: Actions }) {
  if (loan.archived) {
    return (
      <GlassButton material="tinted" className={TINTED} onClick={act.restore}>
        Restore
      </GlassButton>
    );
  }
  if (loan.closed !== undefined) return null;
  return (
    <GlassButton
      material="tinted"
      className={TINTED}
      onClick={() => ctx.go({ kind: "loan-entry", loan: loan.id, entry: "repay", id: null })}
    >
      {RECORD_LABEL[loan.kind]}
    </GlassButton>
  );
}

type Note = { pills: { text: string; colour: Colour }[]; text: string };

/** What stands in the way of recording money on it, or that nothing is left to record. */
export function statusNote(loan: Loan, st: LoanState): Note | null {
  const status = dealStatus(loan, st);
  if (loan.archived) {
    const shelved = { text: `Archived ${loan.archived}`, colour: "gray" as const };
    const restore = loan.closed === undefined ? " Restore it to record money." : "";
    return {
      pills: status && isUnredeemed(loan) ? [shelved, status] : [shelved],
      text: `Hidden from the list.${restore}`,
    };
  }
  if (!status) return null;
  const text = isUnredeemed(loan)
    ? "Its asset was lost, so nothing more is owed."
    : "Nothing is owed. Archive it from ⋯ when you are done with it.";
  return { pills: [status], text };
}

function StatusNote({ loan, st }: { loan: Loan; st: LoanState }): ReactNode {
  const note = statusNote(loan, st);
  if (!note) return null;
  return (
    <Banner>
      {note.pills.map((p) => (
        <Fragment key={p.text}>
          <Pill {...p} />{" "}
        </Fragment>
      ))}
      {note.text}
    </Banner>
  );
}

function LoanBody({ ctx, loan, st, asOf }: BodyProps) {
  return (
    <>
      <p className="-mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-sm text-neutral-500">
        <KindPill s={ctx.data} loan={loan} />
        <span className="min-w-0 break-words">
          {loan.name ? `${loan.person} · ` : ""}
          {termsLine(loan)}
        </span>
      </p>
      <StatusNote loan={loan} st={st} />
      <Summary ctx={ctx} loan={loan} st={st} asOf={asOf} />
      <Schedule loan={loan} st={st} asOf={asOf} />
      <BlockTitle>History</BlockTitle>
      <History loan={loan} st={st} ctx={ctx} asOf={asOf} />
      {loan.notes && (
        <>
          <BlockTitle>Purpose</BlockTitle>
          <p className="px-1 whitespace-pre-line">{loan.notes}</p>
        </>
      )}
    </>
  );
}

function LoanPage({ ctx, loan, crumb }: { ctx: Ctx; loan: Loan; crumb: string }) {
  const asOf = today();
  const st = dealState(loan, asOf);
  const act = loanActions(ctx, loan, st);
  return (
    <RecordPage
      open
      crumb={crumb}
      title={loanLabel(loan)}
      main={<MainAction ctx={ctx} loan={loan} act={act} />}
      more={moreActions(ctx, loan, st, act)}
      onClose={() => ctx.go(null)}
    >
      <LoanBody ctx={ctx} loan={loan} st={st} asOf={asOf} />
    </RecordPage>
  );
}

/** A loan's or investment's own page: what is owed, its schedule and its history. */
export function LoanView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const loan = dealById(ctx.data, loanPageId(nav));
  const onDeal = nav?.kind === "loan" || nav?.kind === "loan-edit" || nav?.kind === "loan-entry";
  const under: Under = onDeal ? nav : {};
  if (!loan) return null;
  return <LoanPage ctx={carried(ctx, under)} loan={loan} crumb={dealCrumb(ctx.data, under)} />;
}
