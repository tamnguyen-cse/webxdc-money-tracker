import { useState } from "react";

import { confirmArchive, confirmDelete } from "@/components/ask";
import { MoneyFields } from "@/components/money-fields";
import { type MoreAction, RecordPage } from "@/components/record-page";
import { Sheet } from "@/components/sheet";
import {
  Banner,
  BlockTitle,
  Hint,
  Pill,
  Row,
  Rows,
  Segmented,
  Select,
  fieldClass,
} from "@/components/ui";
import { origLine, signed } from "@/lib/ledger";
import {
  type AppState,
  KINDS,
  type Kind,
  type Txn,
  accountCur,
  colourIn,
  kindInfo,
  keepExpr,
  keepOrig,
  listNames,
  today,
  uid,
} from "@/lib/model";
import { type MoneyDraft, autoRate, moneyDraft, moneyResult } from "@/lib/money-draft";
import { type Ctx, type Nav, useLatest } from "@/lib/nav";
import { GlassButton, GlassDialogClose, TINTED } from "@/ui";

export const AMOUNT_TONE: Record<Kind, string> = {
  expense: "text-red-600 dark:text-red-400",
  income: "text-green-700 dark:text-green-400",
  transfer: "",
};

const txnById = (s: AppState, id: string | null) => s.transactions.find((t) => t.id === id);

/** A picker over a settings list; a value removed in Settings stays on the records that carry it. */
export function listOptions(state: AppState, key: "categories" | "accounts", value: string) {
  const values = [...new Set([...listNames(state, key), value].filter(Boolean))];
  return [{ value: "", label: "None" }, ...values.map((v) => ({ value: v, label: v }))];
}

/* The page stays under its editor, so Save or Cancel lands back on it. */
const txnPageId = (n: Nav): string | null =>
  n?.kind === "txn" ? n.id : n?.kind === "txn-edit" && n.fromView ? n.id : null;

/** The split or loan that writes a transaction: it alone changes it, so the page links there. */
type Source = { open: string; to: Nav; from: string };

function splitSource(data: AppState, groupId: string): Source {
  const g = data.groups.find((x) => x.id === groupId);
  const to: Nav = g ? { kind: "group", id: g.id } : null;
  return { open: "Open Split", to, from: `the split “${g?.name ?? "removed group"}”` };
}

function loanSource(data: AppState, loanId: string): Source {
  const l = data.loans.find((x) => x.id === loanId);
  if (!l) return { open: "Open Loan", to: null, from: "a removed loan" };
  const what = l.kind === "invested" ? "investment" : "loan";
  return {
    open: "Open Loan",
    to: { kind: "loan", id: l.id },
    from: `the ${what} “${l.name || l.person}”`,
  };
}

function sourceOf(data: AppState, t: Txn): Source | null {
  if (t.split) return splitSource(data, t.split.group);
  if (t.loan) return loanSource(data, t.loan.loan);
  return null;
}

/* A written transaction has nothing to archive or delete here: its split or loan owns it. */
function moreActions(
  t: Txn | undefined,
  written: boolean,
  archive: () => Promise<void>,
  remove: () => Promise<void>,
): MoreAction[] {
  if (!t || written) return [];
  if (t.archived) return [{ label: "Delete Forever", run: () => void remove(), destructive: true }];
  return [
    { label: "Archive", run: () => void archive() },
    { label: "Delete", run: () => void remove(), destructive: true },
  ];
}

/** Confirm deleting a standalone transaction and remove it from state. */
export async function runDeleteTxn(ctx: Ctx, t: Txn, onDone?: () => void): Promise<void> {
  if (t.split || t.loan) return;
  if (!(await confirmDelete(t.name))) return;
  ctx.change((s) => {
    s.transactions = s.transactions.filter((x) => x.id !== t.id);
  });
  onDone?.();
  ctx.notify("Transaction deleted");
}

