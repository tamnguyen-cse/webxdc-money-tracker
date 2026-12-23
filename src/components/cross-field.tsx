import { Row, fieldClass } from "@/components/ui";
import { type Cur, calc, calcClean, calcInvalid, hasOp } from "@/lib/money";

/** The amount on the other side of a currency change, in `cur`: a formula such as 12.5+8 works. */
export function CrossField({
  label,
  cur,
  value,
  onChange,
}: {
  label: string;
  cur: Cur;
  value: string;
  onChange: (text: string) => void;
}) {
  const bad = calcInvalid(value);
  const result = !bad && hasOp(value) ? `= ${calc(value)}` : "";
  return (
    <Row label={label}>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
        aria-label={label}
        aria-invalid={bad || undefined}
        placeholder="0.00"
        value={value}
        onChange={(event) => onChange(calcClean(event.target.value))}
        className={`${fieldClass} w-28 text-right tabular-nums`}
      />
      <span className="text-sm opacity-60">{cur}</span>
      {result && <span className="text-sm tabular-nums">{result}</span>}
    </Row>
  );
}
