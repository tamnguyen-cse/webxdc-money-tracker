import { STEP } from "@/components/list-filters";
import { MoveRow } from "@/components/move-row";
import { CategoryRow, CostRows, TYPE_LABEL, crumbOf } from "@/components/move-sheets";
import { Banner, Hint, MainButton, NotesBlock } from "@/components/ui";
import { accountName } from "@/lib/accounts";
import { moveSigned, moveTitle } from "@/lib/ledger";
import { shortDate } from "@/lib/loans";
import { type AppState, EVERIES, type Repeat, today } from "@/lib/model";
import { type Ctx, type Nav, carried, repeatPageId, repeatsOpen, underOf } from "@/lib/nav";
import {
  isDue,
  isEnded,
  itemOf,
  madeBy,
  occurrence,
  pauseItem,
  removeItem,
  repeatsOf,
  resumeItem,
  skipNext,
  waitReason,
} from "@/lib/repeats";
import {
  BlockTitle,
  type Colour,
  EmptyPanel,
  GrowingList,
  type PageAction,
  Pill,
  RecordPage,
  Row,
  RowCard,
  Rows,
  confirmDelete,
} from "@/ui";

export const everyLabel = (r: Repeat): string =>
  EVERIES.find((e) => e.value === r.every)?.label ?? "";

/* An item reads as the transaction it makes next. */
const nextMove = (r: Repeat) => occurrence(r, r.next);

export const itemTitle = (s: AppState, r: Repeat): string =>
  moveTitle(s, nextMove(r)) || "Transaction";

/** Its amount, signed as a transaction's is; "about" when it is only the last one. */
export const itemAmount = (s: AppState, r: Repeat, account?: string): string =>
  (r.varies ? "about " : "") + moveSigned(s, nextMove(r), account);

/** "Bank to Groceries" */
export const itemPlace = (s: AppState, r: Repeat): string =>
  [r.from, r.to].flatMap((id) => (id ? [accountName(s, id)] : [])).join(" to ");

export function itemPills(r: Repeat, asOf: string): { text: string; colour: Colour }[] {
  const often = { text: everyLabel(r), colour: "blue" as const };
  if (isEnded(r)) return [often, { text: "Ended", colour: "gray" }];
  if (r.paused) return [often, { text: "Paused", colour: "gray" }];
  return isDue(r, asOf) ? [often, { text: "Due", colour: "orange" }] : [often];
}

const isRunning = (r: Repeat): boolean => !r.paused && !isEnded(r);

/** "next 01 Feb · Bank to Groceries"; without the date once it is paused or ended. */
export const itemLine = (s: AppState, r: Repeat, asOf: string): string =>
  [isRunning(r) ? `next ${shortDate(r.next, asOf)}` : "", itemPlace(s, r)]
    .filter(Boolean)
    .join(" · ");

const rank = (r: Repeat): number => (isEnded(r) ? 2 : r.paused ? 1 : 0);

export const sortItems = (list: Repeat[]): Repeat[] =>
  [...list].sort((a, b) => rank(a) - rank(b) || a.next.localeCompare(b.next));

/** Deletes an item once confirmed; `onDone` runs after it is gone. */
async function runDeleteItem(ctx: Ctx, r: Repeat, onDone?: () => void): Promise<void> {
  const sure = await confirmDelete({
    name: itemTitle(ctx.data, r),
    canArchive: false,
    detail: "It stops repeating. The transactions it made stay.",
  });
  if (!sure) return;
  onDone?.();
  ctx.change((s) => removeItem(s, r.id));
  ctx.notify("Repeating transaction deleted");
}

function ItemCard({ ctx, r, account }: { ctx: Ctx; r: Repeat; account?: string | undefined }) {
  const asOf = today();
  const title = itemTitle(ctx.data, r);
  return (
    <RowCard
      name={title}
      onOpen={() => ctx.go({ kind: "repeat", id: r.id })}
      onDelete={() => void runDeleteItem(ctx, r)}
    >
      <span className="flex w-full items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-semibold">{title}</span>
        <span className="shrink-0 font-semibold tabular-nums">
          {itemAmount(ctx.data, r, account)}
        </span>
      </span>
      <span className="flex flex-wrap gap-1.5">
        {itemPills(r, asOf).map((p) => (
          <Pill key={p.text} colour={p.colour}>
            {p.text}
          </Pill>
        ))}
      </span>
      <span className="text-sm text-neutral-500">{itemLine(ctx.data, r, asOf)}</span>
    </RowCard>
  );
}

/** Repeating items as cards; `account` is the one whose page they are on. */
export function ItemList({ ctx, list, account }: { ctx: Ctx; list: Repeat[]; account?: string }) {
  return (
    <div>
      <GrowingList items={sortItems(list)} step={STEP} resetKey="" keyOf={(r) => r.id}>
        {(r) => <ItemCard ctx={ctx} r={r} account={account} />}
      </GrowingList>
    </div>
  );
}

