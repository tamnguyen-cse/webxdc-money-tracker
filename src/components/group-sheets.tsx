import { useState } from "react";

import { runDeleteExpense } from "@/components/expense-sheet";
import { CurrencyRow } from "@/components/money-fields";
import { SEARCH_ACCOUNTS, accountOptions } from "@/components/pickers";
import {
  Banner,
  EntryList,
  Hint,
  MainButton,
  NotesBlock,
  NotesField,
  RemoveButton,
  SelectRow,
} from "@/components/ui";
import { accountName } from "@/lib/accounts";
import { completeProblem } from "@/lib/covering";
import { type Errors, errorsOf, firstError } from "@/lib/errors";
import { origLine } from "@/lib/ledger";
import {
  type AppState,
  type Group,
  ME,
  type Payment,
  type Person,
  plural,
  today,
  uid,
} from "@/lib/model";
import { type Cur, curLabel, money, moneyMinor } from "@/lib/money";
import type { Ctx, Nav } from "@/lib/nav";
import {
  allSettled,
  balances,
  chooseCover,
  groupSpend,
  myLine,
  openSplit,
  personName,
  personUsed,
  recordSettle,
  removeGroup,
  removePayment,
  settleUp,
  shareCents,
} from "@/lib/splits";
import {
  BlockTitle,
  EditorPage,
  FIELD,
  FieldError,
  GlassButton,
  type PageAction,
  Pill,
  RecordPage,
  Row,
  Rows,
  TINTED,
  TitleField,
  ask,
  confirmDelete,
  tell,
} from "@/ui";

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
  if (!plan.length) {
    if (!allSettled(g)) {
      return <Hint warn>The shares don’t add up to the expenses. Check the expenses.</Hint>;
    }
    return (
      <Hint>
        {g.completed
          ? "Everyone is settled up."
          : "Everyone is settled up. When nothing more is coming, choose Complete from the ⋯ menu."}
      </Hint>
    );
  }
  const record = async (i: number) => {
    const s = plan[i];
    if (!s) return;
    const yes = await ask(
      `Record that ${personName(g, s.from)} paid ${personName(g, s.to)} ${moneyMinor(s.c, g.currency)}?`,
      "",
      "Record",
    );
    if (!yes) return;
    ctx.change((state) => recordSettle(state, g.id, s));
    ctx.notify("Payment recorded");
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
            {!g.completed && (
              <GlassButton material="tinted" className={TINTED} onClick={() => void record(i)}>
                Record
              </GlassButton>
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
  const items = list.map((e) => {
    const mine = shareCents(g, e)[ME] ?? 0;
    const share = mine ? `your share ${moneyMinor(mine, g.currency)}` : "not yours";
    const orig = e.orig ? origLine(e, g.currency) : "";
    const parts = [e.date, `${personName(g, e.payer)} paid`, share, orig];
    return {
      key: e.id,
      title: e.title,
      detail: parts.filter(Boolean).join(" · "),
      amount: money(e.amount, g.currency),
      onOpen: g.completed
        ? undefined
        : () => ctx.go({ kind: "expense-edit", group: g.id, id: e.id }),
      onDelete: g.completed ? undefined : () => void runDeleteExpense(ctx, g, e),
    };
  });
  return <EntryList items={items} />;
}

function Payments({ g, ctx }: { g: Group; ctx: Ctx }) {
  if (!g.payments.length) return null;
  const list = [...g.payments].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const remove = async (p: Payment) => {
    const amount = money(p.amount, g.currency);
    const sure = await confirmDelete({
      name: `${personName(g, p.from)} paid ${personName(g, p.to)} ${amount}`,
      canArchive: false,
      detail: "The balances go back to before it.",
    });
    if (!sure) return;
    ctx.change((s) => removePayment(s, g.id, p.id));
    ctx.notify("Payment deleted");
  };
  const items = list.map((p) => ({
    key: p.id,
    title: `${personName(g, p.from)} paid ${personName(g, p.to)}`,
    detail: p.date,
    amount: money(p.amount, g.currency),
    onDelete: g.completed ? undefined : () => void remove(p),
  }));
  return (
    <>
      <BlockTitle>Payments</BlockTitle>
      <EntryList items={items} />
    </>
  );
}

/* The page stays under what it opens (the split's editor, an expense's, the Complete pane), so
   closing one lands back on it. */
const groupPageId = (n: Nav): string | null =>
  n?.kind === "group" || n?.kind === "group-complete"
    ? n.id
    : n?.kind === "group-edit" && n.fromView
      ? n.id
      : n?.kind === "expense-edit"
        ? n.group
        : null;

/** Deletes a split once confirmed; `onDone` runs after it is gone. */
export async function runDeleteGroup(ctx: Ctx, g: Group, onDone?: () => void): Promise<void> {
  const kept = !!g.completed && ctx.data.moves.some((m) => m.split === g.id);
  const sure = await confirmDelete({
    name: g.name,
    canArchive: false,
    ...(kept ? { detail: "Its transaction stays in All transactions." } : {}),
  });
  if (!sure) return;
  onDone?.();
  ctx.change((s) => removeGroup(s, g.id));
  ctx.notify("Split deleted");
}

/** A split's own entries of its ⋯ menu: a completed one can only be deleted. */
export const groupActions = (g: Group, complete: () => void): PageAction[] =>
  g.completed ? [] : [{ label: "Complete", run: complete }];

/* A completed split's transaction can be moved to another account, so that one is the truth. */
export const coveredBy = (data: AppState, g: Group): string | undefined =>
  data.moves.find((m) => m.split === g.id)?.from ?? g.account;

/* The wallet or fund that covers it: chosen at once while in progress, then its transaction's. */
function CoveredBy({ g, ctx }: { g: Group; ctx: Ctx }) {
  if (g.completed) {
    const id = coveredBy(ctx.data, g);
    return id ? <Row label="Covered by">{accountName(ctx.data, id)}</Row> : null;
  }
  return (
    <SelectRow
      label="Covered by"
      value={g.account ?? ""}
      onChange={(id) => ctx.change((s) => chooseCover(s, g.id, id))}
      options={accountOptions(ctx.data, g.account ?? "", "None")}
      search={SEARCH_ACCOUNTS}
    />
  );
}

function Summary({ g, ctx }: { g: Group; ctx: Ctx }) {
  return (
    <>
      <Rows>
        <Row label="You">
          <b>{myLine(g)}</b>
        </Row>
        <CoveredBy g={g} ctx={ctx} />
        <Row label="People">
          {g.people.map((p) => (
            <Pill key={p.id} colour={p.id === ME ? "blue" : "gray"}>
              {p.name}
            </Pill>
          ))}
        </Row>
        <Row label="Spent">
          {moneyMinor(groupSpend(g), g.currency)} · {plural(g.expenses.length, "expense")}
        </Row>
        <Row label="Currency">{curLabel(g.currency)}</Row>
        <Row label="Updated">{g.updated}</Row>
      </Rows>
      {!g.completed && (
        <Hint>
          Your share is spent from this account when you complete the split. Until then the account
          shows an estimate.
        </Hint>
      )}
    </>
  );
}

export function GroupView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const g = groupById(ctx.data, groupPageId(nav));
  if (!g) return null;
  const close = () => ctx.go(null);
  const complete = () => {
    const problem = completeProblem(ctx.data, g);
    if (problem) return void tell(`“${g.name}” can’t be completed yet`, problem);
    ctx.go({ kind: "group-complete", id: g.id });
  };
  const edit = () => ctx.go({ kind: "group-edit", id: g.id, fromView: true });
  return (
    <RecordPage
      crumb={g.completed ? "Splits / Completed" : "Splits"}
      title={g.name}
      {...(g.completed ? {} : { onEdit: edit })}
      actions={groupActions(g, complete)}
      onDelete={() => void runDeleteGroup(ctx, g, close)}
      onClose={close}
    >
      {g.completed && (
        <Banner>
          <Pill colour="gray">Completed {g.completed}</Pill> It can’t be changed or reopened.
        </Banner>
      )}
      <Summary g={g} ctx={ctx} />
      {!g.completed && (
        <MainButton onClick={() => ctx.go({ kind: "expense-edit", group: g.id, id: null })}>
          Add expense
        </MainButton>
      )}
      <BlockTitle>Balances</BlockTitle>
      <Balances g={g} />
      <BlockTitle>Settle up</BlockTitle>
      <SettleUp g={g} ctx={ctx} />
      <BlockTitle>Expenses</BlockTitle>
      <Expenses g={g} ctx={ctx} />
      <Payments g={g} ctx={ctx} />
      <NotesBlock text={g.notes} />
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

/** The people of the draft with a name still in the Add field, so Save never drops it. */
const withTyped = (people: Person[], typed: string): Person[] =>
  typed.trim() ? [...people, { id: uid(), name: typed.trim() }] : people;

function groupErrors(d: GroupDraft, typed: string): Errors<"name" | "people"> {
  const people = withTyped(d.people, typed);
  const alone = people.length < 2 ? "A split needs at least one other person." : "";
  return errorsOf({
    name: d.name.trim() ? "" : "Give the split a name first.",
    people: people.some((p) => !p.name.trim()) ? "Every person needs a name." : alone,
  });
}

function saveGroup(s: AppState, id: string, d: GroupDraft): void {
  let g = openSplit(s, id);
  if (!g) {
    // completed since the editor opened: it is read-only
    if (groupById(s, id)) return;
    g = { id, expenses: [], payments: [] } as unknown as Group;
    s.groups.push(g);
  }
  Object.assign(g, {
    name: d.name.trim(),
    notes: d.notes,
    currency: d.currency,
    people: d.people.map((p) => ({ id: p.id, name: p.name.trim() })),
    updated: today(),
  });
}

type PeopleProps = {
  people: Person[];
  /** The split being edited: someone in its expenses or payments stays. */
  original: Group | undefined;
  onChange: (people: Person[]) => void;
  /** The Add field's text. */
  typed: string;
  onTyped: (text: string) => void;
  error: string | undefined;
};

function PeopleFields({ people, original, onChange, typed, onTyped, error }: PeopleProps) {
  const rename = (id: string, name: string) =>
    onChange(people.map((x) => (x.id === id ? { ...x, name } : x)));
  return (
    <>
      <BlockTitle>People</BlockTitle>
      <Rows>
        {people.map((p) => (
          <div
            key={p.id}
            className="flex min-h-12 items-center gap-2 border-b border-black/5 py-1.5 last:border-b-0 dark:border-white/10"
          >
            <input
              aria-label="Name"
              aria-invalid={(error && !p.name.trim()) || undefined}
              maxLength={40}
              value={p.name}
              onChange={(event) => rename(p.id, event.target.value)}
              className={`${FIELD} flex-1`}
            />
            {p.id === ME ? (
              <span className="w-10 text-center text-sm opacity-60">you</span>
            ) : (
              <RemoveButton
                label={`Remove ${p.name}`}
                disabled={personUsed(original, p.id)}
                onClick={() => onChange(people.filter((x) => x.id !== p.id))}
              />
            )}
          </div>
        ))}
        <form
          className="flex min-h-12 items-center gap-2 py-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            onChange(withTyped(people, typed));
            onTyped("");
          }}
        >
          <input
            aria-label="Add a person"
            aria-invalid={(error && people.every((p) => p.name.trim())) || undefined}
            placeholder="Name of a person"
            maxLength={40}
            value={typed}
            onChange={(event) => onTyped(event.target.value)}
            className={`${FIELD} flex-1`}
          />
          <button
            type="submit"
            className="h-10 shrink-0 rounded-xl px-2 text-[15px] font-medium whitespace-nowrap text-blue-600 dark:text-blue-400"
          >
            + Add person
          </button>
        </form>
      </Rows>
      {error && <FieldError>{error}</FieldError>}
      <Hint>Someone with expenses or payments can be renamed, not removed.</Hint>
    </>
  );
}

type EditNav = Extract<Nav, { kind: "group-edit" }>;

function GroupEditorPage({ ctx, nav }: { ctx: Ctx; nav: EditNav }) {
  const { id } = nav;
  const original = groupById(ctx.data, id);
  const [opened] = useState(() => groupDraft(ctx.data, original));
  const [draft, setDraft] = useState(opened);
  const [typed, setTyped] = useState("");
  const [tried, setTried] = useState(false);
  const dirty = !!typed.trim() || JSON.stringify(draft) !== JSON.stringify(opened);
  const locked = !!original && (original.expenses.length > 0 || original.payments.length > 0);
  const errors = groupErrors(draft, typed);
  const shown = tried ? errors : {};
  const set = (patch: Partial<GroupDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const leave = () => ctx.go(nav.fromView && original ? { kind: "group", id: original.id } : null);

  const save = () => {
    setTried(true);
    if (firstError(errors)) return;
    if (!id || dirty) {
      const people = withTyped(draft.people, typed);
      ctx.change((s) => saveGroup(s, id ?? uid(), { ...draft, people }));
      ctx.notify(id ? "Split saved" : "Split added");
    }
    leave();
  };

  return (
    <EditorPage
      crumb={id ? "Splits / Edit" : "Splits / New"}
      dirty={dirty}
      onSave={save}
      onClose={leave}
    >
      <TitleField
        value={draft.name}
        placeholder="New split"
        error={shown.name}
        onChange={(name) => set({ name })}
      />
      <Rows>
        <CurrencyRow
          value={draft.currency}
          locked={locked}
          onChange={(currency) => set({ currency })}
        />
      </Rows>
      <Hint>
        {locked
          ? "Fixed once the split has expenses or payments: its amounts are kept in it."
          : "Balances and settle-up are in this currency. An expense paid in another one is converted."}
      </Hint>
      <PeopleFields
        people={draft.people}
        original={original}
        onChange={(people) => set({ people })}
        typed={typed}
        onTyped={setTyped}
        error={shown.people}
      />
      <NotesField value={draft.notes} onChange={(notes) => set({ notes })} />
    </EditorPage>
  );
}

/** The editor page of a split, new or not. */
export function GroupEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  return nav?.kind === "group-edit" ? <GroupEditorPage ctx={ctx} nav={nav} /> : null;
}
