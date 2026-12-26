import { type ReactNode, useState } from "react";

import { CrossField } from "@/components/cross-field";
import { MoneyFields } from "@/components/money-fields";
import { dealTypeOf, dealWord, ownerOf, runDeleteMove } from "@/components/move-actions";
import { moveTone } from "@/components/move-row";
import {
  CategoryRow as CategoryField,
  SEARCH_ACCOUNTS,
  SEARCH_ASSETS,
  accountOptions,
  assetName,
  assetOptions,
  withOwn,
} from "@/components/pickers";
import {
  NEVER,
  type RepeatDraft,
  RepeatFields,
  planOf,
  repeatErrors,
  repeatHint,
} from "@/components/repeat-fields";
import {
  Banner,
  DateRow,
  FormError,
  Hint,
  MainButton,
  NotesBlock,
  NotesField,
  SelectRow,
  TabsRow,
} from "@/components/ui";
import { accountById, accountName, sideMinor } from "@/lib/accounts";
import { assetById, assetIdOf } from "@/lib/assets";
import { collectionById, costTarget } from "@/lib/collections";
import { moveBookings } from "@/lib/bookings";
import { type Errors, firstError } from "@/lib/errors";
import { UNCATEGORISED, moveSigned, moveTitle, moveOrigLine } from "@/lib/ledger";
import {
  type AppState,
  type DealType,
  EVERIES,
  type Move,
  type SharePart,
  colourIn,
  today,
  uid,
} from "@/lib/model";
import { type Cur, money, moneyMinor } from "@/lib/money";
import {
  type MoveDraft,
  type MoveField,
  amountCur,
  arrivingCur,
  contentOf,
  draftMove,
  hasUnarrived,
  isEditable,
  goneProblem,
  moveDraftOf,
  moveDraftErrors,
  newMoveDraft,
  patchDraft,
} from "@/lib/move-draft";
import { itemOf, nextOnSaving, occurrence, recordDue, saveRepeating } from "@/lib/repeats";
import { typedAmount } from "@/lib/money-draft";
import { type Ctx, type Nav, type Under, fromPage, underOf } from "@/lib/nav";
import { EditorPage, Pill, RecordPage, Row, Rows, TitleField } from "@/ui";

/** What each kind of transaction is called on its page. */
export const TYPE_LABEL: Record<Move["kind"], string> = {
  spend: "Spending",
  income: "Income",
  move: "Move",
  adjust: "Balance correction",
  lend: "Loan entry",
  repay: "Loan entry",
  charge: "Loan entry",
  buy: "Bought",
  sell: "Sold",
  lose: "Lost",
};

const DEAL_ENTRY: Record<DealType, string> = {
  loan: "Loan entry",
  debt: "Debt entry",
  investment: "Investment entry",
};

const TYPES = [
  { value: "spend", label: "Spending" },
  { value: "income", label: "Income" },
  { value: "move", label: "Move" },
] as const;

const moveById = (s: AppState, id: string | null | undefined) => s.moves.find((m) => m.id === id);

/* The page stays under its editor, so Save or Cancel lands back on it. */
const pageNav = (n: Nav) =>
  n?.kind === "move" || (n?.kind === "move-edit" && n.fromView) ? n : null;

/** The page a record returns to, as `fromPage` does; `home` is its tab, when no page is under it. */
export function crumbOf(s: AppState, under: Under, home = "Summary"): string {
  const cost = under.asset ?? under.collection;
  if (cost) return assetName(s, cost);
  const item = itemOf(s, under.repeat);
  if (item) return moveTitle(s, occurrence(item, item.next)) || "Repeating";
  if (under.account) return accountName(s, under.account);
  if (under.repeats) return "Repeating";
  return under.ledger ? "All transactions" : home;
}

type Actions = {
  onEdit?: () => void;
  /** Leads to the deal or asset that owns it, where alone it can be changed. */
  open?: { label: string; run: () => void };
  onDelete?: () => void;
};

/**
 * What the page offers. A deal owns its moves, and an asset its buy, sale or loss. One whose deal
 * or asset is gone, a balance correction, or a record naming an account that has not arrived, can
 * only be deleted.
 */
