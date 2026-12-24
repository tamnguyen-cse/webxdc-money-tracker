import { useState } from "react";

import { ask } from "@/components/ask";
import { CrossField } from "@/components/cross-field";
import { Sheet } from "@/components/sheet";
import { Hint, Pill, Row, Rows, fieldClass } from "@/components/ui";
import { accountName } from "@/lib/accounts";
import {
  type CompleteDraft,
  completeDraftProblem,
  completeProblem,
  completeSplit,
  coverOf,
  coveredTotal,
  newCompleteDraft,
} from "@/lib/covering";
import { UNCATEGORISED } from "@/lib/ledger";
import { type AppState, type Group, colourIn } from "@/lib/model";
import { moneyMinor } from "@/lib/money";
import { type Ctx, type Nav, useLatest } from "@/lib/nav";
import { myParts, myShare } from "@/lib/splits";
import { GlassDialogClose } from "@/ui";

/* Completing at a zero share removes a transaction left from an earlier completion. */
const hasTransaction = (data: AppState, g: Group): boolean =>
  data.moves.some((m) => m.split === g.id);

/* The alert before completing; the amount is what leaves the account, in its currency. */
export function completeMessage(data: AppState, g: Group, d: CompleteDraft): string {
  const warning = "It will be archived and can’t be reopened.";
  const a = coverOf(data, g);
  if (!myShare(g)) {
    return hasTransaction(data, g) ? `${warning} Its earlier transaction is removed.` : warning;
  }
  if (!a) return warning;
  const spent = moneyMinor(coveredTotal(g, a, d), a.currency);
  return `${warning} ${spent} is spent from ${a.name}.`;
}

function Fields({
  g,
  ctx,
  draft,
  onChange,
}: {
  g: Group;
  ctx: Ctx;
  draft: CompleteDraft;
  onChange: (next: CompleteDraft) => void;
}) {
  const share = myShare(g);
  const a = coverOf(ctx.data, g);
  return (
    <>
      <Rows>
        {share > 0 && (
          <>
            <Row label="Your share">{moneyMinor(share, g.currency)}</Row>
            <Row label="Paid from">{accountName(ctx.data, g.account)}</Row>
          </>
        )}
        <Row label="Date">
          <input
            type="date"
            aria-label="Date"
            value={draft.date}
            onChange={(event) => onChange({ ...draft, date: event.target.value })}
            className={fieldClass}
          />
        </Row>
        {share > 0 && a && a.currency !== g.currency && (
          <CrossField
            label={`In ${a.name}`}
            cur={a.currency}
            value={draft.amount}
            onChange={(amount) => onChange({ ...draft, amount })}
          />
        )}
      </Rows>
      {share > 0 ? (
        <Rows>
          {myParts(g).map((p) => (
            <div
              key={p.category}
              className="flex min-h-12 items-center justify-between gap-3 border-b border-black/5 py-1.5 last:border-b-0 dark:border-white/10"
            >
              <Pill text={p.category || UNCATEGORISED} colour={colourIn(ctx.data, p.category)} />
              <span className="shrink-0 tabular-nums">{moneyMinor(p.c, g.currency)}</span>
            </div>
          ))}
        </Rows>
      ) : (
        <Hint>
          {hasTransaction(ctx.data, g)
            ? "Your share is now zero, so its earlier transaction is removed."
            : "Your share is zero, so no transaction is added."}
        </Hint>
      )}
    </>
  );
}

export function CompletePane({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "group-complete" ? n : null));
  const g = ctx.data.groups.find((x) => x.id === value?.id);
  const fresh = () => (g ? newCompleteDraft(ctx.data, g, ctx.rates) : null);
  const [forNav, setForNav] = useState(value);
  // the draft as opened: rates arriving later must not make an untouched one dirty
  const [opened, setOpened] = useState<CompleteDraft | null>(fresh);
  const [draft, setDraft] = useState(opened);
  const [tried, setTried] = useState(false);
  if (value !== forNav) {
    setForNav(value);
    const next = fresh();
    setOpened(next);
    setDraft(next);
    setTried(false);
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(opened);
  const problem =
    g && draft ? completeProblem(ctx.data, g) || completeDraftProblem(ctx.data, g, draft) : "";

  const complete = async () => {
    setTried(true);
    if (!g || !draft) return;
    if (problem) throw new Error(problem);
    const yes = await ask(`Complete “${g.name}”?`, completeMessage(ctx.data, g, draft), "Complete");
    // a throw keeps the pane open; nothing is shown for it
    if (!yes) throw new Error("declined");
    ctx.change((s) => completeSplit(s, g.id, draft));
    ctx.notify("Split completed");
  };

  return (
    <Sheet
      open={open && !!g}
      title="Complete Split"
      dirty={dirty}
      initialFocus="content"
      onClose={() => ctx.go(g ? { kind: "group", id: g.id } : null)}
      footer={
        <>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassDialogClose variant="solid" value="complete" action={complete}>
            Complete
          </GlassDialogClose>
        </>
      }
    >
      {g && draft && (
        <>
          <Fields g={g} ctx={ctx} draft={draft} onChange={setDraft} />
          {tried && problem && (
            <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
              {problem}
            </p>
          )}
        </>
      )}
    </Sheet>
  );
}
