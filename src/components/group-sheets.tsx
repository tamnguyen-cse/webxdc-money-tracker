import { useRef, useState } from "react";

import { ask, confirmArchive, confirmDelete } from "@/components/ask";
import { curOptions } from "@/components/money-fields";
import { type MoreAction, RecordPage } from "@/components/record-page";
import { Sheet } from "@/components/sheet";
import { Banner, BlockTitle, Hint, Pill, Row, Rows, Select, fieldClass } from "@/components/ui";
import { origLine } from "@/lib/ledger";
import { type AppState, type Group, ME, type Person, plural, today, uid } from "@/lib/model";
import { CURRENCIES, type Cur, money, moneyMinor } from "@/lib/money";
import { type Ctx, type Nav, useLatest } from "@/lib/nav";
import {
  balances,
  groupSpend,
  groupTxns,
  myLine,
  personName,
  personUsed,
  recordSettle,
  removeGroup,
  removePayment,
  settleUp,
  shareCents,
  syncGroupTxns,
} from "@/lib/splits";
import { GlassButton, GlassDialogClose, TINTED } from "@/ui";

const groupById = (s: AppState, id: string | null) => s.groups.find((g) => g.id === id);

function Balances({ g }: { g: Group }) {
  const net = balances(g);
  return (
    <Rows>
      {g.people.map((p) => {
        const c = net[p.id] ?? 0;
        return (
          <Row key={p.id} label={p.name}>
            <span
              className={`tabular-nums ${c > 0 ? "text-green-700 dark:text-green-400" : c < 0 ? "text-red-600 dark:text-red-400" : "opacity-60"}`}
            >
              {c > 0
                ? `is owed ${moneyMinor(c, g.currency)}`
                : c < 0
                  ? `owes ${moneyMinor(-c, g.currency)}`
                  : "settled up"}
            </span>
          </Row>
        );
      })}
    </Rows>
  );
}

function SettleUp({ g, ctx }: { g: Group; ctx: Ctx }) {
  const plan = settleUp(balances(g));
  if (!plan.length) return <Hint>Everyone is settled up.</Hint>;
  const record = async (i: number) => {
    const s = plan[i];
    if (!s) return;
    const mine = s.from === ME || s.to === ME;
    const yes = await ask(
      `Record that ${personName(g, s.from)} paid ${personName(g, s.to)} ${moneyMinor(s.c, g.currency)}?`,
      mine ? "It is also logged in Transactions as a transfer." : "",
      "Record",
    );
    if (!yes) return;
    ctx.change((state) => recordSettle(state, ctx.rates, g.id, s));
  };
  return (
    <>
      <Rows>
        {plan.map((s, i) => (
          <Row
            key={`${s.from}-${s.to}`}
            label={`${personName(g, s.from)} pays ${personName(g, s.to)}`}
          >
            <span className="tabular-nums">{moneyMinor(s.c, g.currency)}</span>
            {!g.archived && (
              <button
                type="button"
                onClick={() => void record(i)}
                className="h-8 rounded-full bg-current/8 px-3 text-sm font-medium"
              >
                Record
              </button>
            )}
          </Row>
        ))}
      </Rows>
      <Hint>Pay however you usually do, then record it here.</Hint>
    </>
  );
}

function Expenses({ g, ctx }: { g: Group; ctx: Ctx }) {
  if (!g.expenses.length) return <Hint>No expenses yet.</Hint>;
  const list = [...g.expenses].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  return (
    <div className="soft flex flex-col overflow-hidden rounded-2xl bg-current/5">
      {list.map((e) => {
        const mine = shareCents(g, e)[ME] ?? 0;
        return (
          <button
            key={e.id}
            type="button"
            disabled={!!g.archived}
            onClick={() => ctx.go({ kind: "expense-edit", group: g.id, id: e.id })}
            className="flex items-start justify-between gap-3 border-b border-black/5 px-3.5 py-2.5 text-left last:border-b-0 dark:border-white/10"
          >
            <span className="min-w-0">
              <span className="block truncate font-medium">{e.title}</span>
              <span className="block text-sm opacity-60">
                {e.date} · {personName(g, e.payer)} paid ·{" "}
                {mine ? `your share ${moneyMinor(mine, g.currency)}` : "not yours"}
                {e.orig ? ` · ${origLine(e, g.currency)}` : ""}
              </span>
            </span>
            <span className="shrink-0 tabular-nums">{money(e.amount, g.currency)}</span>
          </button>
        );
      })}
    </div>
  );
}

