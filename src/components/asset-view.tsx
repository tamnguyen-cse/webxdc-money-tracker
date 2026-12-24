import { useState } from "react";

import { confirmArchive, confirmDelete, tell } from "@/components/ask";
import { PAGE, ShowMore } from "@/components/list-tools";
import { MoveRow } from "@/components/move-row";
import { type MoreAction, RecordPage } from "@/components/record-page";
import { Banner, BlockTitle, Hint, Pill, Row, Rows } from "@/components/ui";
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
  removeAsset,
  upkeepOf,
} from "@/lib/assets";
import { balanceChange } from "@/lib/deal-draft";
import { dealsOf, isUnredeemed } from "@/lib/deals";
import { moveSigned } from "@/lib/ledger";
import { loanState, shortDate } from "@/lib/loans";
import { type Account, type AppState, type Colour, type Loan, type Move, today } from "@/lib/model";
import { minor, money, moneyMinor } from "@/lib/money";
import { type Ctx, type Nav, assetPageId, carried } from "@/lib/nav";
import { GlassButton, TINTED } from "@/ui";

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

const pawnDebts = (s: AppState, id: string): Loan[] => dealsOf(s).filter((l) => l.pawnOf === id);

const hasMoney = (l: Loan): boolean => l.entries.some((e) => e.kind === "lend");

const STATUS_ACTIONS: Record<AssetStatus, string[]> = {
  owning: ["Sell", "Pawn", "Mark as lost", "Set market price"],
  pawned: ["Not redeemed", "Add upkeep", "Set market price"],
  sold: ["Add upkeep"],
  lost: ["Add upkeep"],
};

