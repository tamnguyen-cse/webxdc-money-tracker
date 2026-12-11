import { useState } from "react";

import { ask } from "@/components/ask";
import { GlassDialogClose } from "@/components/liquid-glass/glass-dialog";
import { MoneyFields } from "@/components/money-fields";
import { Sheet } from "@/components/sheet";
import { listOptions } from "@/components/txn-sheets";
import {
  BlockTitle,
  DangerButton,
  Hint,
  Row,
  Rows,
  Segmented,
  Select,
  fieldClass,
} from "@/components/ui";
import {
  type AppState,
  type Expense,
  type Group,
  ME,
  type SplitMode,
  keepExpr,
  keepOrig,
  today,
  uid,
} from "@/lib/model";
import { type MoneyDraft, draftAmount, moneyDraft, moneyResult } from "@/lib/money-draft";
import {
  calcClean,
  calcInvalid,
  minor,
  money,
  moneyMinor,
  readCalc,
  roundCur,
  unitOf,
} from "@/lib/money";
import { type Ctx, type Nav, useLatest } from "@/lib/nav";
import { linkedTxn, removeExpense, shareCents, syncExpenseTxn } from "@/lib/splits";

const MODE_LABELS = [
  { value: "even", label: "Evenly" },
  { value: "shares", label: "Shares" },
  { value: "exact", label: "Exact" },
] as const satisfies readonly { value: SplitMode; label: string }[];

type ExpDraft = {
  title: string;
  date: string;
  payer: string;
  category: string;
  mode: SplitMode;
  /** Each person's part as typed: "1"/"0" (even), a share count, or an amount (a formula is fine). */
  parts: Record<string, string>;
  notes: string;
  money: MoneyDraft;
};

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

function expDraft(g: Group, e: Expense | undefined, rates: Ctx["rates"]): ExpDraft {
  const parts = Object.fromEntries(
    g.people.map((p) => [p.id, e ? String(e.parts[p.id] ?? 0) : "1"]),
  );
  return {
    title: e?.title ?? "",
    date: e?.date ?? today(),
    payer: e?.payer ?? ME,
    category: e ? e.category || "" : "Shared",
    mode: e?.mode ?? "even",
    parts,
    notes: e?.notes ?? "",
    money: moneyDraft(e, g.currency, rates),
  };
}

/** The typed parts as numbers, as an expense keeps them. */
function partNumbers(g: Group, d: ExpDraft): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, text] of Object.entries(d.parts)) {
    if (d.mode === "even") out[id] = +text > 0 ? 1 : 0;
    else if (d.mode === "shares") out[id] = Math.max(0, Math.floor(+text) || 0);
    else out[id] = Math.max(0, roundCur(readCalc(text).n || 0, g.currency));
  }
  return out;
}

function shareable(g: Group, d: ExpDraft) {
  return { mode: d.mode, parts: partNumbers(g, d), amount: draftAmount(d.money, g.currency) || 0 };
}

function expProblem(g: Group, d: ExpDraft): string {
  if (d.mode === "exact" && Object.values(d.parts).some(calcInvalid)) {
    return "An amount can't be worked out — fix the formula.";
  }
  if (!d.title.trim()) return "Say what it was first (the title).";
  const m = moneyResult(d.money, g.currency);
  if (m.problem) return m.problem;
  if (!d.date) return "Pick a date.";
  const sh = shareCents(g, { ...shareable(g, d), amount: m.amount });
  const got = sum(Object.values(sh));
  if (!Object.keys(sh).length) return "Put at least one person in the split.";
  if (d.mode === "exact" && got !== minor(m.amount, g.currency)) {
    return `The exact amounts add up to ${moneyMinor(got, g.currency)}, not ${money(m.amount, g.currency)}.`;
  }
  return "";
}

function SplitTable({
  g,
  d,
  onPart,
}: {
  g: Group;
  d: ExpDraft;
  onPart: (id: string, text: string) => void;
}) {
  const x = shareable(g, d);
  const sh = shareCents(g, x);
  const total = sum(Object.values(sh));
  const left = minor(x.amount, g.currency) - total;
  const fmt = (c: number) => moneyMinor(c, g.currency);
  return (
    <>
      <Hint>
        {d.mode === "even"
          ? "Tick who shares it."
          : d.mode === "shares"
            ? "Give someone 2 shares if they cover two people."
            : "Type each person's amount; they must add up to the bill."}
      </Hint>
      <Rows>
        {g.people.map((p) => {
          const text = d.parts[p.id] ?? "0";
          const c = sh[p.id] ?? 0;
          return (
            <Row key={p.id} label={p.name}>
              <span className="w-24 text-sm tabular-nums opacity-70">{c ? fmt(c) : "—"}</span>
              {d.mode === "even" ? (
                <input
                  type="checkbox"
                  aria-label={p.name}
                  checked={+text > 0}
                  onChange={(event) => onPart(p.id, event.target.checked ? "1" : "0")}
                  className="size-6 accent-[#3291FF]"
                />
              ) : (
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={p.name}
                  aria-invalid={(d.mode === "exact" && calcInvalid(text)) || undefined}
                  placeholder="0"
                  value={text === "0" ? "" : text}
                  onChange={(event) => onPart(p.id, calcClean(event.target.value))}
                  className={`${fieldClass} w-24 text-right tabular-nums`}
                />
              )}
            </Row>
          );
        })}
      </Rows>
      <Hint warn={d.mode === "exact" && !!left}>
        {d.mode === "exact" && left
          ? `${left > 0 ? `${fmt(left)} still to assign` : `${fmt(-left)} too much`} of ${money(x.amount, g.currency)}`
          : `Shares add up to ${fmt(total)}.`}
      </Hint>
    </>
  );
}