export function TxnView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const id = txnPageId(nav);
  const t = txnById(ctx.data, id);
  const source = t ? sourceOf(ctx.data, t) : null;
  const close = () => ctx.go(null);

  const setArchived = (archived: boolean) => {
    if (!t) return;
    ctx.change((s) => {
      const x = txnById(s, t.id);
      if (!x) return;
      if (archived) x.archived = today();
      else delete x.archived;
    });
  };
  const archive = async () => {
    if (!t || !(await confirmArchive(t.name))) return;
    setArchived(true);
    close();
    ctx.notify("Transaction archived");
  };
  const remove = async () => {
    if (!t) return;
    await runDeleteTxn(ctx, t, close);
  };
  const restore = () => {
    setArchived(false);
    ctx.notify("Transaction restored");
  };

  const main = !t ? null : source ? (
    source.to && (
      <GlassButton material="tinted" className={TINTED} onClick={() => ctx.go(source.to)}>
        {source.open}
      </GlassButton>
    )
  ) : t.archived ? (
    <GlassButton material="tinted" className={TINTED} onClick={restore}>
      Restore
    </GlassButton>
  ) : (
    <GlassButton
      material="tinted"
      className={TINTED}
      onClick={() => ctx.go({ kind: "txn-edit", id: t.id, fromView: true })}
    >
      Edit
    </GlassButton>
  );
  const more = moreActions(t, !!source, archive, remove);

  return (
    <RecordPage
      open={!!t}
      crumb="Transactions"
      title={t?.name ?? ""}
      main={main}
      more={more}
      onClose={close}
    >
      {t && (
        <>
          {t.archived && (
            <Banner>
              <Pill text={`Archived ${t.archived}`} colour="gray" /> Hidden from the list. Restore
              it to edit it.
            </Banner>
          )}
          {source && <Banner>From {source.from}. Change it there and this follows.</Banner>}
          <Rows>
            <Row label="Amount">
              <b className={`text-lg tabular-nums ${AMOUNT_TONE[t.kind]}`}>{signed(t)}</b>
            </Row>
            {t.orig && (
              <Row label="As entered">
                <span className="text-sm">{origLine(t, t.cur)}</span>
              </Row>
            )}
            <Row label="Type">
              <Pill text={kindInfo(t.kind).label} colour={kindInfo(t.kind).colour} />
            </Row>
            <Row label="Date">{t.date}</Row>
            <Row label="Category">
              {t.category ? (
                <Pill text={t.category} colour={colourIn(ctx.data, "categories", t.category)} />
              ) : (
                <span className="opacity-50">None</span>
              )}
            </Row>
            <Row label="Account">
              {t.account ? (
                <Pill text={t.account} colour={colourIn(ctx.data, "accounts", t.account)} />
              ) : (
                <span className="opacity-50">None</span>
              )}
            </Row>
            <Row label="Updated">{t.updated}</Row>
          </Rows>
          {t.notes && (
            <>
              <BlockTitle>Notes</BlockTitle>
              <p className="px-1 whitespace-pre-line">{t.notes}</p>
            </>
          )}
        </>
      )}
    </RecordPage>
  );
}

type TxnDraft = {
  name: string;
  kind: Kind;
  date: string;
  category: string;
  account: string;
  cur: Txn["cur"];
  notes: string;
  money: MoneyDraft;
};

function txnDraft(state: AppState, t: Txn | undefined, rates: Ctx["rates"]): TxnDraft {
  const account = t ? t.account || "" : (listNames(state, "accounts")[0] ?? "");
  const cur = t ? t.cur : accountCur(state, account);
  return {
    name: t?.name ?? "",
    kind: t?.kind ?? "expense",
    date: t ? t.date || "" : today(),
    category: t?.category ?? "",
    account,
    cur,
    notes: t?.notes ?? "",
    money: moneyDraft(t, cur, rates),
  };
}

function txnProblem(d: TxnDraft): string {
  if (!d.name.trim()) return "Say what it was first (the title).";
  const m = moneyResult(d.money, d.cur);
  if (m.problem) return m.problem;
  if (!d.date) return "Pick a date.";
  return "";
}

