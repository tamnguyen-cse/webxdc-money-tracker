import { useState } from "react";

import { CrossField } from "@/components/cross-field";
import { DateRow, FormError, Hint } from "@/components/ui";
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
import { FormDialog, Pill, Row, Rows, ask } from "@/ui";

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
  error,
}: {
  g: Group;
  ctx: Ctx;
  draft: CompleteDraft;
  onChange: (next: CompleteDraft) => void;
  error: string | undefined;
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
        <DateRow
          value={draft.date}
          onChange={(date) => onChange({ ...draft, date })}
          error={draft.date ? undefined : error}
        />
        {share > 0 && a && a.currency !== g.currency && (
          <CrossField
            label={`In ${a.name}`}
            cur={a.currency}
            value={draft.amount}
            error={draft.date ? error : undefined}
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
              <Pill colour={colourIn(ctx.data, p.category)}>{p.category || UNCATEGORISED}</Pill>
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
  const stopped = g ? completeProblem(ctx.data, g) : "";
  const problem = g && draft ? completeDraftProblem(ctx.data, g, draft) : "";
  const leave = () => ctx.go(g ? { kind: "group", id: g.id } : null);

  const complete = async () => {
    setTried(true);
    if (!g || !draft || stopped || problem) return;
    const message = completeMessage(ctx.data, g, draft);
    if (!(await ask(`Complete “${g.name}”?`, message, "Complete"))) return;
    leave();
    ctx.change((s) => completeSplit(s, g.id, draft));
    ctx.notify("Split completed");
  };

  return (
    <FormDialog
      open={open && !!g}
      title="Complete split"
      dirty={dirty}
      saveLabel="Complete"
      onSave={() => void complete()}
      onClose={leave}
    >
      {open && tried && <FormError text={stopped} />}
      {g && draft && (
        <Fields
          g={g}
          ctx={ctx}
          draft={draft}
          onChange={setDraft}
          error={tried ? problem : undefined}
        />
      )}
    </FormDialog>
  );
}