/** The labels of the ⋯ menu, in order. */
export function assetActions(status: AssetStatus, archived: boolean): string[] {
  if (archived) return ["Delete Forever"];
  return [...STATUS_ACTIONS[status], "Edit", "Archive", "Delete"];
}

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
  const unredeemed = pawnDebts(s, asset.id).filter(isUnredeemed).length;
  const first = [goes, change].filter(Boolean).join(", and ");
  return [
    first && `${first[0]?.toUpperCase()}${first.slice(1)}.`,
    upkeepOf(s, asset.id, ALL_DATES).length ? "Its upkeep stays as spending." : "",
    unredeemed === 1 ? "Its unredeemed pawn debt goes too." : "",
    unredeemed > 1 ? "Its unredeemed pawn debts go too." : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Deletes an asset once confirmed, unless a pawn debt is open; `onDone` runs after it is gone. */
export async function runDeleteAsset(ctx: Ctx, asset: Account, onDone?: () => void): Promise<void> {
  const problem = pawnProblem(ctx.data, asset.id, today());
  if (problem) return tell(`“${asset.name}” can’t be deleted`, problem);
  if (!(await confirmDelete(asset.name, deleteDetail(ctx.data, asset)))) return;
  ctx.change((s) => removeAsset(s, asset.id));
  onDone?.();
  ctx.notify("Asset deleted");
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
  rows.push(...pawnDebts(s, a.id).map((l) => pawnRow(l, asOf)));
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

type FiguresProps = { a: Account; st: AssetState; pawns: Loan[]; asOf: string };

function Figures({ a, st, pawns, asOf }: FiguresProps) {
  const m = (c: number) => moneyMinor(c, a.currency);
  const status = ASSET_STATUS[st.status];
  const ended = st.status === "sold" || st.status === "lost";
  /* Without the money it was pawned for, nothing would read as owed. */
  const known = pawns.length > 0 && pawns.every(hasMoney);
  return (
    <Rows>
      <Row label="Status">
        <Pill text={status.text} colour={status.colour} />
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
      {a.purpose && (
        <Row label="Purpose">
          <span className="min-w-0 break-words">{a.purpose}</span>
        </Row>
      )}
    </Rows>
  );
}

function Notes({ ctx, a, st, pawns }: { ctx: Ctx; a: Account; st: AssetState; pawns: Loan[] }) {
  const open = pawns[0];
  const unredeemed = pawnDebts(ctx.data, a.id).filter(isUnredeemed).length;
  return (
    <>
      {a.archived && (
        <Banner>
          <Pill text={`Archived ${a.archived}`} colour="gray" /> Hidden from the list. Restore it to
          use it again.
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
  return (
    <div className="soft flex flex-col overflow-hidden rounded-2xl bg-current/5">
      {list.map((r) => (
        <button
          key={r.key}
          type="button"
          disabled={!!a.archived && r.to?.kind === "asset-entry"}
          onClick={() => ctx.go(r.to)}
          className="flex items-start justify-between gap-3 border-b border-black/5 px-3.5 py-2.5 text-left last:border-b-0 dark:border-white/10"
        >
          <span className="min-w-0">
            <span className="block truncate font-medium">{r.title}</span>
            <span className="block text-sm opacity-60">{r.detail}</span>
          </span>
          <span className="shrink-0 tabular-nums">{r.amount}</span>
        </button>
      ))}
    </div>
  );
}

function Upkeep({ ctx, a }: { ctx: Ctx; a: Account }) {
  const [shown, setShown] = useState(PAGE);
  const list = upkeepOf(ctx.data, a.id, ALL_DATES)
    .reverse()
    .sort((x, y) => y.date.localeCompare(x.date));
  if (!list.length) return <Hint>No upkeep yet.</Hint>;
  return (
    <div>
      <ul className="flex flex-col gap-2">
        {list.slice(0, shown).map((m) => (
          <MoveRow key={m.id} ctx={ctx} m={m} />
        ))}
      </ul>
      <ShowMore shown={shown} total={list.length} onMore={() => setShown(shown + PAGE)} />
    </div>
  );
}

/* `ctx` keeps this page under what it opens; `leave` goes to the page under this one. */
function pageActions(ctx: Ctx, a: Account, leave: () => void): Record<string, () => void> {
  const entry = (kind: "sell" | "lose") => () =>
    ctx.go({ kind: "asset-entry", id: a.id, entry: kind });
  const archive = async () => {
    const problem = pawnProblem(ctx.data, a.id, today());
    if (problem) return tell(`“${a.name}” can’t be archived`, problem);
    if (!(await confirmArchive(a.name))) return;
    ctx.change((s) => archiveAccount(s, a.id, today()));
    leave();
    ctx.notify("Asset archived");
  };
  const remove = () => void runDeleteAsset(ctx, a, leave);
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
    Edit: () => ctx.go({ kind: "asset-edit", id: a.id }),
    Archive: () => void archive(),
    Delete: remove,
    "Delete Forever": remove,
  };
}

function mainAction(ctx: Ctx, a: Account, st: AssetState, pawns: Loan[], addUpkeep: () => void) {
  if (a.archived) {
    const restore = () => {
      ctx.change((s) => {
        delete accountById(s, a.id)?.archived;
      });
      ctx.notify("Asset restored");
    };
    return { label: "Restore", run: restore };
  }
  const debt = pawns[0];
  if (st.status === "pawned" && debt) {
    return { label: "Repay the debt", run: () => ctx.go({ kind: "loan", id: debt.id }) };
  }
  return st.status === "owning" ? { label: "Add upkeep", run: addUpkeep } : null;
}

function AssetPage({ ctx, nav, a }: { ctx: Ctx; nav: Nav; a: Account }) {
  const asOf = today();
  const account = nav && "account" in nav ? nav.account : undefined;
  const at = carried(ctx, { account, asset: a.id });
  const leave = () => carried(ctx, { account }).go(null);
  const st = assetState(ctx.data, a, asOf);
  const pawns = openPawns(ctx.data, a.id, asOf);
  const runs = pageActions(at, a, leave);
  const main = mainAction(at, a, st, pawns, runs["Add upkeep"]!);
  const more: MoreAction[] = assetActions(st.status, !!a.archived).map((label) => ({
    label,
    run: runs[label]!,
    destructive: label.startsWith("Delete"),
  }));
  return (
    <RecordPage
      open
      crumb={account ? accountName(ctx.data, account) : "Finances"}
      title={a.name}
      main={
        main && (
          <GlassButton material="tinted" className={TINTED} onClick={main.run}>
            {main.label}
          </GlassButton>
        )
      }
      more={more}
      // A transaction's or a debt's page sits over this one and Escape reaches both.
      onClose={() => {
        if (nav?.kind === "asset") leave();
      }}
    >
      <Notes ctx={at} a={a} st={st} pawns={pawns} />
      <Figures a={a} st={st} pawns={pawns} asOf={asOf} />
      <Missing st={st} pawns={pawns} />
      <BlockTitle>History</BlockTitle>
      <History ctx={at} a={a} asOf={asOf} />
      <BlockTitle>Upkeep</BlockTitle>
      <Upkeep ctx={at} a={a} />
    </RecordPage>
  );
}

/** An asset's own page: its status and figures, its history and its upkeep. */
export function AssetView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const a = assetById(ctx.data, assetPageId(nav) ?? undefined);
  return a ? <AssetPage key={a.id} ctx={ctx} nav={nav} a={a} /> : null;
}
