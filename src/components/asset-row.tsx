import { ASSET_STATUS, runDeleteAsset } from "@/components/asset-view";
import { Pill } from "@/components/ui";
import { assetState, buyOf, endOf, openPawns } from "@/lib/assets";
import { dealState } from "@/lib/deals";
import { shortDate } from "@/lib/loans";
import type { Account, AppState } from "@/lib/model";
import { moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import { CloseIcon } from "@/ui";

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

/** An asset in the Finances list; it opens the asset's page. */
export function AssetRow({ asset, ctx, asOf }: { asset: Account; ctx: Ctx; asOf: string }) {
  const { text, colour } = ASSET_STATUS[assetState(ctx.data, asset, asOf).status];
  const line = assetLine(ctx.data, asset, asOf);
  return (
    <li className="group relative">
      <button
        type="button"
        onClick={() => ctx.go({ kind: "asset", id: asset.id })}
        className="flex w-full flex-col gap-1.5 rounded-2xl bg-white px-4 py-3 pr-12 text-left shadow-sm focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:bg-neutral-900"
      >
        <span className="flex w-full items-baseline justify-between gap-3">
          <span className="flex min-w-0 items-center gap-1.5 font-medium">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: `var(--tag-${asset.color}-tx)` }}
            />
            <span className="truncate">{asset.name}</span>
          </span>
          <span className="shrink-0 font-medium tabular-nums">
            {assetFigure(ctx.data, asset, asOf)}
          </span>
        </span>
        <span className="flex">
          <Pill text={text} colour={colour} />
        </span>
        {line && <span className="text-sm text-neutral-500">{line}</span>}
      </button>
      <button
        type="button"
        aria-label={`Delete ${asset.name}`}
        title="Delete"
        onClick={() => void runDeleteAsset(ctx, asset)}
        className="absolute top-2 right-2 grid size-8 place-items-center rounded-full text-neutral-400 opacity-100 hover:bg-black/5 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 dark:hover:bg-white/10 [@media(hover:none)]:opacity-100 [&_svg]:size-4"
      >
        <CloseIcon />
      </button>
    </li>
  );
}
