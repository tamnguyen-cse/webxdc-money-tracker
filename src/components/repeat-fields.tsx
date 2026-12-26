import { DateRow, Hint, SelectRow } from "@/components/ui";
import { type Errors, errorsOf } from "@/lib/errors";
import { shortDate } from "@/lib/loans";
import { EVERIES, type Every, type Repeat, today } from "@/lib/model";
import { type Plan, isEnded, nextOnSaving } from "@/lib/repeats";
import { Rows, Switch } from "@/ui";

/** How a transaction repeats, in its editor; `every` is "" for never. */
export type RepeatDraft = { every: "" | Every; end: string; varies: boolean };

export const NEVER: RepeatDraft = { every: "", end: "", varies: false };

export const repeatDraftOf = (r: Repeat): RepeatDraft => ({
  every: r.every,
  end: r.end ?? "",
  varies: !!r.varies,
});

export const planOf = (id: string, every: Every, d: RepeatDraft): Plan => ({
  id,
  every,
  varies: d.varies,
  ...(d.end ? { end: d.end } : {}),
});

/** What stops Save: an item that would end before it is next due. */
export function repeatErrors(d: RepeatDraft, next: string): Errors<"end"> {
  const early = !!d.every && !!d.end && d.end < next;
  return errorsOf({ end: early ? `Pick a date from ${next} on, when it is next due.` : "" });
}

/** As `repeatErrors`, but one that has ended may keep its end and next date as they are. */
export function editErrors(r: Repeat, d: RepeatDraft, next: string): Errors<"end"> {
  const asItWas = isEnded(r) && d.end === r.end && next === r.next;
  return asItWas ? {} : repeatErrors(d, next);
}

/** What saving a transaction dated `date` will do; "" when it does not repeat. */
export function repeatHint(d: RepeatDraft, date: string, asOf: string): string {
  if (!d.every || !date) return "";
  const next = shortDate(nextOnSaving(date, d.every, asOf), asOf);
  const when = date > asOf ? `Not added yet: the first one is on ${next}.` : `Next on ${next}.`;
  return d.varies
    ? `${when} You are asked for the amount in Daily.`
    : `${when} It is added when you open the app.`;
}

const OPTIONS = [{ value: "", label: "Never" }, ...EVERIES];

type Props = {
  draft: RepeatDraft;
  set: (patch: Partial<RepeatDraft>) => void;
  errors: Errors<"end">;
  /** Offers Never: only while it is being set up. */
  never?: boolean;
  hint: string;
};

/** How often it comes, when it ends, and whether its amount varies. */
export function RepeatFields({ draft, set, errors, never = false, hint }: Props) {
  return (
    <>
      <Rows>
        <SelectRow
          label="Repeat"
          value={draft.every}
          onChange={(every) => set({ every: every as RepeatDraft["every"] })}
          options={never ? OPTIONS : EVERIES}
        />
        {draft.every && (
          <DateRow
            label="Ends (optional)"
            value={draft.end}
            min={today()}
            onChange={(end) => set({ end })}
            error={errors.end}
          />
        )}
      </Rows>
      {draft.every && (
        <Switch
          label="Amount varies"
          description={draft.varies ? "You enter it each time." : ""}
          checked={draft.varies}
          onChange={(varies) => set({ varies })}
        />
      )}
      {hint && <Hint>{hint}</Hint>}
    </>
  );
}
