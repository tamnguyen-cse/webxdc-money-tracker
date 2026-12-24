import { today } from "@/lib/model";
import type { Ctx } from "@/lib/nav";
import { type Warning, debtWarning, personWarnings, undatedDebts } from "@/lib/warnings";
import { Line } from "@/ui";

const WarningIcon = () => (
  <Line className="mt-0.5 size-4 shrink-0 text-amber-300" strokeWidth={2.2}>
    <path d="M12 4 2.8 19.5h18.4z" />
    <path d="M12 10v4M12 16.8h.01" />
  </Line>
);

function WarningLine({ text, warn }: Warning) {
  if (!warn) return <p className="px-1 text-sm break-words text-white">{text}</p>;
  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-2xl bg-black/35 px-3 py-2 text-sm font-medium text-white"
    >
      <WarningIcon />
      <p className="min-w-0 break-words">{text}</p>
    </div>
  );
}

/** What to watch, on the Finances band: debts falling due, then depending on one person. */
export function FinancesWarnings({ ctx }: { ctx: Ctx }) {
  const { data, rates } = ctx;
  const asOf = today();
  const debts = debtWarning(data, rates, asOf);
  const undated = undatedDebts(data, asOf);
  const people = personWarnings(data, rates, asOf);
  if (!debts && !undated && !people.length) return null;
  return (
    <div className="flex flex-col gap-2">
      {debts && <WarningLine {...debts} />}
      {undated && <p className="px-1 text-xs break-words text-white/90">{undated}</p>}
      {people.map((w) => (
        <WarningLine key={w.text} {...w} />
      ))}
    </div>
  );
}