export function TxnEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "txn-edit" ? n : null));
  const [forNav, setForNav] = useState(value);
  const [draft, setDraft] = useState(() =>
    txnDraft(ctx.data, txnById(ctx.data, value?.id ?? null), ctx.rates),
  );
  const [tried, setTried] = useState(false);
  if (value !== forNav) {
    setForNav(value);
    setDraft(txnDraft(ctx.data, txnById(ctx.data, value?.id ?? null), ctx.rates));
    setTried(false);
  }
  const id = value?.id ?? null;
  const original = txnById(ctx.data, id);
  const dirty = JSON.stringify(draft) !== JSON.stringify(txnDraft(ctx.data, original, ctx.rates));
  const problem = txnProblem(draft);
  const set = (patch: Partial<TxnDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const save = () => {
    setTried(true);
    if (problem) throw new Error(problem);
    if (id && !dirty) return;
    const m = moneyResult(draft.money, draft.cur);
    if (m.problem) throw new Error(m.problem);
    const newId = id ?? uid();
    ctx.change((s) => {
      const rec = txnById(s, newId) ?? ({ id: newId } as Txn);
      Object.assign(rec, {
        name: draft.name.trim(),
        kind: draft.kind,
        amount: m.amount,
        cur: draft.cur,
        date: draft.date,
        category: draft.category,
        account: draft.account,
        notes: draft.notes,
        updated: today(),
      });
      keepOrig(rec, m.orig);
      keepExpr(rec, m.expr);
      if (!id) s.transactions.push(rec);
    });
    ctx.notify(id ? "Transaction saved" : "Transaction added");
  };

  const onClose = () => {
    if (value?.fromView && original) ctx.go({ kind: "txn", id: original.id });
    else ctx.go(null);
  };

  const chooseAccount = (account: string) => {
    const cur = accountCur(ctx.data, account);
    setDraft((d) =>
      cur === d.cur
        ? { ...d, account }
        : { ...d, account, cur, money: autoRate({ ...d.money, rateSet: false }, cur, ctx.rates) },
    );
  };

  return (
    <Sheet
      open={open}
      title={id ? "Edit Transaction" : "New Transaction"}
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
      <input
        aria-label="What was it?"
        placeholder="What was it? (payee or description)"
        value={draft.name}
        onChange={(event) => set({ name: event.target.value })}
        className={`${fieldClass} h-12 w-full text-[17px] font-semibold`}
      />
      <Segmented
        label="Type"
        value={draft.kind}
        onChange={(kind) => set({ kind })}
        options={KINDS}
      />
      <Rows>
        <MoneyFields
          draft={draft.money}
          cur={draft.cur}
          rates={ctx.rates}
          onChange={(money) => set({ money })}
        />
        <Row label="Account">
          <Select
            label="Account"
            value={draft.account}
            onChange={chooseAccount}
            options={listOptions(ctx.data, "accounts", draft.account)}
          />
        </Row>
        <Row label="Date">
          <input
            type="date"
            aria-label="Date"
            value={draft.date}
            onChange={(event) => set({ date: event.target.value })}
            className={fieldClass}
          />
        </Row>
        <Row label="Category">
          <Select
            label="Category"
            value={draft.category}
            onChange={(category) => set({ category })}
            options={listOptions(ctx.data, "categories", draft.category)}
          />
        </Row>
      </Rows>
      <Hint>
        Kept in {draft.cur}
        {draft.account ? `, the currency of ${draft.account}` : ", the main currency"}.
      </Hint>
      <BlockTitle>Notes</BlockTitle>
      <textarea
        aria-label="Notes"
        rows={3}
        placeholder="Add notes…"
        value={draft.notes}
        onChange={(event) => set({ notes: event.target.value })}
        className={`${fieldClass} h-auto w-full py-2`}
      />
      {tried && problem && (
        <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
          {problem}
        </p>
      )}
    </Sheet>
  );
}
