import { useState } from "react";

import { MoneyFields, PaidInRows } from "@/components/money-fields";
import { CategoryRow } from "@/components/pickers";
import { DateRow, Hint, NotesField, SelectRow, TabsRow, TextRow } from "@/components/ui";
import { type Errors, errorsOf, firstError } from "@/lib/errors";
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
import { openSplit, removeExpense, shareCents } from "@/lib/splits";
import { Checkbox, FIELD, FieldError, FormDialog, Row, Rows, confirmDelete } from "@/ui";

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

export function expDraft(g: Group, e: Expense | undefined, rates: Ctx["rates"]): ExpDraft {
  const parts = Object.fromEntries(
    g.people.map((p) => [p.id, e ? String(e.parts[p.id] ?? 0) : "1"]),
  );
  return {
    title: e?.title ?? "",
    date: e?.date ?? today(),
    payer: e?.payer ?? ME,
    category: e?.category ?? "",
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

type Field = "title" | "money" | "date" | "parts";

/* What is wrong with the split of an amount that is itself right. */
function partsProblem(g: Group, d: ExpDraft, amount: number): string {
  if (d.mode === "exact" && Object.values(d.parts).some(calcInvalid)) {
    return "An amount can't be worked out — fix the formula.";
  }
  const sh = shareCents(g, { ...shareable(g, d), amount });
  const got = sum(Object.values(sh));
  if (!Object.keys(sh).length) return "Put at least one person in the split.";
  if (d.mode === "exact" && got !== minor(amount, g.currency)) {
    return `The exact amounts add up to ${moneyMinor(got, g.currency)}, not ${money(amount, g.currency)}.`;
  }
  return "";
}

export function expErrors(g: Group, d: ExpDraft): Errors<Field> {
  const m = moneyResult(d.money, g.currency);
  return errorsOf({
    title: d.title.trim() ? "" : "Say what it was first.",
    money: m.problem,
    date: d.date ? "" : "Pick a date.",
    parts: m.problem ? "" : partsProblem(g, d, m.amount),
  });
}

/** Deletes an expense once confirmed. */
export async function runDeleteExpense(ctx: Ctx, g: Group, e: Expense): Promise<void> {
  const name = `${e.title} (${money(e.amount, g.currency)})`;
  if (!(await confirmDelete({ name, canArchive: false }))) return;
  ctx.change((s) => removeExpense(s, g.id, e.id));
  ctx.notify("Expense deleted");
}

const MODE_HINT: Record<SplitMode, string> = {
  even: "Tick who shares it.",
  shares: "Give someone 2 shares if they cover two people.",
  exact: "Type each person's amount; they must add up to the bill.",
};

type PartProps = {
  mode: SplitMode;
  name: string;
  text: string;
  /** What this person pays, in words. */
  share: string;
  onPart: (text: string) => void;
};

/** One person's part: a tick when the split is even, else a number. */
function PartRow({ mode, name, text, share, onPart }: PartProps) {
  const paid = <span className="shrink-0 text-sm tabular-nums opacity-70">{share}</span>;
  if (mode === "even") {
    return (
      <div className="flex min-h-12 items-center justify-between gap-3 border-b border-black/5 py-1.5 last:border-b-0 dark:border-white/10">
        <Checkbox label={name} checked={+text > 0} onChange={(on) => onPart(on ? "1" : "0")} />
        {paid}
      </div>
    );
  }
  return (
    <Row label={name}>
      {paid}
      <input
        type="text"
        inputMode="decimal"
        aria-label={name}
        aria-invalid={(mode === "exact" && calcInvalid(text)) || undefined}
        placeholder="0"
        value={text === "0" ? "" : text}
        onChange={(event) => onPart(calcClean(event.target.value))}
        className={`${FIELD} w-24 text-right tabular-nums`}
      />
    </Row>
  );
}

type SplitProps = {
  g: Group;
  d: ExpDraft;
  onMode: (mode: SplitMode) => void;
  onPart: (id: string, text: string) => void;
  error: string | undefined;
};

function SplitFields({ g, d, onMode, onPart, error }: SplitProps) {
  const x = shareable(g, d);
  const sh = shareCents(g, x);
  const total = sum(Object.values(sh));
  const left = minor(x.amount, g.currency) - total;
  const fmt = (c: number) => moneyMinor(c, g.currency);
  const off = d.mode === "exact" && !!left;
  return (
    <>
      <div
        role="group"
        aria-label="Split"
        tabIndex={error ? -1 : undefined}
        aria-invalid={error ? true : undefined}
        className="rounded-2xl outline-none aria-invalid:outline-2 aria-invalid:outline-solid aria-invalid:outline-red-500"
      >
        <Rows>
          <TabsRow label="Split" value={d.mode} onChange={onMode} options={MODE_LABELS} />
          {g.people.map((p) => {
            const c = sh[p.id] ?? 0;
            return (
              <PartRow
                key={p.id}
                mode={d.mode}
                name={p.name}
                text={d.parts[p.id] ?? "0"}
                share={c ? fmt(c) : "—"}
                onPart={(text) => onPart(p.id, text)}
              />
            );
          })}
        </Rows>
      </div>
      {error && <FieldError>{error}</FieldError>}
      <Hint warn={off}>
        {MODE_HINT[d.mode]}{" "}
        {off
          ? `${left > 0 ? `${fmt(left)} still to assign` : `${fmt(-left)} too much`} of ${money(x.amount, g.currency)}`
          : `Shares add up to ${fmt(total)}.`}
      </Hint>
    </>
  );
}

/* Switching keeps who is in; exact starts from the even split of the current amount. */
function partsFor(g: Group, d: ExpDraft, mode: SplitMode): Record<string, string> {
  const nums = partNumbers(g, d);
  const even = shareCents(g, { ...shareable(g, d), mode: "even" });
  return Object.fromEntries(
    Object.keys(nums).map((id) => {
      if (!((nums[id] ?? 0) > 0)) return [id, "0"];
      return [id, mode === "exact" ? String((even[id] ?? 0) / unitOf(g.currency)) : "1"];
    }),
  );
}

function saveExpense(s: AppState, g: Group, id: string, d: ExpDraft): void {
  const grp = openSplit(s, g.id);
  const m = moneyResult(d.money, g.currency);
  if (!grp || m.problem) return;
  let rec = grp.expenses.find((x) => x.id === id);
  if (!rec) {
    rec = { id } as Expense;
    grp.expenses.push(rec);
  }
  Object.assign(rec, {
    title: d.title.trim(),
    amount: m.amount,
    date: d.date,
    payer: d.payer,
    category: d.category,
    mode: d.mode,
    parts: Object.fromEntries(Object.entries(partNumbers(g, d)).filter(([, v]) => v > 0)),
    notes: d.notes,
  });
  keepOrig(rec, m.orig);
  keepExpr(rec, m.expr);
  grp.updated = today();
}

type FieldsProps = {
  ctx: Ctx;
  g: Group;
  draft: ExpDraft;
  set: (patch: Partial<ExpDraft>) => void;
  errors: Errors<Field>;
};

/** What has a good default, so most expenses never need it: the day, the currency and notes. */
function MoreFields({ ctx, g, draft, set, errors }: FieldsProps) {
  const own = draft.money.inCur === g.currency;
  const [open, setOpen] = useState(() => !!draft.notes || draft.date !== today());
  if (!open && !errors.date) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-11 rounded-2xl bg-current/5 text-[15px] font-medium text-blue-600 dark:text-blue-400"
      >
        Date, currency and notes
      </button>
    );
  }
  return (
    <>
      <Rows>
        <DateRow value={draft.date} onChange={(date) => set({ date })} error={errors.date} />
        {own && (
          <PaidInRows
            draft={draft.money}
            cur={g.currency}
            rates={ctx.rates}
            onChange={(m) => set({ money: m })}
          />
        )}
      </Rows>
      <NotesField value={draft.notes} onChange={(notes) => set({ notes })} />
    </>
  );
}

