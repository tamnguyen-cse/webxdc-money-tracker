import { runDeleteEnd } from "@/components/asset-entry-sheet";
import { STEP } from "@/components/list-filters";
import { MoveRow } from "@/components/move-row";
import { crumbOf } from "@/components/move-sheets";
import { askRemoval } from "@/components/remove";
import { Banner, type EntryItem, EntryList, Hint, MainButton } from "@/components/ui";
import { accountById, accountName, archiveAccount } from "@/lib/accounts";
import {
  type AssetState,
  type AssetStatus,
  assetById,
  assetState,
  buyOf,
  endOf,
  openPawns,
  pawnProblem,
  pawnsOf,
  removeAsset,
  upkeepOf,
} from "@/lib/assets";
import { collectionOf } from "@/lib/collections";
import { balanceChange } from "@/lib/deal-draft";
import { isUnredeemed } from "@/lib/deals";
import { moveSigned } from "@/lib/ledger";
import { loanState, shortDate } from "@/lib/loans";
import { type Account, type AppState, type Loan, type Move, today } from "@/lib/model";
import { minor, money, moneyMinor } from "@/lib/money";
import { type Ctx, type Nav, assetPageId, carried, underOf } from "@/lib/nav";
import { costsOf } from "@/lib/repeats";
import {
  BlockTitle,
  type Colour,
  GrowingList,
  type PageAction,
  Pill,
  RecordPage,
  Row,
  Rows,
} from "@/ui";

/** How each status reads, on the page and in the list. */
export const ASSET_STATUS: Record<AssetStatus, { text: string; colour: Colour }> = {
  owning: { text: "Owning", colour: "green" },
  pawned: { text: "Pawned", colour: "orange" },
  sold: { text: "Sold", colour: "blue" },
  lost: { text: "Lost", colour: "red" },
};

/* Later than any date a move can carry, to list upkeep dated ahead too. */
const ALL_DATES = "9999-12-31";

const dateText = (date: string, asOf: string): string => (date ? shortDate(date, asOf) : "no date");

const hasMoney = (l: Loan): boolean => l.entries.some((e) => e.kind === "lend");

const STATUS_ACTIONS: Record<AssetStatus, string[]> = {
  owning: ["Sell", "Pawn", "Mark as lost", "Set market price"],
  pawned: ["Not redeemed", "Add upkeep", "Set market price"],
  sold: ["Add upkeep"],
  lost: ["Add upkeep"],
};

/** The labels of its own actions in the ⋯ menu, in order; an archived one is restored first. */
export const assetActions = (status: AssetStatus, archived: boolean): string[] =>
  archived ? [] : STATUS_ACTIONS[status];