export function pageActions(ctx: Ctx, m: Move, under: Under, remove: () => void): Actions {
  const owner = ownerOf(ctx.data, m);
  if (owner) {
    const run = () => ctx.go(fromPage(owner.to, under));
    return { open: { label: `Open ${owner.word}`, run } };
  }
  if (!isEditable(ctx.data, m)) return { onDelete: remove };
  const edit: Nav = { kind: "move-edit", id: m.id, fromView: true };
  return { onEdit: () => ctx.go(fromPage(edit, under)), onDelete: remove };
}

/* Without the account its currency is not known, so the amount is left out. */
function PartRow({ s, part, cur }: { s: AppState; part: SharePart; cur: Cur | undefined }) {
  const name = part.category || UNCATEGORISED;
  return (
    <Row label="Category">
      <Pill colour={colourIn(s, name)}>{name}</Pill>
      {cur && <span className="tabular-nums">{money(part.amount, cur)}</span>}
    </Row>
  );
}

/* A completed split's transaction has one row per part. */
export function CategoryRow({ s, m }: { s: AppState; m: Move }) {
  if (m.kind !== "spend" && m.kind !== "income") return null;
  if (m.parts?.length) {
    const cur = accountById(s, m.from ?? m.to)?.currency;
    return m.parts.map((part) => <PartRow key={part.category} s={s} part={part} cur={cur} />);
  }
  const name = m.category || UNCATEGORISED;
  return (
    <Row label="Category">
      <Pill colour={colourIn(s, name)}>{name}</Pill>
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

/* What a cost is booked on, by its kind. */
const costLabel = (s: AppState, id: string): string => (collectionById(s, id) ? "Group" : "Asset");

/* The asset or group of a cost and, in another currency, its amount there. */
export function CostRows({ s, m }: { s: AppState; m: Move }) {
  if (!m.asset) return null;
  const cur = costTarget(s, m.asset)?.currency;
  return (
    <>
      <Row label={costLabel(s, m.asset)}>{assetName(s, m.asset)}</Row>
      {cur && m.toAmount !== undefined && (
        <Row label={`In ${cur}`}>
          <span className="tabular-nums">{money(m.toAmount, cur)}</span>
        </Row>
      )}
    </>
  );
}

/* What a sale counts as in the totals: its amount is the whole price. */
function GainRow({ s, m }: { s: AppState; m: Move }) {
  const booked = m.kind === "sell" ? moveBookings(s, m)[0] : undefined;
  if (!booked) return null;
  return (
    <Row label={booked.category}>
      <span className="tabular-nums">{moneyMinor(booked.minor, booked.cur)}</span>
    </Row>
  );
}

function UnarrivedBanner({ s, m }: { s: AppState; m: Move }) {
  if (isEditable(s, m)) {
    return (
      <Banner>
        Its asset isn’t on this device: it was deleted, or hasn’t arrived yet. To edit this, choose
        the asset again.
      </Banner>
    );
  }
  const asset = assetIdOf(m);
  const what = asset !== undefined && !accountById(s, asset) ? "asset" : "account";
  return <Banner>Its {what} hasn't arrived on this device yet, so it can't be edited here.</Banner>;
}

function DealBanner({ type }: { type: DealType }) {
  const article = type === "investment" ? "an" : "a";
  return (
    <Banner>
      From {article} {dealWord(type)}. Change it there and this follows.
    </Banner>
  );
}

export function SplitBanner({ s, id }: { s: AppState; id: string }) {
  const split = s.groups.find((g) => g.id === id);
  const from = split
    ? `From the split “${split.name}”.`
    : "From a split that is not on this device.";
  return <Banner>{from} Its amounts are fixed.</Banner>;
}

type DetailsProps = {
  s: AppState;
  m: Move;
  account?: string | undefined;
  /** Shown under the figures: the way to what owns it. */
  open?: Actions["open"];
};

export function MoveDetails({ s, m, account, open }: DetailsProps) {
  const deal = dealTypeOf(s, m);
  const asset = assetById(s, assetIdOf(m));
  const owned = !!deal || !!asset;
  const item = itemOf(s, m.repeat);
  return (
    <>
      {asset && <Banner>From an asset. Change it there and this follows.</Banner>}
      {deal && <DealBanner type={deal} />}
      {m.split && <SplitBanner s={s} id={m.split} />}
      {!owned && m.kind !== "adjust" && hasUnarrived(s, m) && <UnarrivedBanner s={s} m={m} />}
      <Rows>
        <Row label="Amount">
          <b className={`text-lg tabular-nums ${moveTone(s, m)}`}>{moveSigned(s, m, account)}</b>
        </Row>
        <ArrivesRow s={s} m={m} />
        <GainRow s={s} m={m} />
        {m.orig && (
          <Row label="As entered">
            <span className="text-sm">{moveOrigLine(s, m)}</span>
          </Row>
        )}
        <Row label="Type">{deal ? DEAL_ENTRY[deal] : TYPE_LABEL[m.kind]}</Row>
        <Row label="Date">{m.date || "no date"}</Row>
        {item && <Row label="Repeats">{EVERIES.find((e) => e.value === item.every)?.label}</Row>}
        <CategoryRow s={s} m={m} />
        <CostRows s={s} m={m} />
        {m.from && <Row label="From">{accountName(s, m.from)}</Row>}
        {m.to && <Row label="To">{accountName(s, m.to)}</Row>}
        <Row label="Updated">{m.updated}</Row>
      </Rows>
      {open && <MainButton onClick={open.run}>{open.label}</MainButton>}
      <NotesBlock text={m.notes} />
    </>
  );
}

export function MoveView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const page = pageNav(nav);
  const m = moveById(ctx.data, page?.id);
  if (!page || !m) return null;
  const under = underOf(page);
  const close = () => ctx.go(fromPage(null, under));
  const { open, ...acts } = pageActions(ctx, m, under, () => void runDeleteMove(ctx, m, close));
  return (
    <RecordPage
      crumb={crumbOf(ctx.data, under, ctx.home)}
      title={moveTitle(ctx.data, m) || "Transaction"}
      {...acts}
      onClose={close}
    >
      <MoveDetails s={ctx.data} m={m} account={under.account} open={open} />
    </RecordPage>
  );
}

type Patch = (patch: Partial<MoveDraft>) => void;
type FieldsProps = { ctx: Ctx; draft: MoveDraft; set: Patch; errors: Errors<MoveField> };

type AccountSelectProps = {
  s: AppState;
  label: string;
  value: string;
  /** The accounts of the record being edited, offered even when archived. */
  own: (string | undefined)[];
  /** Offer only the accounts in this currency, beside the one chosen, which may be gone. */
  only?: Cur | undefined;
  error?: string | undefined;
  onChange: (id: string) => void;
};

function AccountSelect({ s, label, value, own, only, error, onChange }: AccountSelectProps) {
  let options = accountOptions(s, value);
  for (const id of own) options = withOwn(options, id, accountName(s, id));
  const offered = options.filter(
    (o) => !only || !o.value || o.value === value || accountById(s, o.value)?.currency === only,
  );
  return (
    <SelectRow
      label={label}
      value={value}
      onChange={onChange}
      options={offered}
      search={SEARCH_ACCOUNTS}
      error={error}
    />
  );
}

type ArrivesProps = {
  label: string;
  draft: MoveDraft;
  cur: Cur;
  set: Patch;
  error: string | undefined;
};

/* The second amount: typed, unless the amount was typed in its currency already. */
function ArrivesField({ label, draft, cur, set, error }: ArrivesProps) {
  if (draft.money.inCur === cur) {
    return (
      <Row label={label} error={error}>
        <span className="tabular-nums">{money(typedAmount(draft.money), cur)}</span>
      </Row>
    );
  }
  return (
    <CrossField
      label={label}
      cur={cur}
      value={draft.arrives}
      error={error}
      onChange={(text) => set({ arrives: text, arrivesSet: true })}
    />
  );
}

/* The asset or group a cost is booked on, once there is one to choose. */
function AssetRows({
  ctx,
  draft,
  set,
  errors,
  record,
}: FieldsProps & { record: Move | undefined }) {
  const s = ctx.data;
  const own = record?.asset ?? "";
  const options = withOwn(assetOptions(s, draft.asset), own, assetName(s, own));
  if (draft.kind !== "spend" || draft.saved?.fixed || options.length < 2) return null;
  const cur = arrivingCur(s, draft);
  const label = `In ${assetName(s, draft.asset)}`;
  return (
    <>
      <SelectRow
        label={costLabel(s, draft.asset)}
        value={draft.asset}
        onChange={(asset) => set({ asset })}
        options={options}
        search={SEARCH_ASSETS}
        error={errors.asset}
      />
      {cur && (
        <ArrivesField label={label} draft={draft} cur={cur} set={set} error={errors.arrives} />
      )}
    </>
  );
}

function AccountRows({ ctx, draft, set, errors }: FieldsProps) {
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
      error={errors[side]}
      onChange={(id) => set({ [side]: id })}
    />
  );
  if (draft.kind !== "move") return row("Account", draft.kind === "spend" ? "from" : "to");
  return (
    <>
      {row("From", "from")}
      {row("To", "to")}
      {arrives && (
        <ArrivesField
          label="Arrives"
          draft={draft}
          cur={arrives}
          set={set}
          error={errors.arrives}
        />
      )}
    </>
  );
}

