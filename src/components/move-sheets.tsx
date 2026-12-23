import { useState } from "react";

import { confirmDelete } from "@/components/ask";
import { CrossField } from "@/components/cross-field";
import { MoneyFields } from "@/components/money-fields";
import { MOVE_TONE } from "@/components/move-row";
import { accountOptions, categoryOptions } from "@/components/pickers";
import { RecordPage } from "@/components/record-page";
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
import { accountById, accountName, isEveryday, sideMinor } from "@/lib/accounts";
import { dealIdOf } from "@/lib/deals";
import { UNCATEGORISED, moveSigned, moveTitle, moveType, origLine } from "@/lib/ledger";
import { type AppState, type Move, colourIn, uid } from "@/lib/model";
import { moneyMinor } from "@/lib/money";
import {
  type MoveDraft,
  amountCur,
  arrivingCur,
  draftMove,
  moveDraftOf,
  moveDraftProblem,
  newMoveDraft,
  patchDraft,
} from "@/lib/move-draft";
import { type Ctx, type Nav, useLatest } from "@/lib/nav";
import { GlassButton, GlassDialogClose, TINTED } from "@/ui";

const TYPE_LABEL: Record<Move["kind"], string> = {
  spend: "Spending",
  income: "Income",
  move: "Move",
  adjust: "Balance correction",
  lend: "Loan entry",
  repay: "Loan entry",
  charge: "Loan entry",
};

const TYPES = [
  { value: "spend", label: "Spending" },
  { value: "income", label: "Income" },
  { value: "move", label: "Move" },
] as const;

const moveById = (s: AppState, id: string | null | undefined) => s.moves.find((m) => m.id === id);

const isEditable = (m: Move) => m.kind === "spend" || m.kind === "income" || m.kind === "move";

/* The page stays under its editor, so Save or Cancel lands back on it. */
const pageNav = (n: Nav) =>
  n?.kind === "move" || (n?.kind === "move-edit" && n.fromView) ? n : null;

/* A deal's side of a deal's move, else the move's first account: what `orig` describes. */
const origCur = (s: AppState, m: Move) =>
  accountById(s, dealIdOf(s, m) || (m.from ?? m.to))?.currency ?? s.settings.currency;

/** Which balances a delete changes, or "" when it touches no current or fund. */
function balanceNote(s: AppState, m: Move): string {
  const names = [m.from, m.to].flatMap((id) => {
    const a = accountById(s, id);
    return a && isEveryday(a) ? [a.name] : [];
  });
  if (!names.length) return "";
  const many = names.length > 1;
  return `The balance${many ? "s" : ""} of ${names.join(" and ")} change${many ? "" : "s"}.`;
}

/* The page's one action in sight and its menu. A deal owns its moves, and an entry whose deal
   has not arrived is left alone; a balance correction can only be deleted. */
function pageActions(ctx: Ctx, m: Move, account: string | undefined, remove: () => void) {
  const deal = dealIdOf(ctx.data, m);
  if (!deal && !isEditable(m) && m.kind !== "adjust") return { main: null, more: [] };
  const button = (label: string, to: Nav) => (
    <GlassButton material="tinted" className={TINTED} onClick={() => ctx.go(to)}>
      {label}
    </GlassButton>
  );
  if (deal) return { main: button("Open Loan", { kind: "loan", id: deal }), more: [] };
  const edit: Nav = { kind: "move-edit", id: m.id, fromView: true, account };
  return {
    main: isEditable(m) ? button("Edit", edit) : null,
    more: [{ label: "Delete", run: remove, destructive: true }],
  };
}

function CategoryRow({ s, m }: { s: AppState; m: Move }) {
  if (m.kind !== "spend" && m.kind !== "income") return null;
  const name = m.category || UNCATEGORISED;
  return (
    <Row label="Category">
      <Pill text={name} colour={colourIn(s, "categories", name)} />
    </Row>
  );
}

function ArrivesRow({ s, m }: { s: AppState; m: Move }) {
  const to = accountById(s, m.to);
  if (m.toAmount === undefined || !to) return null;
  return (
    <Row label="Arrives">
      <span className="tabular-nums">{moneyMinor(sideMinor(s, m, "to"), to.currency)}</span>
    </Row>
  );
}

function MoveDetails({ s, m, account }: { s: AppState; m: Move; account?: string }) {
  return (
    <>
      {dealIdOf(s, m) && <Banner>From a loan. Change it there and this follows.</Banner>}
      <Rows>
        <Row label="Amount">
          <b className={`text-lg tabular-nums ${MOVE_TONE[moveType(s, m)]}`}>
            {moveSigned(s, m, account)}
          </b>
        </Row>
        <ArrivesRow s={s} m={m} />
        {m.orig && (
          <Row label="As entered">
            <span className="text-sm">{origLine(m, origCur(s, m))}</span>
          </Row>
        )}
        <Row label="Type">{TYPE_LABEL[m.kind]}</Row>
        <Row label="Date">{m.date || "no date"}</Row>
        <CategoryRow s={s} m={m} />
        {m.from && <Row label="From">{accountName(s, m.from)}</Row>}
        {m.to && <Row label="To">{accountName(s, m.to)}</Row>}
        <Row label="Updated">{m.updated}</Row>
      </Rows>
      {m.notes && (
        <>
          <BlockTitle>Notes</BlockTitle>
          <p className="px-1 whitespace-pre-line">{m.notes}</p>
        </>
      )}
    </>
  );
}