function Payments({ g, ctx }: { g: Group; ctx: Ctx }) {
  if (!g.payments.length) return null;
  const list = [...g.payments].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const remove = async (id: string) => {
    const p = g.payments.find((x) => x.id === id);
    if (!p) return;
    const yes = await ask(
      `Remove the payment ${personName(g, p.from)} → ${personName(g, p.to)} ${money(p.amount, g.currency)}?`,
      "The balances go back to before it. You can’t undo this.",
      "Remove",
    );
    if (yes) ctx.change((s) => removePayment(s, g.id, id));
  };
  return (
    <>
      <BlockTitle>Payments</BlockTitle>
      <Rows>
        {list.map((p) => (
          <Row
            key={p.id}
            label={`${personName(g, p.from)} paid ${personName(g, p.to)} · ${p.date}`}
          >
            <span className="tabular-nums">{money(p.amount, g.currency)}</span>
            {!g.archived && (
              <button
                type="button"
                aria-label="Remove payment"
                onClick={() => void remove(p.id)}
                className="grid size-8 place-items-center rounded-full bg-current/8"
              >
                ✕
              </button>
            )}
          </Row>
        ))}
      </Rows>
    </>
  );
}

/* The page stays under the editors it opens (the split's own, an expense's), so closing one
   lands back on it. */
const groupPageId = (n: Nav): string | null =>
  n?.kind === "group"
    ? n.id
    : n?.kind === "group-edit" && n.fromView
      ? n.id
      : n?.kind === "expense-edit"
        ? n.group
        : null;

/** Confirm deleting a split (and its linked transactions) and remove it from state. */
export async function runDeleteGroup(ctx: Ctx, g: Group, onDone?: () => void): Promise<void> {
  const n = groupTxns(ctx.data, g).length;
  const detail = n ? `Its ${plural(n, "linked transaction")} in Transactions go with it.` : "";
  if (!(await confirmDelete(g.name, detail))) return;
  ctx.change((s) => removeGroup(s, g.id));
  onDone?.();
  ctx.notify("Split deleted");
}

export function GroupView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const g = groupById(ctx.data, groupPageId(nav));
  const close = () => ctx.go(null);

  const archive = async () => {
    if (!g || !(await confirmArchive(g.name))) return;
    ctx.change((s) => {
      const x = groupById(s, g.id);
      if (x) x.archived = today();
    });
    close();
    ctx.notify("Split archived");
  };
  const remove = async () => {
    if (!g) return;
    await runDeleteGroup(ctx, g, close);
  };
  const restore = () => {
    if (!g) return;
    ctx.change((s) => {
      const x = groupById(s, g.id);
      if (x) delete x.archived;
    });
    ctx.notify("Split restored");
  };

  const main = !g ? null : g.archived ? (
    <GlassButton material="tinted" className={TINTED} onClick={restore}>
      Restore
    </GlassButton>
  ) : (
    <GlassButton
      material="tinted"
      className={TINTED}
      onClick={() => ctx.go({ kind: "group-edit", id: g.id, fromView: true })}
    >
      Edit
    </GlassButton>
  );
  const more: MoreAction[] = !g
    ? []
    : g.archived
      ? [{ label: "Delete Forever", run: () => void remove(), destructive: true }]
      : [
          { label: "Archive", run: () => void archive() },
          { label: "Delete", run: () => void remove(), destructive: true },
        ];

  return (
    <RecordPage
      open={!!g}
      crumb="Splits"
      title={g?.name ?? ""}
      main={main}
      more={more}
      onClose={close}
    >
      {g && (
        <>
          {g.archived && (
            <Banner>
              <Pill text={`Archived ${g.archived}`} colour="gray" /> Hidden from the list. Restore
              it to add to it.
            </Banner>
          )}
          <Rows>
            <Row label="You">
              <b>{myLine(g)}</b>
            </Row>
            <Row label="People">
              {g.people.map((p) => (
                <Pill key={p.id} text={p.name} colour={p.id === ME ? "blue" : "gray"} />
              ))}
            </Row>
            <Row label="Spent">
              {moneyMinor(groupSpend(g), g.currency)} · {plural(g.expenses.length, "expense")}
            </Row>
            <Row label="Currency">
              {g.currency} · {CURRENCIES[g.currency]}
            </Row>
            <Row label="Updated">{g.updated}</Row>
          </Rows>
          <BlockTitle>Balances</BlockTitle>
          <Balances g={g} />
          <BlockTitle>Settle up</BlockTitle>
          <SettleUp g={g} ctx={ctx} />
          <BlockTitle>Expenses</BlockTitle>
          {!g.archived && (
            <button
              type="button"
              onClick={() => ctx.go({ kind: "expense-edit", group: g.id, id: null })}
              className="soft h-11 rounded-2xl bg-current/5 text-[15px] font-medium text-blue-600 dark:text-blue-400"
            >
              Add Expense
            </button>
          )}
          <Expenses g={g} ctx={ctx} />
          <Payments g={g} ctx={ctx} />
          {g.notes && (
            <>
              <BlockTitle>Notes</BlockTitle>
              <p className="px-1 whitespace-pre-line">{g.notes}</p>
            </>
          )}
        </>
      )}
    </RecordPage>
  );
}

type GroupDraft = { name: string; notes: string; currency: Cur; people: Person[] };

