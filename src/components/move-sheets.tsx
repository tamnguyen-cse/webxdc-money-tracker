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
import { UNCATEGORISED, moveSigned, moveTitle, moveOrigLine, moveType } from "@/lib/ledger";
import {
  type AppState,
  type DealType,
  type Move,
  type SharePart,
  colourIn,
  uid,
} from "@/lib/model";
import { type Cur, money, moneyMinor } from "@/lib/money";
import {
  type MoveDraft,
  amountCur,
  arrivingCur,
  draftMove,
  hasUnarrived,
  isEditable,
  moveDraftOf,
  moveDraftProblem,
  newMoveDraft,
  patchDraft,
} from "@/lib/move-draft";
import { typedAmount } from "@/lib/money-draft";
import { type Ctx, type Nav, fromAccount, useLatest } from "@/lib/nav";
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

const DEAL_WORDS: Record<DealType, string> = {
  loan: "Loan",
  debt: "Debt",
  investment: "Investment",
};

/** What a deal is called on its transactions. */
export const dealWord = (type: DealType): string => DEAL_WORDS[type];

/* The type of the deal a move belongs to, if it has one here. */
const dealTypeOf = (s: AppState, m: Move): DealType | undefined =>
  accountById(s, dealIdOf(s, m))?.type as DealType | undefined;

const TYPES = [
  { value: "spend", label: "Spending" },
  { value: "income", label: "Income" },
  { value: "move", label: "Move" },
] as const;

const moveById = (s: AppState, id: string | null | undefined) => s.moves.find((m) => m.id === id);

/* The page stays under its editor, so Save or Cancel lands back on it. */
const pageNav = (n: Nav) =>
  n?.kind === "move" || (n?.kind === "move-edit" && n.fromView) ? n : null;

/** Which balances a delete changes, or "" when it touches no wallet or fund. */
function balanceNote(s: AppState, m: Move): string {
  const names = [m.from, m.to].flatMap((id) => {
    const a = accountById(s, id);
    return a && isEveryday(a) ? [a.name] : [];
  });
  if (!names.length) return "";
  const many = names.length > 1;
  return `The balance${many ? "s" : ""} of ${names.join(" and ")} change${many ? "" : "s"}.`;
}

/* The page's one action in sight and its menu. A deal owns its moves; an entry whose deal is
   gone, a balance correction, or a record naming an account that has not arrived, can only be
   deleted. */
export function pageActions(ctx: Ctx, m: Move, account: string | undefined, remove: () => void) {
  const deal = dealIdOf(ctx.data, m);
  const type = dealTypeOf(ctx.data, m);
  const button = (label: string, to: Nav) => (
    <GlassButton material="tinted" className={TINTED} onClick={() => ctx.go(to)}>
      {label}
    </GlassButton>
  );
  if (type) {
    const open: Nav = { kind: "loan", id: deal, account };
    return { main: button(`Open ${dealWord(type)}`, open), more: [] };
  }
  const edit: Nav = { kind: "move-edit", id: m.id, fromView: true, account };
  return {
    main: isEditable(ctx.data, m) ? button("Edit", edit) : null,
    more: [{ label: "Delete", run: remove, destructive: true }],
  };
}

function PartRow({ s, part, cur }: { s: AppState; part: SharePart; cur: Cur }) {
  const name = part.category || UNCATEGORISED;
  return (
    <Row label="Category">
      <Pill text={name} colour={colourIn(s, name)} />
      <span className="tabular-nums">{money(part.amount, cur)}</span>
    </Row>
  );
}