/** Every repeating item, opened from Summary. */
export function RepeatsView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  if (!repeatsOpen(nav)) return null;
  const list = repeatsOf(ctx.data);
  return (
    <RecordPage crumb="Summary" title="Repeating" onClose={() => ctx.go(null)}>
      {list.length ? (
        <ItemList ctx={carried(ctx, { repeats: true })} list={list} />
      ) : (
        <EmptyPanel>Nothing repeats yet. Choose Repeat when you add a transaction.</EmptyPanel>
      )}
    </RecordPage>
  );
}

function Figures({ s, r, asOf }: { s: AppState; r: Repeat; asOf: string }) {
  return (
    <Rows>
      <Row label="Amount">
        <b className="text-lg tabular-nums">{itemAmount(s, r)}</b>
      </Row>
      <Row label="Repeats">
        {itemPills(r, asOf).map((p) => (
          <Pill key={p.text} colour={p.colour}>
            {p.text}
          </Pill>
        ))}
      </Row>
      {isRunning(r) && <Row label="Next date">{shortDate(r.next, asOf)}</Row>}
      <Row label="Ends">{r.end ? shortDate(r.end, asOf) : "Never"}</Row>
      <Row label="Type">{TYPE_LABEL[r.kind]}</Row>
      <CategoryRow s={s} m={nextMove(r)} />
      <CostRows s={s} m={nextMove(r)} />
      {r.from && <Row label="From">{accountName(s, r.from)}</Row>}
      {r.to && <Row label="To">{accountName(s, r.to)}</Row>}
    </Rows>
  );
}

/** The labels of its own actions, in the ⋯ menu's order. */
export function itemActions(r: Repeat): string[] {
  if (isEnded(r)) return [];
  return r.paused ? ["Resume"] : ["Skip next", "Pause"];
}

/** Moves an item on without adding its next date. */
export function runSkip(ctx: Ctx, r: Repeat): void {
  ctx.change((s) => skipNext(s, r.id, r.next));
  ctx.notify("Date skipped");
}

function actionsOf(ctx: Ctx, r: Repeat): PageAction[] {
  const runs: Record<string, () => void> = {
    "Skip next": () => runSkip(ctx, r),
    Pause: () => {
      ctx.change((s) => pauseItem(s, r.id));
      ctx.notify("Repeating transaction paused");
    },
    Resume: () => {
      ctx.change((s) => resumeItem(s, r.id, today()));
      ctx.notify("Repeating transaction resumed");
    },
  };
  return itemActions(r).map((label) => ({ label, run: runs[label]! }));
}

function Made({ ctx, r }: { ctx: Ctx; r: Repeat }) {
  const list = madeBy(ctx.data, r.id).sort((a, b) => b.date.localeCompare(a.date));
  if (!list.length) return <Hint>No transactions yet.</Hint>;
  return (
    <div>
      <GrowingList items={list} step={STEP} resetKey={r.id} keyOf={(m) => m.id}>
        {(m) => <MoveRow ctx={ctx} m={m} />}
      </GrowingList>
    </div>
  );
}

function ItemPage({ ctx, nav, r }: { ctx: Ctx; nav: Nav; r: Repeat }) {
  const asOf = today();
  const { repeat: _own, ...under } = underOf(nav);
  const at = carried(ctx, { ...under, repeat: r.id });
  const beside = carried(ctx, under);
  const leave = () => beside.go(null);
  const why = waitReason(ctx.data, r);
  const due = isDue(r, asOf);
  const enter = () => at.go({ kind: "move-edit", id: null, fromView: false, due: r.id });
  return (
    <RecordPage
      crumb={crumbOf(ctx.data, under, ctx.home)}
      title={itemTitle(ctx.data, r)}
      onEdit={() => beside.go({ kind: "repeat-edit", id: r.id })}
      actions={actionsOf(ctx, r)}
      onDelete={() => void runDeleteItem(ctx, r, leave)}
      onClose={leave}
    >
      {why && isRunning(r) && <Banner>{why} Nothing is added until that changes.</Banner>}
      <Figures s={ctx.data} r={r} asOf={asOf} />
      {due && r.varies && !why && <MainButton onClick={enter}>Enter amount</MainButton>}
      <BlockTitle>Transactions</BlockTitle>
      <Made ctx={at} r={r} />
      <NotesBlock text={r.notes} />
    </RecordPage>
  );
}

/** A repeating item's own page: what it adds and when, and the transactions it made. */
export function RepeatView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const r = itemOf(ctx.data, repeatPageId(nav) ?? undefined);
  return r ? <ItemPage key={r.id} ctx={ctx} nav={nav} r={r} /> : null;
}