function groupDraft(state: AppState, g: Group | undefined): GroupDraft {
  return g
    ? {
        name: g.name,
        notes: g.notes || "",
        currency: g.currency,
        people: structuredClone(g.people),
      }
    : { name: "", notes: "", currency: state.settings.currency, people: [{ id: ME, name: "You" }] };
}

function groupProblem(d: GroupDraft): string {
  if (!d.name.trim()) return "Give the split a name first.";
  if (d.people.some((p) => !p.name.trim())) return "Every person needs a name.";
  if (d.people.length < 2) return "A split needs at least one other person.";
  return "";
}

export function GroupEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "group-edit" ? n : null));
  const [forNav, setForNav] = useState(value);
  const [draft, setDraft] = useState(() =>
    groupDraft(ctx.data, groupById(ctx.data, value?.id ?? null)),
  );
  const [newPerson, setNewPerson] = useState("");
  const [tried, setTried] = useState(false);
  if (value !== forNav) {
    setForNav(value);
    setDraft(groupDraft(ctx.data, groupById(ctx.data, value?.id ?? null)));
    setNewPerson("");
    setTried(false);
  }
  const id = value?.id ?? null;
  const original = groupById(ctx.data, id);
  const dirty = JSON.stringify(draft) !== JSON.stringify(groupDraft(ctx.data, original));
  const locked = !!original && (original.expenses.length > 0 || original.payments.length > 0);
  const problem = groupProblem(draft);
  const set = (patch: Partial<GroupDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const savedId = useRef<string | null>(null);

  const save = () => {
    setTried(true);
    if (problem) throw new Error(problem);
    const gid = id ?? uid();
    ctx.change((s) => {
      let g = groupById(s, gid);
      if (!g) {
        g = { id: gid, expenses: [], payments: [] } as unknown as Group;
        s.groups.push(g);
      }
      Object.assign(g, {
        name: draft.name.trim(),
        notes: draft.notes,
        currency: draft.currency,
        people: draft.people.map((p) => ({ id: p.id, name: p.name.trim() })),
        updated: today(),
      });
      syncGroupTxns(s, ctx.rates, g);
    });
    savedId.current = gid;
    ctx.notify(id ? "Split saved" : "Split added");
  };

  const onClose = (v: string) => {
    // a new split opens on its page, ready for expenses
    if (v === "save" && !id && savedId.current)
      return ctx.go({ kind: "group", id: savedId.current });
    if (value?.fromView && original) return ctx.go({ kind: "group", id: original.id });
    ctx.go(null);
  };

  const addPerson = () => {
    const name = newPerson.trim();
    if (!name) return;
    set({ people: [...draft.people, { id: uid(), name }] });
    setNewPerson("");
  };

  return (
    <Sheet
      open={open}
      title={id ? "Edit Split" : "New Split"}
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
        aria-label="Name of the split"
        placeholder="Name this split (a trip, the flat…)"
        value={draft.name}
        onChange={(event) => set({ name: event.target.value })}
        className={`${fieldClass} h-12 w-full text-[17px] font-semibold`}
      />
      <Rows>
        <Row label="Currency">
          <Select
            label="Currency of this split"
            value={draft.currency}
            disabled={locked}
            onChange={(v) => set({ currency: v as Cur })}
            options={curOptions}
            className="w-44"
          />
        </Row>
      </Rows>
      <Hint>
        {locked
          ? "Fixed once the split has expenses or payments — its amounts are kept in it."
          : "Balances and settle-up are in this currency. An expense paid in another one is converted."}
      </Hint>
      <BlockTitle>People</BlockTitle>
      <Rows>
        {draft.people.map((p, i) => (
          <div
            key={p.id}
            className="flex min-h-12 items-center gap-2 border-b border-black/5 py-1.5 last:border-b-0 dark:border-white/10"
          >
            <input
              aria-label="Name"
              maxLength={40}
              value={p.name}
              onChange={(event) =>
                set({
                  people: draft.people.map((x, j) =>
                    j === i ? { ...x, name: event.target.value } : x,
                  ),
                })
              }
              className={`${fieldClass} flex-1`}
            />
            {p.id === ME ? (
              <span className="w-10 text-center text-sm opacity-60">you</span>
            ) : (
              <button
                type="button"
                aria-label={`Remove ${p.name}`}
                disabled={personUsed(original, p.id)}
                onClick={() => set({ people: draft.people.filter((x) => x.id !== p.id) })}
                className="grid size-10 place-items-center rounded-full bg-current/8 disabled:opacity-30"
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </Rows>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          addPerson();
        }}
      >
        <input
          aria-label="Add a person"
          placeholder="Add a person"
          maxLength={40}
          value={newPerson}
          onChange={(event) => setNewPerson(event.target.value)}
          className={`${fieldClass} flex-1`}
        />
        <button type="submit" className="h-10 rounded-xl bg-current/8 px-4 font-medium">
          Add
        </button>
      </form>
      <Hint>Someone with expenses or payments can be renamed, not removed.</Hint>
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