/* The amount block, or for fixed amounts the record's own as text. */
function AmountRows({
  ctx,
  draft,
  set,
  errors,
  record,
}: FieldsProps & { record: Move | undefined }) {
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
      error={errors.money}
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

type MoveFieldsProps = FieldsProps & {
  record: Move | undefined;
  dateLabel?: string;
  /** How it repeats, before the notes. */
  children?: ReactNode;
};

/** The fields of a transaction, also those of a repeating item. */
export function MoveFields(props: MoveFieldsProps) {
  const { ctx, draft, set, errors, dateLabel = "Date", children } = props;
  const s = ctx.data;
  const moving = draft.kind === "move";
  const fixed = !!draft.saved?.fixed;
  return (
    <>
      <TitleField
        value={draft.name}
        placeholder={moving ? "What was it? (optional)" : "What was it?"}
        error={errors.name}
        onChange={(name) => set({ name })}
      />
      <Rows>
        <AmountRows {...props} />
        {!fixed && (
          <TabsRow
            label="Type"
            value={draft.kind}
            onChange={(kind) => set({ kind })}
            options={TYPES}
          />
        )}
        <DateRow
          label={dateLabel}
          value={draft.date}
          onChange={(date) => set({ date })}
          error={errors.date}
        />
        {!moving && !fixed && (
          <CategoryField s={s} value={draft.category} onChange={(category) => set({ category })} />
        )}
        <AssetRows {...props} />
        <AccountRows ctx={ctx} draft={draft} set={set} errors={errors} />
      </Rows>
      <AmountHint s={s} draft={draft} />
      {children}
      <NotesField value={draft.notes} onChange={(notes) => set({ notes })} />
    </>
  );
}

type EditNav = Extract<Nav, { kind: "move-edit" }>;

/* The amount is left for the user to enter; the last one is on the line it was opened from. */
function dueDraft(ctx: Ctx, due: string): MoveDraft | null {
  const r = itemOf(ctx.data, due);
  if (!r) return null;
  const d = moveDraftOf(ctx.data, occurrence(r, r.next), ctx.rates);
  const blank = { ...d.money, text: "" };
  const saved = d.saved && { ...d.saved, money: blank };
  return { ...d, money: blank, arrives: "", saved };
}

export function startDraft(ctx: Ctx, nav: EditNav): MoveDraft {
  const m = moveById(ctx.data, nav.id);
  if (m) return moveDraftOf(ctx.data, m, ctx.rates);
  const due = nav.due ? dueDraft(ctx, nav.due) : null;
  return due ?? newMoveDraft(ctx.data, nav.preset, ctx.rates);
}

/** What is being written: a due occurrence, the first of an item, or a transaction alone. */
type Writing = { id: string | null; due: { id: string; date: string } | null; plan: RepeatDraft };

/* Writes the draft and says so. */
function writeMove(ctx: Ctx, draft: MoveDraft, { id, due, plan }: Writing): void {
  const next = draftMove(ctx.data, draft, id ?? uid());
  if (due) {
    ctx.change((s) => recordDue(s, due.id, due.date, next));
    return ctx.notify("Transaction added");
  }
  if (plan.every) {
    const how = planOf(uid(), plan.every, plan);
    ctx.change((s) => saveRepeating(s, next, how, today()));
    return ctx.notify("Repeating transaction added");
  }
  ctx.change((s) => {
    const at = s.moves.findIndex((m) => m.id === next.id);
    if (at < 0) s.moves.push(next);
    else s.moves[at] = next;
  });
  ctx.notify(id ? "Transaction saved" : "Transaction added");
}

/* How the transaction repeats, and the due occurrence it is, as the editor was opened. */
function useWriting(ctx: Ctx, nav: EditNav, draft: MoveDraft) {
  const [plan, setPlan] = useState(NEVER);
  const [due] = useState(() => {
    const r = itemOf(ctx.data, nav.due);
    return r ? { id: r.id, date: r.next } : null;
  });
  const record = moveById(ctx.data, nav.id);
  /* One an item made is changed alone; the item has its own editor. */
  const offered = !due && !draft.saved?.fixed && !itemOf(ctx.data, record?.repeat);
  const next = plan.every && draft.date ? nextOnSaving(draft.date, plan.every, today()) : "";
  const errors = repeatErrors(plan, next);
  return { plan, setPlan, due, record, offered, errors };
}

function MoveEditorPage({ ctx, nav }: { ctx: Ctx; nav: EditNav }) {
  const { id } = nav;
  const under = underOf(nav);
  // the draft as opened: rates arriving later must not make an untouched one dirty
  const [opened] = useState(() => startDraft(ctx, nav));
  const [draft, setDraft] = useState(opened);
  const [tried, setTried] = useState(false);
  const set: Patch = (patch) => setDraft((d) => patchDraft(ctx.data, d, patch, ctx.rates));
  const { plan, setPlan, due, record, offered, errors: planErrors } = useWriting(ctx, nav, draft);
  const dirty =
    contentOf(draft) !== contentOf(opened) || JSON.stringify(plan) !== JSON.stringify(NEVER);
  const errors = moveDraftErrors(ctx.data, draft);
  const gone = goneProblem(ctx.data, draft, id);
  const leave = (keepsPage = true) => {
    const page = nav.fromView && keepsPage && record;
    ctx.go(fromPage(page ? { kind: "move", id: page.id } : null, under));
  };

  const save = () => {
    setTried(true);
    if (gone || firstError(errors) || firstError(planErrors)) return;
    if (!id || dirty) writeMove(ctx, draft, { id, due, plan });
    // dated ahead, a repeating one is not a transaction yet and has no page
    leave(!(plan.every && draft.date > today()));
  };

  const crumb = id
    ? `${crumbOf(ctx.data, under, ctx.home)} / Edit`
    : `${crumbOf(ctx.data, under, "Daily")} / New`;
  return (
    <EditorPage crumb={crumb} dirty={dirty} onSave={save} onClose={() => leave()}>
      <FormError text={tried ? gone : ""} />
      <MoveFields ctx={ctx} draft={draft} set={set} errors={tried ? errors : {}} record={record}>
        {offered && (
          <RepeatFields
            never
            draft={plan}
            set={(patch) => setPlan((d) => ({ ...d, ...patch }))}
            errors={tried ? planErrors : {}}
            hint={repeatHint(plan, draft.date, today())}
          />
        )}
      </MoveFields>
    </EditorPage>
  );
}

/** The editor page of a transaction, new or not. */
export function MoveEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  return nav?.kind === "move-edit" ? <MoveEditorPage ctx={ctx} nav={nav} /> : null;
}
