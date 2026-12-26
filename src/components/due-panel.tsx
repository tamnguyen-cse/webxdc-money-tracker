import type { ReactNode } from "react";

import { itemAmount, itemPlace, itemTitle, runSkip } from "@/components/repeat-view";
import { Panel, SectionTitle } from "@/components/ui";
import { accountName } from "@/lib/accounts";
import { moveSigned, moveTitle } from "@/lib/ledger";
import { shortDate } from "@/lib/loans";
import { type Move, type Repeat, today } from "@/lib/model";
import type { Ctx } from "@/lib/nav";
import { dueNow, waitReason } from "@/lib/repeats";

type LineProps = { title: string; amount: string; detail: string; onOpen: () => void };

function Line({ title, amount, detail, onOpen }: LineProps) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-11 w-full items-start justify-between gap-3 rounded-lg py-2 text-left outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[#3291FF]"
    >
      <span className="min-w-0">
        <span className="block truncate font-medium">{title}</span>
        <span className="block text-sm text-neutral-500 dark:text-neutral-400">{detail}</span>
      </span>
      <span className="shrink-0 tabular-nums">{amount}</span>
    </button>
  );
}

function SmallButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-10 grow rounded-xl bg-current/8 px-3 font-medium whitespace-nowrap"
    >
      {children}
    </button>
  );
}

const LINES = "flex flex-col divide-y divide-black/5 dark:divide-white/10";

/* The transactions still here of those added on their own; one deleted since has no line. */
function Added({ ctx, asOf }: { ctx: Ctx; asOf: string }) {
  const ids = new Set(ctx.added);
  const list = ctx.data.moves.filter((m) => ids.has(m.id));
  if (!list.length) return null;
  const place = (m: Move) =>
    [m.from, m.to].flatMap((id) => (id ? [accountName(ctx.data, id)] : [])).join(" to ");
  return (
    <Panel>
      <SectionTitle>Added while you were away</SectionTitle>
      <div className={`${LINES} max-h-80 overflow-y-auto px-1`}>
        {list.map((m) => (
          <Line
            key={m.id}
            title={moveTitle(ctx.data, m) || "Transaction"}
            amount={moveSigned(ctx.data, m)}
            detail={`${shortDate(m.date, asOf)} · ${place(m)}`}
            onOpen={() => ctx.go({ kind: "move", id: m.id })}
          />
        ))}
      </div>
      <div className="mt-2 flex">
        <SmallButton onClick={ctx.dismissAdded}>OK</SmallButton>
      </div>
    </Panel>
  );
}

function DueItem({ ctx, r, asOf }: { ctx: Ctx; r: Repeat; asOf: string }) {
  const why = waitReason(ctx.data, r);
  const enter = () => ctx.go({ kind: "move-edit", id: null, fromView: false, due: r.id });
  return (
    <div className="pb-2 last:pb-0">
      <Line
        title={itemTitle(ctx.data, r)}
        amount={itemAmount(ctx.data, r)}
        detail={`${shortDate(r.next, asOf)} · ${why || itemPlace(ctx.data, r)}`}
        onOpen={() => ctx.go({ kind: "repeat", id: r.id })}
      />
      <div className="flex gap-2">
        {!why && <SmallButton onClick={enter}>Enter amount</SmallButton>}
        <SmallButton onClick={() => runSkip(ctx, r)}>Skip</SmallButton>
      </div>
    </div>
  );
}

/** Above the accounts in Daily: what was added on its own, then what waits for the user. */
export function DuePanel({ ctx }: { ctx: Ctx }) {
  const asOf = today();
  const due = dueNow(ctx.data, asOf);
  const shown = new Set(ctx.added);
  if (!due.length && !ctx.data.moves.some((m) => shown.has(m.id))) return null;
  return (
    <div className="mb-3 flex flex-col gap-3">
      <Added ctx={ctx} asOf={asOf} />
      {due.length > 0 && (
        <Panel>
          <SectionTitle>Due now</SectionTitle>
          <div className={`${LINES} px-1`}>
            {due.map((r) => (
              <DueItem key={r.id} ctx={ctx} r={r} asOf={asOf} />
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
