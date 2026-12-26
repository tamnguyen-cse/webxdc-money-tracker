import { SelectRow } from "@/components/ui";
import { type MoneyDraft, autoRate, convLine, typedAmount } from "@/lib/money-draft";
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
import { FIELD, Row } from "@/ui";

/* An unknown currency in use is listed too, or a select would show no choice instead. */
const codesWith = (...used: Cur[]): Cur[] => [
  ...CUR_CODES,
  ...new Set(used.filter((c) => !isCur(c))),
];

export const curOptions = (...used: Cur[]): { value: Cur; label: string }[] =>
  codesWith(...used).map((c) => ({ value: c, label: curLabel(c) }));

export const SEARCH_CURRENCIES = "Search currencies…";

/** The currency a record is kept in, or once it is fixed just its name. */
export function CurrencyRow({
  value,
  locked = false,
  onChange,
}: {
  value: Cur;
  locked?: boolean;
  /** Left out when it is locked. */
  onChange?: (cur: Cur) => void;
}) {
  if (locked) return <Row label="Currency">{curLabel(value)}</Row>;
  return (
    <SelectRow
      label="Currency"
      value={value}
      onChange={(v) => onChange?.(v as Cur)}
      options={curOptions(value)}
      search={SEARCH_CURRENCIES}
    />
  );
}

/* A problem of the amount block belongs to the rate once the amount itself can be read. */
const isRateProblem = (d: MoneyDraft, cur: Cur): boolean =>
  d.inCur !== cur && !calcInvalid(d.text) && typedAmount(d) > 0 && !(Number(d.rate) > 0);

type Props = {
  draft: MoneyDraft;
  cur: Cur;
  rates: Rates | null;
  onChange: (next: MoneyDraft) => void;
  error?: string | undefined;
};

type AmountProps = {
  text: string;
  /** The currency it is typed in. */
  cur: Cur;
  onChange: (text: string) => void;
  error?: string | undefined;
};

/** An amount as typed: a formula such as 12.5+8 works, and its result shows under it. */
export function AmountRow({ text, cur, onChange, error }: AmountProps) {
  const bad = calcInvalid(text);
  const read = commaRead(text, cur);
  const result = read || (!bad && hasOp(text) ? `= ${calc(text)}` : "");
  return (
    <Row label="Amount" error={error}>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
        aria-label="Amount"
        aria-invalid={bad || !!error || undefined}
        placeholder="0.00"
        value={text}
        onChange={(event) => onChange(calcClean(event.target.value))}
        className={`${FIELD} w-32 text-right tabular-nums`}
      />
      <span className="text-sm opacity-60">{cur}</span>
      {result && <span className="w-full text-sm tabular-nums opacity-70">{result}</span>}
    </Row>
  );
}

/** The currency the amount was paid in and, when that is not `cur`, the rate and what is kept. */
export function PaidInRows({ draft, cur, rates, onChange, error }: Props) {
  return (
    <>
      <SelectRow
        label="Paid in"
        value={draft.inCur}
        options={curOptions(draft.inCur, cur)}
        search={SEARCH_CURRENCIES}
        onChange={(v) =>
          onChange(autoRate({ ...draft, inCur: v as Cur, rateSet: false }, cur, rates))
        }
      />
      {draft.inCur !== cur && (
        <>
          <Row label={`1 ${draft.inCur} =`} error={error}>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              aria-label="Exchange rate"
              aria-invalid={error ? true : undefined}
              placeholder="rate"
              value={draft.rate}
              onChange={(event) =>
                onChange({ ...draft, rate: decimal(event.target.value), rateSet: true })
              }
              className={`${FIELD} w-32 text-right tabular-nums`}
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

/** A number as typed, with a comma read as the decimal point. */
export const decimal = (text: string): string => text.trim().replace(",", ".");

/**
 * The amount of a split's expense, and the currency it was paid in once that is not the split's
 * own: the form has little room, so it keeps that choice elsewhere (`PaidInRows`).
 */
export function MoneyFields(props: Props) {
  const { draft, cur, onChange, error } = props;
  const rate = !!error && isRateProblem(draft, cur);
  return (
    <>
      <AmountRow
        text={draft.text}
        cur={draft.inCur}
        onChange={(text) => onChange({ ...draft, text })}
        error={rate ? undefined : error}
      />
      {draft.inCur !== cur && <PaidInRows {...props} error={rate ? error : undefined} />}
    </>
  );
}
