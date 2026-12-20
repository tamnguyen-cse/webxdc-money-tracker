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

export function TxnView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const id = txnPageId(nav);
  const t = txnById(ctx.data, id);
  const g = t?.split ? ctx.data.groups.find((x) => x.id === t.split?.group) : undefined;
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
    if (!t || !(await confirmDelete(t.name))) return;
    ctx.change((s) => {
      s.transactions = s.transactions.filter((x) => x.id !== t.id);
    });
    close();
    ctx.notify("Transaction deleted");
  };
  const restore = () => {
    setArchived(false);
    ctx.notify("Transaction restored");
  };

  const main = !t ? null : t.split ? (
    g && (
      <GlassButton
        material="tinted"
        className={TINTED}
        onClick={() => ctx.go({ kind: "group", id: g.id })}
      >
        Open Split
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
  /* A split's transaction is written by its split alone: nothing to archive or delete here. */
  const more: MoreAction[] =
    !t || t.split
      ? []
      : t.archived
        ? [{ label: "Delete Forever", run: () => void remove(), destructive: true }]
        : [
            { label: "Archive", run: () => void archive() },
            { label: "Delete", run: () => void remove(), destructive: true },
          ];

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
          {t.split && (
            <Banner>
              From the split “{g?.name ?? "removed group"}”. Change it there and this follows.
            </Banner>
          )}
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
