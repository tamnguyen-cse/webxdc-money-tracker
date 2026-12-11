import { useState } from "react";

import { confirmDelete } from "@/components/ask";
import { GlassDialogClose } from "@/components/liquid-glass/glass-dialog";
import { MoneyFields } from "@/components/money-fields";
import { Sheet } from "@/components/sheet";
import {
  Banner,
  BlockTitle,
  DangerButton,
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

export function TxnView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "txn" ? n : null));
  const t = value ? txnById(ctx.data, value.id) : undefined;
  const g = t?.split ? ctx.data.groups.find((x) => x.id === t.split?.group) : undefined;

  const remove = async () => {
    if (!t) return;
    const pick = await confirmDelete(t.name, !!t.archived);
    if (!pick) return;
    ctx.change((s) => {
      if (pick === "archive") {
        const x = txnById(s, t.id);
        if (x) x.archived = today();
      } else s.transactions = s.transactions.filter((x) => x.id !== t.id);
    });
    ctx.go(null);
    ctx.notify(pick === "archive" ? "Transaction archived" : "Transaction deleted");
  };

  const onClose = (v: string) => {
    if (!t) return ctx.go(null);
    if (v === "edit") return ctx.go({ kind: "txn-edit", id: t.id, fromView: true });
    if (v === "split" && g) return ctx.go({ kind: "group", id: g.id });
    if (v === "restore") {
      ctx.change((s) => {
        const x = txnById(s, t.id);
        if (x) delete x.archived;
      });
      ctx.notify("Transaction restored");
    }
    ctx.go(null);
  };

  const footer = !t ? (
    <GlassDialogClose>Close</GlassDialogClose>
  ) : t.split ? (
    <>
      <GlassDialogClose>Close</GlassDialogClose>
      {g && (
        <GlassDialogClose variant="solid" value="split">
          Open Split
        </GlassDialogClose>
      )}
    </>
  ) : (
    <>
      <GlassDialogClose>Close</GlassDialogClose>
      <GlassDialogClose variant="solid" value={t.archived ? "restore" : "edit"}>
        {t.archived ? "Restore" : "Edit"}
      </GlassDialogClose>
    </>
  );

  return (
    <Sheet open={open && !!t} title={t?.name ?? ""} onClose={onClose} footer={footer}>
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
          {!t.split && (
            <DangerButton onClick={() => void remove()}>
              {t.archived ? "Delete Forever" : "Delete Transaction"}
            </DangerButton>
          )}
        </>
      )}
    </Sheet>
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
