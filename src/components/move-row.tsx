import { Pill } from "@/components/ui";
import {
  type MoveType,
  UNCATEGORISED,
  moveMeta,
  moveSigned,
  moveTitle,
  moveType,
} from "@/lib/ledger";
import { type AppState, type Move, colourIn } from "@/lib/model";
import type { Ctx } from "@/lib/nav";

const MOVE_TONE: Record<MoveType, string> = {
  expense: "text-red-600 dark:text-red-400",
  income: "text-green-700 dark:text-green-400",
  move: "",
};

/** The colour of a move's amount. A sale shows the money received, which is not what it made. */
export const moveTone = (s: AppState, m: Move): string =>
  m.kind === "sell" ? "" : MOVE_TONE[moveType(s, m)];

/**
 * A transaction's row, an `li` for the caller's list; a tap opens its page. `account` is the
 * account page the list is on: the amount is signed from it, and the move's page returns to it.
 */
export function MoveRow({ ctx, m, account }: { ctx: Ctx; m: Move; account?: string }) {
  const spentOrEarned = m.kind === "spend" || m.kind === "income";
  const category = m.category || (spentOrEarned ? UNCATEGORISED : "");
  /* A completed split's transaction shows one pill per part. */
  const categories = m.parts?.length
    ? m.parts.map((p) => p.category || UNCATEGORISED)
    : [category].filter(Boolean);
  return (
    <li>
      <button
        type="button"
        onClick={() => ctx.go({ kind: "move", id: m.id, account })}
        className="flex w-full flex-col gap-1.5 rounded-2xl bg-white px-4 py-3 text-left shadow-sm focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:bg-neutral-900"
      >
        <span className="flex w-full items-baseline justify-between gap-3">
          <span className="min-w-0 truncate font-medium">{moveTitle(ctx.data, m)}</span>
          <span className={`shrink-0 font-semibold tabular-nums ${moveTone(ctx.data, m)}`}>
            {moveSigned(ctx.data, m, account)}
          </span>
        </span>
        {categories.length > 0 && (
          <span className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <Pill key={c} text={c} colour={colourIn(ctx.data, c)} />
            ))}
          </span>
        )}
        <span className="text-sm text-neutral-500">{moveMeta(ctx.data, m)}</span>
        {m.notes && (
          <span className="line-clamp-2 text-sm whitespace-pre-line text-neutral-500">
            {m.notes}
          </span>
        )}
      </button>
    </li>
  );
}
