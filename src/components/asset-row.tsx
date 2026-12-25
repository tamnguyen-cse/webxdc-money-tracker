import { ASSET_STATUS, runDeleteAsset } from "@/components/asset-view";
import { Dot } from "@/components/ui";
import { assetState, buyOf, endOf, openPawns } from "@/lib/assets";
import { dealState } from "@/lib/deals";
import { shortDate } from "@/lib/loans";
import type { Account, AppState } from "@/lib/model";
import { moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import { Pill, RowCard } from "@/ui";

/** What it was bought for, or its result once sold or lost; "—" while a record is missing. */
export function assetFigure(s: AppState, a: Account, asOf: string): string {
  const { status, buy, result } = assetState(s, a, asOf);
  const ended = status === "sold" || status === "lost";
  const value = ended ? result : buy;
  if (value === null) return "—";
  return (ended && value > 0 ? "+" : "") + moneyMinor(value, a.currency);
}

function pawnDue(s: AppState, id: string, asOf: string): string {
  const states = openPawns(s, id, asOf).map((l) => dealState(l, asOf));
  if (states.some((st) => st.overdueCount > 0)) return "pawn overdue";
  const next = states.flatMap((st) => (st.next ? [st.next.date] : [])).sort()[0];
  return next ? `pawn due ${shortDate(next, asOf)}` : "";
}

/** The estimate and the pawn's due date; else since when it is yours, or when it ended. */
export function assetLine(s: AppState, a: Account, asOf: string): string {
  const { status, ifSold } = assetState(s, a, asOf);
  const end = endOf(s, a.id);
  const bought = buyOf(s, a.id)?.date;
  const parts = [
    end?.date ? `${status} ${shortDate(end.date, asOf)}` : "",
    ifSold === null ? "" : `about ${moneyMinor(ifSold, a.currency)} if sold now`,
    pawnDue(s, a.id, asOf),
  ];
  const line = parts.filter(Boolean).join(" · ");
  return line || (bought && !end ? `since ${shortDate(bought, asOf)}` : "");
}

type RowProps = {
  asset: Account;
  ctx: Ctx;
  asOf: string;
  /** Its group's name, where the list does not say it. */
  group?: string | undefined;
};

/** An asset's card in a list; it opens the asset's page. */
export function AssetRow({ asset, ctx, asOf, group }: RowProps) {
  const { text, colour } = ASSET_STATUS[assetState(ctx.data, asset, asOf).status];
  const line = [group, assetLine(ctx.data, asset, asOf)].filter(Boolean).join(" · ");
  return (
    <RowCard
      name={asset.name}
      onOpen={() => ctx.go({ kind: "asset", id: asset.id })}
      onDelete={() => void runDeleteAsset(ctx, asset)}
    >
      <span className="flex w-full items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-center gap-1.5 font-semibold">
          <Dot colour={asset.color} />
          <span className="truncate">{asset.name}</span>
        </span>
        <span className="shrink-0 font-semibold tabular-nums">
          {assetFigure(ctx.data, asset, asOf)}
        </span>
      </span>
      <span className="flex">
        <Pill colour={colour}>{text}</Pill>
      </span>
      {line && <span className="text-sm text-neutral-500">{line}</span>}
    </RowCard>
  );
}
