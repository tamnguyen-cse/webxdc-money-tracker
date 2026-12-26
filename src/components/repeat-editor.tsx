import { useState } from "react";

import { MoveFields } from "@/components/move-sheets";
import { RepeatFields, planOf, repeatDraftOf, repeatErrors } from "@/components/repeat-fields";
import { firstError } from "@/lib/errors";
import { type Repeat, today } from "@/lib/model";
import {
  type MoveDraft,
  contentOf,
  draftMove,
  moveDraftErrors,
  moveDraftOf,
  patchDraft,
} from "@/lib/move-draft";
import { type Ctx, type Nav, fromPage, underOf } from "@/lib/nav";
import { editItem, firstFrom, isEnded, itemOf, occurrence } from "@/lib/repeats";
import { EditorPage } from "@/ui";

/* One that has ended goes on from today when its end is taken off: what it missed since is not
   filled in. */
const startDate = (r: Repeat): string =>
  isEnded(r) && r.next < today() ? firstFrom(r, today()) : r.next;

function ItemEditorPage({ ctx, nav, r }: { ctx: Ctx; nav: Nav; r: Repeat }) {
  // the draft as opened: rates arriving later must not make an untouched one dirty
  const [opened] = useState(() => ({
    move: moveDraftOf(ctx.data, occurrence(r, startDate(r)), ctx.rates),
    plan: repeatDraftOf(r),
  }));
  const [draft, setDraft] = useState(opened.move);
  const [plan, setPlan] = useState(opened.plan);
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<MoveDraft>) =>
    setDraft((d) => patchDraft(ctx.data, d, patch, ctx.rates));
  const dirty =
    contentOf(draft) !== contentOf(opened.move) ||
    JSON.stringify(plan) !== JSON.stringify(opened.plan);
  const errors = moveDraftErrors(ctx.data, draft);
  if (draft.date && draft.date !== opened.move.date && draft.date < today()) {
    errors.date = "Pick a date from today on.";
  }
  const planErrors = repeatErrors(plan, draft.date);
  const leave = () => ctx.go(fromPage({ kind: "repeat", id: r.id }, underOf(nav)));

  const save = () => {
    setTried(true);
    if (firstError(errors) || firstError(planErrors) || !plan.every) return;
    if (dirty) {
      const next = draftMove(ctx.data, draft, r.id);
      const how = planOf(r.id, plan.every, plan);
      ctx.change((s) => editItem(s, next, how));
      ctx.notify("Repeating transaction saved");
    }
    leave();
  };

  return (
    <EditorPage crumb="Repeating / Edit" dirty={dirty} onSave={save} onClose={leave}>
      <MoveFields
        ctx={ctx}
        draft={draft}
        set={set}
        errors={tried ? errors : {}}
        record={occurrence(r, r.next)}
        dateLabel="Next date"
      >
        <RepeatFields
          draft={plan}
          set={(patch) => setPlan((d) => ({ ...d, ...patch }))}
          errors={tried ? planErrors : {}}
          hint="Changes only what comes later. The transactions it made stay as they are."
        />
      </MoveFields>
    </EditorPage>
  );
}

/** The editor page of a repeating item. */
export function RepeatEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const r = itemOf(ctx.data, nav?.kind === "repeat-edit" ? nav.id : undefined);
  return r ? <ItemEditorPage key={r.id} ctx={ctx} nav={nav} r={r} /> : null;
}
