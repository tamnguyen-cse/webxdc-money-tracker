import { useRef, useState } from "react";

import { ask, confirmDelete } from "@/components/ask";
import { GlassDialogClose } from "@/components/liquid-glass/glass-dialog";
import { curOptions } from "@/components/money-fields";
import { Sheet } from "@/components/sheet";
import {
  Banner,
  BlockTitle,
  DangerButton,
  Hint,
  Pill,
  Row,
  Rows,
  Select,
  fieldClass,
} from "@/components/ui";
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
    <div className="flex flex-col overflow-hidden rounded-2xl bg-current/5">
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

export function GroupView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "group" ? n : null));
  const g = value ? groupById(ctx.data, value.id) : undefined;

  const remove = async () => {
    if (!g) return;
    const n = groupTxns(ctx.data, g).length;
    const detail = n ? `Its ${plural(n, "linked transaction")} in Transactions go with it.` : "";
    const pick = await confirmDelete(g.name, !!g.archived, detail);
    if (!pick) return;
    ctx.change((s) => {
      if (pick === "delete") return removeGroup(s, g.id);
      const x = groupById(s, g.id);
      if (x) x.archived = today();
    });
    ctx.go(null);
    ctx.notify(pick === "archive" ? "Split archived" : "Split deleted");
  };

  const onClose = (v: string) => {
    if (!g) return ctx.go(null);
    if (v === "edit") return ctx.go({ kind: "group-edit", id: g.id, fromView: true });
    if (v === "expense") return ctx.go({ kind: "expense-edit", group: g.id, id: null });
    if (v === "restore") {
      ctx.change((s) => {
        const x = groupById(s, g.id);
        if (x) delete x.archived;
      });
      ctx.notify("Split restored");
    }
    ctx.go(null);
  };

  const footer = (
    <>
      <GlassDialogClose>Close</GlassDialogClose>
      {g?.archived ? (
        <GlassDialogClose variant="solid" value="restore">
          Restore
        </GlassDialogClose>
      ) : (
        <>
          <GlassDialogClose value="edit">Edit</GlassDialogClose>
          <GlassDialogClose variant="solid" value="expense">
            Add Expense
          </GlassDialogClose>
        </>
      )}
    </>
  );

  return (
    <Sheet open={open && !!g} title={g?.name ?? ""} onClose={onClose} footer={footer}>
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
          <Expenses g={g} ctx={ctx} />
          <Payments g={g} ctx={ctx} />
          {g.notes && (
            <>
              <BlockTitle>Notes</BlockTitle>
              <p className="px-1 whitespace-pre-line">{g.notes}</p>
            </>
          )}
          <DangerButton onClick={() => void remove()}>
            {g.archived ? "Delete Forever" : "Delete Split"}
          </DangerButton>
        </>
      )}
    </Sheet>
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