/** What the delete alert says goes, changes or stays; "" when it has no records here. */
export function deleteDetail(s: AppState, asset: Account): string {
  const end = endOf(s, asset.id);
  const own = [
    buyOf(s, asset.id) ? "buy" : "",
    end ? (end.kind === "sell" ? "sale" : "loss") : "",
  ].filter(Boolean);
  const change = balanceChange(s, (draft) => removeAsset(draft, asset.id));
  const goes = own.length
    ? `Its ${own.join(" and ")} ${own.length > 1 ? "go" : "goes"} with it`
    : "";
  const unredeemed = pawnsOf(s, asset.id).filter(isUnredeemed).length;
  const first = [goes, change].filter(Boolean).join(", and ");
  return [
    first && `${first[0]?.toUpperCase()}${first.slice(1)}.`,
    upkeepOf(s, asset.id, ALL_DATES).length ? "Its upkeep stays as spending." : "",
    costsOf(s, asset.id).length ? "Its repeating costs go on as plain spending." : "",
    unredeemed === 1 ? "Its unredeemed pawn debt goes too." : "",
    unredeemed > 1 ? "Its unredeemed pawn debts go too." : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Deletes or archives an asset once confirmed, unless a pawn debt is open; `onDone` runs after it
 * is gone.
 */
export async function runDeleteAsset(ctx: Ctx, asset: Account, onDone?: () => void): Promise<void> {
  const problem = pawnProblem(ctx.data, asset.id, today());
  const picked = await askRemoval({
    name: asset.name,
    archived: !!asset.archived,
    deleteProblem: problem,
    archiveProblem: problem,
    detail: deleteDetail(ctx.data, asset),
  });
  if (!picked) return;
  onDone?.();
  ctx.change((s) =>
    picked === "archive" ? archiveAccount(s, asset.id, today()) : removeAsset(s, asset.id),
  );
  ctx.notify(picked === "archive" ? "Asset archived" : "Asset deleted");
}

/** One line of the page's history; `to` is where a tap leads. */
type HistoryRow = {
  key: string;
  date: string;
  title: string;
  detail: string;
  amount: string;
  to: Nav;
};

function pawnRow(l: Loan, asOf: string): HistoryRow {
  const lent = l.entries
    .filter((e) => e.kind === "lend")
    .reduce((sum, e) => sum + minor(e.amount, l.currency), 0);
  const open = loanState(l, asOf).paidOff ? "Paid off" : "Open";
  return {
    key: l.id,
    date: l.start,
    title: `Pawned to ${l.person}`,
    detail: `${dateText(l.start, asOf)} · ${isUnredeemed(l) ? "Not redeemed" : open}`,
    amount: hasMoney(l) ? moneyMinor(lent, l.currency) : "—",
    to: { kind: "loan", id: l.id },
  };
}

/** Its buy, its pawns and its sale or loss, newest first. */
export function historyOf(s: AppState, a: Account, asOf: string): HistoryRow[] {
  const row = (m: Move, entry: "buy" | "sell" | "lose", title: string, detail: string) => ({
    key: m.id,
    date: m.date,
    title,
    detail: [dateText(m.date, asOf), detail].filter(Boolean).join(" · "),
    amount:
      entry === "lose"
        ? moveSigned(s, m)
        : money(entry === "buy" ? (m.toAmount ?? m.amount) : m.amount, a.currency),
    to: { kind: "asset-entry" as const, id: a.id, entry },
  });
  const buy = buyOf(s, a.id);
  const end = endOf(s, a.id);
  const paid = buy?.from ? `from ${accountName(s, buy.from)}` : "already owned";
  const rows: HistoryRow[] = [];
  if (end?.kind === "sell") {
    rows.push(row(end, "sell", "Sold", end.to ? `to ${accountName(s, end.to)}` : ""));
  } else if (end) {
    rows.push(row(end, "lose", "Lost", ""));
  }
  rows.push(...pawnsOf(s, a.id).map((l) => pawnRow(l, asOf)));
  if (buy) rows.push(row(buy, "buy", "Bought", paid));
  // the order above holds within a day
  return rows.sort((x, y) => y.date.localeCompare(x.date));
}

function MoneyRow({ label, text }: { label: string; text: string }) {
  return (
    <Row label={label}>
      <span className="tabular-nums">{text}</span>
    </Row>
  );
}

type FiguresProps = {
  a: Account;
  /** The name of its group, when that is here. */
  group: string | undefined;
  st: AssetState;
  pawns: Loan[];
  asOf: string;
};

function Figures({ a, group, st, pawns, asOf }: FiguresProps) {
  const m = (c: number) => moneyMinor(c, a.currency);
  const status = ASSET_STATUS[st.status];
  const ended = st.status === "sold" || st.status === "lost";
  /* Without the money it was pawned for, nothing would read as owed. */
  const known = pawns.length > 0 && pawns.every(hasMoney);
  return (
    <Rows>
      <Row label="Status">
        <Pill colour={status.colour}>{status.text}</Pill>
      </Row>
      {st.buy !== null && <MoneyRow label="Bought for" text={m(st.buy)} />}
      {st.upkeep > 0 && <MoneyRow label="Upkeep" text={m(st.upkeep)} />}
      {st.sell !== null && <MoneyRow label="Sold for" text={m(st.sell)} />}
      {st.result !== null && (
        <Row label="Result">
          <b className="text-lg tabular-nums">{m(st.result)}</b>
        </Row>
      )}
      {a.market && !ended && (
        <MoneyRow
          label="Market price"
          text={`${money(a.market.price, a.currency)} on ${shortDate(a.market.date, asOf)}`}
        />
      )}
      {st.ifSold !== null && <MoneyRow label="If sold now" text={`about ${m(st.ifSold)}`} />}
      {known && st.owed > 0 && <MoneyRow label="Pawn debt" text={m(st.owed)} />}
      {known && st.cashLeft !== null && (
        <MoneyRow label="Cash after the debt" text={`about ${m(st.cashLeft)}`} />
      )}
      {group !== undefined && (
        <Row label="Group">
          <span className="min-w-0 break-words">{group}</span>
        </Row>
      )}
      <Row label="Purpose">
        {a.purpose && <span className="min-w-0 break-words">{a.purpose}</span>}
      </Row>
    </Rows>
  );
}

function Notes({ ctx, a, st, pawns }: { ctx: Ctx; a: Account; st: AssetState; pawns: Loan[] }) {
  const open = pawns[0];
  const unredeemed = pawnsOf(ctx.data, a.id).filter(isUnredeemed).length;
  return (
    <>
      {a.archived && (
        <Banner>
          <Pill colour="gray">Archived {a.archived}</Pill> Hidden from the list. Restore it to use
          it again.
        </Banner>
      )}
      {st.status === "sold" && open && (
        <Banner>
          <p>Its pawn debt is still open.</p>
          <button
            type="button"
            onClick={() => ctx.go({ kind: "loan", id: open.id })}
            className="mt-2 h-10 w-full rounded-xl bg-current/8 px-3 font-medium"
          >
            Open the debt
          </button>
        </Banner>
      )}
      {st.status === "lost" && unredeemed > 0 && (
        <Banner>
          Not redeemed. {unredeemed > 1 ? "Its debts are" : "Its debt is"} closed and nothing more
          is owed.
        </Banner>
      )}
    </>
  );
}

/** What has not arrived by sync, so the figures above are not whole. */
function Missing({ st, pawns }: { st: AssetState; pawns: Loan[] }) {
  return (
    <>
      {st.buy === null && (
        <Hint>Its buy hasn’t arrived on this device yet, so there is no result.</Hint>
      )}
      {!pawns.every(hasMoney) && (
        <Hint>Its pawn debt has no amount on this device yet, so what you owe is not shown.</Hint>
      )}
    </>
  );
}

function History({ ctx, a, asOf }: { ctx: Ctx; a: Account; asOf: string }) {
  const list = historyOf(ctx.data, a, asOf);
  if (!list.length) return <Hint>Nothing recorded yet.</Hint>;
  const items = list.map(({ key, title, detail, amount, to }): EntryItem => {
    const own = to?.kind === "asset-entry";
    const fixed = own && !!a.archived;
    // the buy goes only with its asset, and a pawn is deleted on its own page
    const canDelete = own && to.entry !== "buy" && !fixed;
    return {
      key,
      title,
      detail,
      amount,
      onOpen: fixed ? undefined : () => ctx.go(to),
      onDelete: canDelete ? () => void runDeleteEnd(ctx, a) : undefined,
    };
  });
  return <EntryList items={items} />;
}

/** The spending recorded on an asset or a group, dates ahead included; `none` in place of it. */
export function CostList({ ctx, a, none }: { ctx: Ctx; a: Account; none: string }) {
  const list = upkeepOf(ctx.data, a.id, ALL_DATES)
    .reverse()
    .sort((x, y) => y.date.localeCompare(x.date));
  if (!list.length) return <Hint>{none}</Hint>;
  return (
    <div>
      <GrowingList items={list} step={STEP} resetKey={a.id} keyOf={(m) => m.id}>
        {(m) => <MoveRow ctx={ctx} m={m} />}
      </GrowingList>
    </div>
  );
}

/* `ctx` keeps this page under what it opens. */
function pageActions(ctx: Ctx, a: Account): Record<string, () => void> {
  const entry = (kind: "sell" | "lose") => () =>
    ctx.go({ kind: "asset-entry", id: a.id, entry: kind });
  return {
    Sell: entry("sell"),
    Pawn: () =>
      ctx.go({ kind: "loan-edit", id: null, fromView: false, kind0: "borrowed", pawnOf: a.id }),
    "Mark as lost": entry("lose"),
    "Not redeemed": entry("lose"),
    "Add upkeep": () =>
      ctx.go({
        kind: "move-edit",
        id: null,
        fromView: false,
        preset: { kind: "spend", asset: a.id },
      }),
    "Set market price": () => ctx.go({ kind: "asset-price", id: a.id }),
  };
}

/** The action under the figures: upkeep while it is yours, the debt while it is pawned. */
function mainAction(
  ctx: Ctx,
  a: Account,
  st: AssetState,
  pawns: Loan[],
  addUpkeep: () => void,
): PageAction | null {
  if (a.archived) return null;
  const debt = pawns[0];
  if (st.status === "pawned" && debt) {
    return { label: "Repay the debt", run: () => ctx.go({ kind: "loan", id: debt.id }) };
  }
  return st.status === "owning" ? { label: "Add upkeep", run: addUpkeep } : null;
}

function AssetPage({ ctx, nav, a }: { ctx: Ctx; nav: Nav; a: Account }) {
  const asOf = today();
  const { asset: _own, ...under } = underOf(nav);
  const at = carried(ctx, { ...under, asset: a.id });
  const leave = () => carried(ctx, under).go(null);
  const st = assetState(ctx.data, a, asOf);
  const pawns = openPawns(ctx.data, a.id, asOf);
  const runs = pageActions(at, a);
  const main = mainAction(at, a, st, pawns, runs["Add upkeep"]!);
  const actions = assetActions(st.status, !!a.archived).map((label) => ({
    label,
    run: runs[label]!,
  }));
  const restore = () => {
    ctx.change((s) => {
      delete accountById(s, a.id)?.archived;
    });
    ctx.notify("Asset restored");
  };
  const home = crumbOf(ctx.data, under, "Assets");
  return (
    <RecordPage
      crumb={a.archived ? `${home} / Archive` : home}
      title={a.name}
      {...(a.archived
        ? { onRestore: restore }
        : { onEdit: () => at.go({ kind: "asset-edit", id: a.id }) })}
      actions={actions}
      onDelete={() => void runDeleteAsset(ctx, a, leave)}
      onClose={leave}
    >
      <Notes ctx={at} a={a} st={st} pawns={pawns} />
      <Figures a={a} group={collectionOf(ctx.data, a)?.name} st={st} pawns={pawns} asOf={asOf} />
      <Missing st={st} pawns={pawns} />
      {main && <MainButton onClick={main.run}>{main.label}</MainButton>}
      <BlockTitle>History</BlockTitle>
      <History ctx={at} a={a} asOf={asOf} />
      <BlockTitle>Upkeep</BlockTitle>
      <CostList ctx={at} a={a} none="No upkeep yet." />
    </RecordPage>
  );
}

/** An asset's own page: its status and figures, its history and its upkeep. */
export function AssetView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const a = assetById(ctx.data, assetPageId(nav) ?? undefined);
  return a ? <AssetPage key={a.id} ctx={ctx} nav={nav} a={a} /> : null;
}
