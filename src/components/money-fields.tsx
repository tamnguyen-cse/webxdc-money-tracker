import { Row, Select, fieldClass } from "@/components/ui";
import { type MoneyDraft, autoRate, convLine } from "@/lib/money-draft";
import {
  CUR_CODES,
  type Cur,
  type Rates,
  calc,
  calcClean,
  calcInvalid,
  commaRead,
  curLabel,
  hasOp,
  isCur,
} from "@/lib/money";

/* An unknown currency in use is listed too, or a select would show the first one instead. */
const codesWith = (...used: Cur[]): Cur[] => [
  ...CUR_CODES,
  ...new Set(used.filter((c) => !isCur(c))),
];

export const curOptions = (value: Cur): { value: Cur; label: string }[] =>
  codesWith(value).map((c) => ({ value: c, label: curLabel(c) }));

/**
 * The amount rows of an editor: the amount (a formula such as 12.5+8 works), the currency it was
 * paid in, and, when that is not `cur`, the rate and what is kept.
 */
export function MoneyFields({
  draft,
  cur,
  rates,
  onChange,
}: {
  draft: MoneyDraft;
  cur: Cur;
  rates: Rates | null;
  onChange: (next: MoneyDraft) => void;
}) {
  const bad = calcInvalid(draft.text);
  const read = commaRead(draft.text, draft.inCur);
  const result = !bad && hasOp(draft.text) ? `= ${calc(draft.text)}` : "";
  return (
    <>
      <Row label="Amount">
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="done"
          aria-label="Amount"
          aria-invalid={bad || undefined}
          title={read || result}
          placeholder="0.00"
          value={draft.text}
          onChange={(event) => onChange({ ...draft, text: calcClean(event.target.value) })}
          className={`${fieldClass} w-28 text-right tabular-nums`}
        />
        <Select
          label="Currency of the amount"
          value={draft.inCur}
          options={codesWith(draft.inCur, cur).map((c) => ({ value: c, label: c }))}
          onChange={(v) =>
            onChange(autoRate({ ...draft, inCur: v as Cur, rateSet: false }, cur, rates))
          }
        />
      </Row>
      {read ? (
        <Row label="Read as">
          <span className="tabular-nums">{read}</span>
        </Row>
      ) : (
        result && (
          <Row label="Adds up to">
            <span className="tabular-nums">{result.slice(2)}</span>
          </Row>
        )
      )}
      {draft.inCur !== cur && (
        <>
          <Row label={`1 ${draft.inCur} =`}>
            <input
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              aria-label="Exchange rate"
              placeholder="rate"
              value={draft.rate}
              onChange={(event) => onChange({ ...draft, rate: event.target.value, rateSet: true })}
              className={`${fieldClass} w-28 text-right tabular-nums`}
            />
            <span className="text-sm opacity-60">{cur}</span>
          </Row>
          <Row label="Kept">
            <span className="text-sm">{convLine(draft, cur)}</span>
          </Row>
        </>
      )}
    </>
  );
}