function ExpenseFields(props: FieldsProps) {
  const { ctx, g, draft, set, errors } = props;
  return (
    <>
      <Rows>
        <TextRow
          label="What"
          placeholder="Dinner"
          value={draft.title}
          error={errors.title}
          onChange={(title) => set({ title })}
        />
        <MoneyFields
          short
          draft={draft.money}
          cur={g.currency}
          rates={ctx.rates}
          error={errors.money}
          onChange={(m) => set({ money: m })}
        />
        <SelectRow
          label="Paid by"
          value={draft.payer}
          onChange={(payer) => set({ payer })}
          options={g.people.map((p) => ({ value: p.id, label: p.name }))}
          search="Search people…"
        />
        <CategoryRow
          s={ctx.data}
          value={draft.category}
          onChange={(category) => set({ category })}
        />
      </Rows>
      <SplitFields
        g={g}
        d={draft}
        error={errors.parts}
        onMode={(mode) => {
          if (mode !== draft.mode) set({ mode, parts: partsFor(g, draft, mode) });
        }}
        onPart={(id, text) => set({ parts: { ...draft.parts, [id]: text } })}
      />
      <MoreFields {...props} />
    </>
  );
}

/** The form of a split's expense, new or not. */
export function ExpenseEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "expense-edit" ? n : null));
  const g = ctx.data.groups.find((x) => x.id === value?.group);
  const original = g?.expenses.find((x) => x.id === value?.id);
  const fresh = () => (g ? expDraft(g, original, ctx.rates) : null);
  const [forNav, setForNav] = useState(value);
  // the draft as opened: rates arriving later must not make an untouched one dirty
  const [opened, setOpened] = useState(fresh);
  const [draft, setDraft] = useState(opened);
  const [tried, setTried] = useState(false);
  const [round, setRound] = useState(0);
  if (value !== forNav) {
    setForNav(value);
    const next = fresh();
    setOpened(next);
    setDraft(next);
    setTried(false);
    setRound(round + 1);
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(opened);
  const errors = g && draft ? expErrors(g, draft) : {};
  const leave = () => ctx.go(g ? { kind: "group", id: g.id } : null);

  const save = () => {
    setTried(true);
    if (!g || !draft || firstError(errors)) return;
    if (!original || dirty) {
      ctx.change((s) => saveExpense(s, g, original?.id ?? uid(), draft));
      ctx.notify(original ? "Expense saved" : "Expense added");
    }
    leave();
  };

  return (
    <FormDialog
      open={open && !!g}
      title={value?.id ? "Edit expense" : "New expense"}
      dirty={dirty}
      onSave={save}
      onClose={leave}
    >
      {g && draft && (
        <ExpenseFields
          key={round}
          ctx={ctx}
          g={g}
          draft={draft}
          set={(patch) => setDraft((d) => (d ? { ...d, ...patch } : d))}
          errors={tried ? errors : {}}
        />
      )}
    </FormDialog>
  );
}