/* A completed split's transaction has one row per part. */
function CategoryRow({ s, m }: { s: AppState; m: Move }) {
  if (m.kind !== "spend" && m.kind !== "income") return null;
  const account = accountById(s, m.from ?? m.to);
  if (m.parts?.length && account) {
    return m.parts.map((part) => (
      <PartRow key={part.category} s={s} part={part} cur={account.currency} />
    ));
  }
  const name = m.category || UNCATEGORISED;
  return (
    <Row label="Category">
      <Pill text={name} colour={colourIn(s, name)} />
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

function DealBanner({ type }: { type: DealType }) {
  const article = type === "investment" ? "an" : "a";
  return (
    <Banner>
      From {article} {dealWord(type).toLowerCase()}. Change it there and this follows.
    </Banner>
  );
}

function SplitBanner({ s, id }: { s: AppState; id: string }) {
  const split = s.groups.find((g) => g.id === id);
  const from = split ? `From the split “${split.name}”.` : "From a split that was deleted.";
  return <Banner>{from} Its amounts are fixed.</Banner>;
}

function MoveDetails({ s, m, account }: { s: AppState; m: Move; account?: string }) {
  const deal = dealTypeOf(s, m);
  return (
    <>
      {deal && <DealBanner type={deal} />}
      {m.split && <SplitBanner s={s} id={m.split} />}
      {!deal && m.kind !== "adjust" && hasUnarrived(s, m) && (
        <Banner>Its account hasn't arrived on this device yet, so it can't be edited here.</Banner>
      )}
      <Rows>
        <Row label="Amount">
          <b className={`text-lg tabular-nums ${MOVE_TONE[moveType(s, m)]}`}>
            {moveSigned(s, m, account)}
          </b>
        </Row>
        <ArrivesRow s={s} m={m} />
        {m.orig && (
          <Row label="As entered">
            <span className="text-sm">{moveOrigLine(s, m)}</span>
          </Row>
        )}
        <Row label="Type">{deal ? `${dealWord(deal)} entry` : TYPE_LABEL[m.kind]}</Row>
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
  const close = () => ctx.go(fromAccount(null, account));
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
  /** The accounts of the record being edited, offered even when archived. */
  own: (string | undefined)[];
  /** Offer only the accounts in this currency. */
  only?: Cur | undefined;
  onChange: (id: string) => void;
};

function AccountSelect({ s, label, value, own, only, onChange }: AccountSelectProps) {
  const options = accountOptions(s, value);
  for (const id of own) {
    if (id && !options.some((o) => o.value === id)) {
      options.push({ value: id, label: accountName(s, id) });
    }
  }
  const offered = options.filter(
    (o) => !only || !o.value || accountById(s, o.value)?.currency === only,
  );
  return (
    <Row label={label}>
      <Select label={label} value={value} onChange={onChange} options={offered} />
    </Row>
  );
}

/* What arrives: typed, unless the amount was typed in the arriving currency already. */
function ArrivesField({ draft, cur, set }: { draft: MoveDraft; cur: Cur; set: Patch }) {
  if (draft.money.inCur === cur) {
    return (
      <Row label="Arrives">
        <span className="tabular-nums">{money(typedAmount(draft.money), cur)}</span>
      </Row>
    );
  }
  return (
    <CrossField
      label="Arrives"
      cur={cur}
      value={draft.arrives}
      onChange={(text) => set({ arrives: text, arrivesSet: true })}
    />
  );
}

function AccountRows({ ctx, draft, set }: FieldsProps) {
  const s = ctx.data;
  const arrives = arrivingCur(s, draft);
  const own = [draft.saved?.from, draft.saved?.to];
  const row = (label: string, side: "from" | "to") => (
    <AccountSelect
      s={s}
      label={label}
      value={draft[side]}
      own={own}
      only={draft.saved?.fixed ? draft.saved.cur : undefined}
      onChange={(id) => set({ [side]: id })}
    />
  );
  if (draft.kind !== "move") return row("Account", draft.kind === "spend" ? "from" : "to");
  return (
    <>
      {row("From", "from")}
      {row("To", "to")}
      {arrives && <ArrivesField draft={draft} cur={arrives} set={set} />}
    </>
  );
}

/* The amount block, or for fixed amounts the record's own as text. */
function AmountRows({ ctx, draft, set, record }: FieldsProps & { record: Move | undefined }) {
  const saved = draft.saved;
  if (saved?.fixed) {
    return (
      <Row label="Amount">
        <span className="tabular-nums">{record && money(record.amount, saved.cur)}</span>
      </Row>
    );
  }
  return (
    <MoneyFields
      draft={draft.money}
      cur={amountCur(ctx.data, draft)}
      rates={ctx.rates}
      onChange={(next) => set({ money: next })}
    />
  );
}

function AmountHint({ s, draft }: { s: AppState; draft: MoveDraft }) {
  if (draft.saved?.fixed) return <Hint>This came from a split, so its amounts are fixed.</Hint>;
  const account = accountById(s, draft.kind === "income" ? draft.to : draft.from);
  return (
    <Hint>
      Kept in {amountCur(s, draft)}
      {account ? `, the currency of ${account.name}` : ", the main currency"}.
    </Hint>
  );
}

function MoveFields({ ctx, draft, set, record }: FieldsProps & { record: Move | undefined }) {
  const s = ctx.data;
  const moving = draft.kind === "move";
  const fixed = !!draft.saved?.fixed;
  return (
    <>
      <input
        aria-label="What was it?"
        placeholder={moving ? "What was it? (optional)" : "What was it? (payee or description)"}
        value={draft.name}
        onChange={(event) => set({ name: event.target.value })}
        className={`${fieldClass} h-12 w-full text-[17px] font-semibold`}
      />
      {!fixed && (
        <Segmented
          label="Type"
          value={draft.kind}
          onChange={(kind) => set({ kind })}
          options={TYPES}
        />
      )}
      <Rows>
        <AmountRows ctx={ctx} draft={draft} set={set} record={record} />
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
        {!moving && !fixed && (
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
      <AmountHint s={s} draft={draft} />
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

/* Having typed an amount is not a change; what the draft holds is. */
const contentOf = (d: MoveDraft) => JSON.stringify({ ...d, amountEdited: false });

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
  const dirty = contentOf(draft) !== contentOf(startDraft(ctx, value));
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
    /* Deleted on another device: without the record there are no fixed amounts to keep. */
    if (draft.saved?.fixed && !moveById(ctx.data, id)) return;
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
    else ctx.go(fromAccount(null, account));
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
      <MoveFields ctx={ctx} draft={draft} set={set} record={moveById(ctx.data, id)} />
      {tried && problem && (
        <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
          {problem}
        </p>
      )}
    </Sheet>
  );
}
