import { decimal } from "@/components/money-fields";
import { DateRow, FormError, Hint, TabsRow } from "@/components/ui";
import type { Errors } from "@/lib/errors";
import { type Earn, PERIODS, type Payback, type Period, type Terms } from "@/lib/model";
import type { Cur } from "@/lib/money";
import { FIELD, Row, Rows, Switch } from "@/ui";

/* The terms part of the loan editor: how the deal earns and how it is paid back, as a draft of
   text fields that `draftTerms` turns into the stored `Terms`. */

type Style = "flat" | "declining";

export type TermsDraft = {
  earn: Earn;
  payback: Payback;
  /** Under "Interest each period" with a rate: pay the interest out, or reinvest it. */
  reinvest: boolean;
  rate: string;
  fixed: string;
  total: string;
  period: Period;
  term: string;
  style: Style;
  due: string;
  compound: boolean;
  compoundEvery: Period;
};

const EARN_OPTIONS: { value: Earn; label: string }[] = [
  { value: "none", label: "None" },
  { value: "rate", label: "Rate" },
  { value: "fixed", label: "Fixed" },
  { value: "total", label: "Total" },
];

const PAYBACK_OPTIONS: { value: Payback; label: string }[] = [
  { value: "period", label: "Interest" },
  { value: "equal", label: "Equal" },
  { value: "due", label: "Due date" },
  { value: "whenever", label: "Whenever" },
];

/** The paybacks offered for each way of earning: only what `termsProblem` accepts. */
const PAYBACKS_FOR: Record<Earn, Payback[]> = {
  none: ["equal", "due", "whenever"],
  rate: ["period", "equal", "due", "whenever"],
  fixed: ["period"],
  total: ["equal", "due", "whenever"],
};

const STYLES: { value: Style; label: string }[] = [
  { value: "flat", label: "Flat" },
  { value: "declining", label: "Declining" },
];

const RETURNS: { value: "out" | "in"; label: string }[] = [
  { value: "out", label: "Pay out" },
  { value: "in", label: "Reinvest" },
];

const periodOptions = PERIODS.map((p) => ({ value: p.value, label: p.label }));

const EARN_HINTS: Record<Earn, string> = {
  none: "",
  rate: "A yearly rate on what is owed.",
  fixed: "A fixed amount each period.",
  total: "A fixed total to pay back, interest included.",
};

type FieldErrors = Errors<"earn" | "payback" | "compound">;

const text = (n: number | undefined): string => (n === undefined ? "" : String(n));
const num = (s: string): number | undefined => (s.trim() ? Number(s) : undefined);

const NEW_TERMS: TermsDraft = {
  earn: "none",
  payback: "whenever",
  reinvest: false,
  rate: "",
  fixed: "",
  total: "",
  period: "month",
  term: "12",
  style: "flat",
  due: "",
  compound: false,
  compoundEvery: "year",
};

/** The draft of stored terms, or of a new deal's. A whenever deal that compounds shows as such. */
export function termsDraft(t: Terms | undefined): TermsDraft {
  if (!t) return { ...NEW_TERMS };
  return {
    ...NEW_TERMS,
    earn: t.earn,
    payback: t.payback,
    rate: text(t.rate),
    fixed: text(t.fixed),
    total: text(t.total),
    period: t.period ?? NEW_TERMS.period,
    term: text(t.term) || NEW_TERMS.term,
    style: t.style ?? NEW_TERMS.style,
    due: t.due ?? "",
    compound: t.compound !== undefined,
    compoundEvery: t.compound ?? NEW_TERMS.compoundEvery,
  };
}

const compounding = (d: TermsDraft): Partial<Terms> =>
  d.earn === "rate" && d.compound ? { compound: d.compoundEvery } : {};

/* Reinvesting each period's interest is a whenever deal that compounds every period. */
const PAYBACK_TERMS: Record<Payback, (d: TermsDraft) => Partial<Terms>> = {
  period: (d) =>
    d.earn === "rate" && d.reinvest
      ? { payback: "whenever", compound: d.period }
      : { period: d.period },
  equal: (d) => ({
    period: d.period,
    term: Number(d.term),
    ...(d.earn === "rate" ? { style: d.style } : {}),
  }),
  due: (d) => ({ due: d.due, ...compounding(d) }),
  whenever: compounding,
};

const EARN_TERMS: Record<Earn, (d: TermsDraft) => Partial<Terms>> = {
  none: () => ({}),
  rate: (d) => ({ rate: num(d.rate) }),
  fixed: (d) => ({ fixed: num(d.fixed) }),
  total: (d) => ({ total: num(d.total) }),
};

/** The terms the draft stores, holding only the fields its choices use. */
export function draftTerms(d: TermsDraft): Terms {
  return {
    earn: d.earn,
    payback: d.payback,
    ...EARN_TERMS[d.earn](d),
    ...PAYBACK_TERMS[d.payback](d),
  };
}

/**
 * A new way of earning keeps the payback when it still goes with it, or takes the first that
 * does.
 */
function withEarn(d: TermsDraft, earn: Earn): Partial<TermsDraft> {
  const allowed = PAYBACKS_FOR[earn];
  return { earn, payback: allowed.includes(d.payback) ? d.payback : (allowed[0] ?? "whenever") };
}