export function MoveView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const page = pageNav(nav);
  const m = moveById(ctx.data, page?.id);
  const account = page?.account;
  const close = () => ctx.go(account ? { kind: "account", id: account } : null);
  const title = m ? moveTitle(ctx.data, m) || "Transaction" : "";

  const remove = async () => {
    if (!m || !(await confirmDelete(title, balanceNote(ctx.data, m)))) return;
    ctx.change((s) => {
      s.moves = s.moves.filter((x) => x.id !== m.id);
    });
    close();
    ctx.notify("Transaction deleted");
  };
  const actions = m ? pageActions(ctx, m, account, () => void remove()) : null;

  return (
    <RecordPage
      open={!!m}
      crumb={account ? accountName(ctx.data, account) : "Daily"}
      title={title}
      main={actions?.main}
      more={actions?.more}
      onClose={close}
    >
      {m && <MoveDetails s={ctx.data} m={m} account={account} />}
    </RecordPage>
  );
}

type Patch = (patch: Partial<MoveDraft>) => void;
type FieldsProps = { ctx: Ctx; draft: MoveDraft; set: Patch };

type AccountSelectProps = {
  s: AppState;
  label: string;
  value: string;
  onChange: (id: string) => void;
};

function AccountSelect({ s, label, value, onChange }: AccountSelectProps) {
  return (
    <Row label={label}>
      <Select label={label} value={value} onChange={onChange} options={accountOptions(s, value)} />
    </Row>
  );
}
function AccountRows({ ctx, draft, set }: FieldsProps) {
  const s = ctx.data;
  const arrives = arrivingCur(s, draft);
  if (draft.kind !== "move") {
    const side = draft.kind === "spend" ? "from" : "to";
    return (
      <AccountSelect
        s={s}
        label="Account"
        value={draft[side]}
        onChange={(v) => set({ [side]: v })}
      />
    );
  }
  return (
    <>
      <AccountSelect s={s} label="From" value={draft.from} onChange={(from) => set({ from })} />
      <AccountSelect s={s} label="To" value={draft.to} onChange={(to) => set({ to })} />
      {arrives && (
        <CrossField
          label="Arrives"
          cur={arrives}
          value={draft.arrives}
          onChange={(text) => set({ arrives: text, arrivesSet: true })}
        />
      )}
    </>
  );
}

function MoveFields({ ctx, draft, set }: FieldsProps) {
  const s = ctx.data;
  const moving = draft.kind === "move";
  const account = accountById(s, draft.kind === "income" ? draft.to : draft.from);
  return (
    <>
      <input
        aria-label="What was it?"
        placeholder={moving ? "What was it? (optional)" : "What was it? (payee or description)"}
        value={draft.name}
        onChange={(event) => set({ name: event.target.value })}
        className={`${fieldClass} h-12 w-full text-[17px] font-semibold`}
      />
      <Segmented
        label="Type"
        value={draft.kind}
        onChange={(kind) => set({ kind })}
        options={TYPES}
      />
      <Rows>
        <MoneyFields
          draft={draft.money}
          cur={amountCur(s, draft)}
          rates={ctx.rates}
          onChange={(money) => set({ money })}
        />
        <AccountRows ctx={ctx} draft={draft} set={set} />
        <Row label="Date">
          <input
            type="date"
            aria-label="Date"
            value={draft.date}
            onChange={(event) => set({ date: event.target.value })}
            className={fieldClass}
          />
        </Row>
        {!moving && (
          <Row label="Category">
            <Select
              label="Category"
              value={draft.category}
              onChange={(category) => set({ category })}
              options={categoryOptions(s, draft.category)}
            />
          </Row>
        )}
      </Rows>
      <Hint>
        Kept in {amountCur(s, draft)}
        {account ? `, the currency of ${account.name}` : ", the main currency"}.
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
    </>
  );
}

type EditNav = Extract<Nav, { kind: "move-edit" }>;

function startDraft(ctx: Ctx, nav: EditNav | null): MoveDraft {
  const m = moveById(ctx.data, nav?.id);
  return m ? moveDraftOf(ctx.data, m, ctx.rates) : newMoveDraft(ctx.data, nav?.preset, ctx.rates);
}

/* The draft starts again each time the editor is opened. */
function useMoveDraft(ctx: Ctx, value: EditNav | null) {
  const [forNav, setForNav] = useState(value);
  const [draft, setDraft] = useState(() => startDraft(ctx, value));
  const [tried, setTried] = useState(false);
  if (value !== forNav) {
    setForNav(value);
    setDraft(startDraft(ctx, value));
    setTried(false);
  }
  const set: Patch = (patch) => setDraft((d) => patchDraft(ctx.data, d, patch, ctx.rates));
  const dirty = JSON.stringify(draft) !== JSON.stringify(startDraft(ctx, value));
  return { draft, set, dirty, tried, setTried };
}

export function MoveEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "move-edit" ? n : null));
  const { draft, set, dirty, tried, setTried } = useMoveDraft(ctx, value);
  const id = value?.id ?? null;
  const problem = moveDraftProblem(ctx.data, draft);

  const save = () => {
    setTried(true);
    if (problem) throw new Error(problem);
    if (id && !dirty) return;
    const next = draftMove(ctx.data, draft, id ?? uid());
    ctx.change((s) => {
      const at = s.moves.findIndex((m) => m.id === next.id);
      if (at < 0) s.moves.push(next);
      else s.moves[at] = next;
    });
    ctx.notify(id ? "Transaction saved" : "Transaction added");
  };

  const onClose = () => {
    const account = value?.account;
    const page = value?.fromView ? moveById(ctx.data, id) : undefined;
    if (page) ctx.go({ kind: "move", id: page.id, account });
    else ctx.go(account ? { kind: "account", id: account } : null);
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
      <MoveFields ctx={ctx} draft={draft} set={set} />
      {tried && problem && (
        <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
          {problem}
        </p>
      )}
    </Sheet>
  );
}