export function ExpenseEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "expense-edit" ? n : null));
  const g = ctx.data.groups.find((x) => x.id === value?.group);
  const original = g?.expenses.find((x) => x.id === value?.id);
  const [forNav, setForNav] = useState(value);
  const [draft, setDraft] = useState<ExpDraft | null>(() =>
    g ? expDraft(g, original, ctx.rates) : null,
  );
  const [tried, setTried] = useState(false);
  if (value !== forNav) {
    setForNav(value);
    setDraft(g ? expDraft(g, original, ctx.rates) : null);
    setTried(false);
  }
  const dirty = !!g && JSON.stringify(draft) !== JSON.stringify(expDraft(g, original, ctx.rates));
  const set = (patch: Partial<ExpDraft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const problem = g && draft ? expProblem(g, draft) : "";

  /* Switching keeps who is in; exact starts from the even split of the current amount. */
  const chooseMode = (mode: SplitMode) => {
    if (!g || !draft || mode === draft.mode) return;
    const nums = partNumbers(g, draft);
    const evenSh = shareCents(g, { ...shareable(g, draft), mode: "even" });
    const parts = Object.fromEntries(
      Object.keys(nums).map((id) => {
        const on = (nums[id] ?? 0) > 0;
        if (!on) return [id, "0"];
        return [id, mode === "exact" ? String((evenSh[id] ?? 0) / unitOf(g.currency)) : "1"];
      }),
    );
    set({ mode, parts });
  };

  const save = () => {
    setTried(true);
    if (!g || !draft) return;
    if (problem) throw new Error(problem);
    const m = moneyResult(draft.money, g.currency);
    if (m.problem) throw new Error(m.problem);
    const eid = original?.id ?? uid();
    const parts = Object.fromEntries(
      Object.entries(partNumbers(g, draft)).filter(([, v]) => v > 0),
    );
    ctx.change((s: AppState) => {
      const grp = s.groups.find((x) => x.id === g.id);
      if (!grp) return;
      let rec = grp.expenses.find((x) => x.id === eid);
      if (!rec) {
        rec = { id: eid } as Expense;
        grp.expenses.push(rec);
      }
      Object.assign(rec, {
        title: draft.title.trim(),
        amount: m.amount,
        date: draft.date,
        payer: draft.payer,
        category: draft.category,
        mode: draft.mode,
        parts,
        notes: draft.notes,
      });
      keepOrig(rec, m.orig);
      keepExpr(rec, m.expr);
      grp.updated = today();
      syncExpenseTxn(s, ctx.rates, grp, rec);
    });
    ctx.notify(original ? "Expense saved" : "Expense added");
  };

  const remove = async () => {
    if (!g || !original) return;
    const linked = linkedTxn(ctx.data, { group: g.id, expense: original.id });
    const yes = await ask(
      `Delete “${original.title}” (${money(original.amount, g.currency)})?`,
      `${linked ? "Your share in Transactions goes with it. " : ""}You can’t undo this.`,
      "Delete",
    );
    if (!yes) return;
    ctx.change((s) => removeExpense(s, g.id, original.id));
    ctx.go({ kind: "group", id: g.id });
    ctx.notify("Expense deleted");
  };

  const backToGroup = () => ctx.go(g ? { kind: "group", id: g.id } : null);

  return (
    <Sheet
      open={open && !!g}
      title={original ? "Edit Expense" : "New Expense"}
      dirty={dirty}
      onClose={backToGroup}
      footer={
        <>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassDialogClose variant="solid" value="save" action={save}>
            Save
          </GlassDialogClose>
        </>
      }
    >
      {g && draft && (
        <>
          <input
            aria-label="What was it?"
            placeholder="What was it? (e.g. Dinner)"
            value={draft.title}
            onChange={(event) => set({ title: event.target.value })}
            className={`${fieldClass} h-12 w-full text-[17px] font-semibold`}
          />
          <Rows>
            <MoneyFields
              draft={draft.money}
              cur={g.currency}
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
            <Row label="Paid by">
              <Select
                label="Paid by"
                value={draft.payer}
                onChange={(payer) => set({ payer })}
                options={g.people.map((p) => ({ value: p.id, label: p.name }))}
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
            The split keeps its money in {g.currency}. Your share goes to Transactions under this
            category.
          </Hint>
          <BlockTitle>Split</BlockTitle>
          <Segmented
            label="How to split it"
            value={draft.mode}
            onChange={chooseMode}
            options={MODE_LABELS}
          />
          <SplitTable
            g={g}
            d={draft}
            onPart={(id, text) => set({ parts: { ...draft.parts, [id]: text } })}
          />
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
          {original && <DangerButton onClick={() => void remove()}>Delete Expense</DangerButton>}
        </>
      )}
    </Sheet>
  );
}