const HINTS: Record<Payback, string> = {
  period: "Each period the interest falls due; the base comes back whenever.",
  equal: "The same payment each period, covering interest and base.",
  due: "Everything is paid back once, on the due date.",
  whenever: "No schedule: any interest builds up by days until it is paid.",
};

function NumberRow({
  label,
  value,
  unit,
  onChange,
  error,
}: {
  label: string;
  value: string;
  unit: string;
  onChange: (v: string) => void;
  error: string | undefined;
}) {
  return (
    <Row label={label} error={error}>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        aria-invalid={error ? true : undefined}
        value={value}
        onChange={(event) => onChange(decimal(event.target.value))}
        className={`${FIELD} w-32 text-right tabular-nums`}
      />
      {unit && <span className="text-sm opacity-60">{unit}</span>}
    </Row>
  );
}

type RowsProps = { d: TermsDraft; set: (p: Partial<TermsDraft>) => void; errors: FieldErrors };

function EarnRows({ d, cur, set, errors }: RowsProps & { cur: Cur }) {
  const common = { error: errors.earn };
  return (
    <>
      <TabsRow
        label="Interest"
        value={d.earn}
        options={EARN_OPTIONS}
        onChange={(earn) => set(withEarn(d, earn))}
      />
      {d.earn === "rate" && (
        <NumberRow
          label="Rate"
          value={d.rate}
          unit="%/yr"
          onChange={(rate) => set({ rate })}
          {...common}
        />
      )}
      {d.earn === "fixed" && (
        <NumberRow
          label="Each period"
          value={d.fixed}
          unit={cur}
          onChange={(fixed) => set({ fixed })}
          {...common}
        />
      )}
      {d.earn === "total" && (
        <NumberRow
          label="Total to pay back"
          value={d.total}
          unit={cur}
          onChange={(total) => set({ total })}
          {...common}
        />
      )}
    </>
  );
}

function ScheduleRows({ d, set, errors }: RowsProps) {
  const options = PAYBACK_OPTIONS.filter(
    (o) => PAYBACKS_FOR[d.earn].includes(o.value) || o.value === d.payback,
  );
  const periodic = d.payback === "period" || d.payback === "equal";
  return (
    <>
      {options.length > 1 && (
        <TabsRow
          label="Paid back"
          value={d.payback}
          options={options}
          onChange={(payback) => set({ payback })}
        />
      )}
      {periodic && (
        <TabsRow
          label="Every"
          value={d.period}
          options={periodOptions}
          onChange={(period) => set({ period })}
        />
      )}
      {d.payback === "equal" && (
        <NumberRow
          label="Payments"
          value={d.term}
          unit=""
          onChange={(term) => set({ term })}
          error={errors.payback}
        />
      )}
      {d.payback === "due" && (
        <DateRow
          label="Due date"
          value={d.due}
          onChange={(due) => set({ due })}
          error={errors.payback}
        />
      )}
    </>
  );
}

/** The choices that only a yearly rate has: equal payments' style, reinvesting, compounding. */
function RateRows({ d, set }: Omit<RowsProps, "errors">) {
  if (d.earn !== "rate") return null;
  if (d.payback === "equal") {
    return (
      <TabsRow
        label="Payment style"
        value={d.style}
        options={STYLES}
        onChange={(style) => set({ style })}
      />
    );
  }
  if (d.payback === "period") {
    return (
      <TabsRow
        label="The interest"
        value={d.reinvest ? "in" : "out"}
        options={RETURNS}
        onChange={(v) => set({ reinvest: v === "in" })}
      />
    );
  }
  return (
    <>
      <div className="border-b border-black/5 py-2.5 last:border-b-0 dark:border-white/10">
        <Switch
          label="Compound interest"
          description={d.compound ? "" : "Unpaid interest joins the base each period."}
          checked={d.compound}
          onChange={(compound) => set({ compound })}
        />
      </div>
      {d.compound && (
        <TabsRow
          label="Compounds every"
          value={d.compoundEvery}
          options={periodOptions}
          onChange={(compoundEvery) => set({ compoundEvery })}
        />
      )}
    </>
  );
}

function paybackHint(d: TermsDraft): string {
  if (d.earn === "rate" && d.payback === "period" && d.reinvest) {
    return "Each period's interest joins the base and earns from then on.";
  }
  return HINTS[d.payback];
}

function styleHint(d: TermsDraft): string {
  if (d.earn !== "rate" || d.payback !== "equal") return "";
  return d.style === "flat"
    ? "Flat: interest on the starting amount for the whole term."
    : "Declining: interest on what is still owed.";
}

/** How the deal earns and is paid back; only the fields the choices use are shown. */
export function TermsFields({ cur, ...props }: RowsProps & { cur: Cur }) {
  const { d, set, errors } = props;
  const hints = [EARN_HINTS[d.earn], paybackHint(d), styleHint(d)].filter(Boolean);
  return (
    <>
      <Rows>
        <EarnRows {...props} cur={cur} />
        <ScheduleRows {...props} />
        <RateRows d={d} set={set} />
      </Rows>
      <FormError text={errors.compound} />
      <Hint>{hints.join(" ")}</Hint>
    </>
  );
}
