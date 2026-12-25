import { type Cur, calc, calcClean, calcInvalid, commaRead, hasOp } from "@/lib/money";
import { FIELD, FieldError } from "@/ui";

/**
 * The amount on the other side of a currency change, in `cur`: a formula such as 12.5+8 works.
 * It draws its own row, as `Row`'s label never shrinks and this one holds an account's name.
 */
export function CrossField({
  label,
  cur,
  value,
  onChange,
  error,
}: {
  label: string;
  cur: Cur;
  value: string;
  onChange: (text: string) => void;
  error?: string | undefined;
}) {
  const bad = calcInvalid(value);
  const sum = !bad && hasOp(value) ? `= ${calc(value)}` : "";
  const result = commaRead(value, cur) || sum;
  return (
    <div className="border-b border-black/5 py-1.5 last:border-b-0 dark:border-white/10">
      <div className="flex min-h-10 items-center justify-between gap-3">
        <span className="min-w-0 truncate text-sm text-neutral-500 dark:text-neutral-400">
          {label}
        </span>
        <div className="flex shrink-0 items-center justify-end gap-1.5 text-right">
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="done"
            aria-label={label}
            aria-invalid={bad || !!error || undefined}
            placeholder="0.00"
            value={value}
            onChange={(event) => onChange(calcClean(event.target.value))}
            className={`${FIELD} w-28 text-right tabular-nums`}
          />
          <span className="text-sm opacity-60">{cur}</span>
        </div>
      </div>
      {result && <p className="pb-1 text-right text-sm tabular-nums opacity-70">{result}</p>}
      {error && (
        <div className="pb-1 text-right">
          <FieldError>{error}</FieldError>
        </div>
      )}
    </div>
  );
}
