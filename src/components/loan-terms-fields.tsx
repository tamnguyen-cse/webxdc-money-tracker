import { Hint, Row, Rows, Segmented, Select, fieldClass } from "@/components/ui";
import { type Earn, PERIODS, type Payback, type Period, type Terms } from "@/lib/model";
import type { Cur } from "@/lib/money";
import { Switch } from "@/ui";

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
  { value: "rate", label: "Yearly rate" },
  { value: "fixed", label: "Fixed amount per period" },
  { value: "total", label: "Fixed total" },
];

const PAYBACK_OPTIONS: { value: Payback; label: string }[] = [
  { value: "period", label: "Interest each period" },
  { value: "equal", label: "Equal payments" },
  { value: "due", label: "At a due date" },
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
}: {
  label: string;
  value: string;
  unit: string;
  onChange: (v: string) => void;
}) {
  return (
    <Row label={label}>
      <input
        type="number"
        step="any"
        min="0"
        inputMode="decimal"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${fieldClass} w-32 text-right tabular-nums`}
      />
      <span className="w-10 text-left text-sm opacity-60">{unit}</span>
    </Row>
  );
}

function EarnRows({
  d,
  cur,
  set,
}: {
  d: TermsDraft;
  cur: Cur;
  set: (p: Partial<TermsDraft>) => void;
}) {
  return (
    <>
      <Row label="Earns">
        <Select
          label="How it earns"
          value={d.earn}
          options={EARN_OPTIONS}
          onChange={(v) => set(withEarn(d, v as Earn))}
        />
      </Row>
      {d.earn === "rate" && (
        <NumberRow label="Rate" value={d.rate} unit="%/yr" onChange={(rate) => set({ rate })} />
      )}
      {d.earn === "fixed" && (
        <NumberRow
          label="Each period"
          value={d.fixed}
          unit={cur}
          onChange={(fixed) => set({ fixed })}
        />
      )}
      {d.earn === "total" && (
        <NumberRow
          label="Total to pay back"
          value={d.total}
          unit={cur}
          onChange={(total) => set({ total })}
        />
      )}
    </>
  );
}

function ScheduleRows({ d, set }: { d: TermsDraft; set: (p: Partial<TermsDraft>) => void }) {
  const options = PAYBACK_OPTIONS.filter(
    (o) => PAYBACKS_FOR[d.earn].includes(o.value) || o.value === d.payback,
  );
  const periodic = d.payback === "period" || d.payback === "equal";
  return (
    <>
      <Row label="Paid back">
        <Select
          label="How it is paid back"
          value={d.payback}
          options={options}
          onChange={(v) => set({ payback: v as Payback })}
        />
      </Row>
      {periodic && (
        <Row label="Every">
          <Select
            label="How often"
            value={d.period}
            options={periodOptions}
            onChange={(v) => set({ period: v as Period })}
          />
        </Row>
      )}
      {d.payback === "equal" && (
        <NumberRow label="Payments" value={d.term} unit="" onChange={(term) => set({ term })} />
      )}
      {d.payback === "due" && (
        <Row label="Due date">
          <input
            type="date"
            aria-label="Due date"
            value={d.due}
            onChange={(event) => set({ due: event.target.value })}
            className={fieldClass}
          />
        </Row>
      )}
    </>
  );
}

/** The choices that only a yearly rate has: equal payments' style, reinvesting, compounding. */
function RateChoices({ d, set }: { d: TermsDraft; set: (p: Partial<TermsDraft>) => void }) {
  if (d.earn !== "rate") return null;
  if (d.payback === "equal") {
    return (
      <Segmented
        label="Payment style"
        value={d.style}
        options={STYLES}
        onChange={(style) => set({ style })}
      />
    );
  }
  if (d.payback === "period") {
    return (
      <Segmented
        label="The interest"
        value={d.reinvest ? "in" : "out"}
        options={RETURNS}
        onChange={(v) => set({ reinvest: v === "in" })}
      />
    );
  }
  return (
    <>
      <Switch
        label="Compound interest"
        description={d.compound ? "" : "Unpaid interest joins the base each period."}
        checked={d.compound}
        onChange={(compound) => set({ compound })}
      />
      {d.compound && (
        <Rows>
          <Row label="Compounds every">
            <Select
              label="How often interest compounds"
              value={d.compoundEvery}
              options={periodOptions}
              onChange={(v) => set({ compoundEvery: v as Period })}
            />
          </Row>
        </Rows>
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
export function TermsFields({
  d,
  cur,
  set,
}: {
  d: TermsDraft;
  cur: Cur;
  set: (p: Partial<TermsDraft>) => void;
}) {
  const hint = styleHint(d);
  return (
    <>
      <Rows>
        <EarnRows d={d} cur={cur} set={set} />
        <ScheduleRows d={d} set={set} />
      </Rows>
      <Hint>{paybackHint(d)}</Hint>
      <RateChoices d={d} set={set} />
      {hint && <Hint>{hint}</Hint>}
    </>
  );
}
