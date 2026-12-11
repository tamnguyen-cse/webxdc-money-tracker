import { useState } from "react";

import { ChevronIcon, ChevronLeftIcon } from "@/components/icons";
import { plural, today } from "@/lib/model";

/* Dated records as a month grid, not a long list: a day's tint shows how many entries it has,
   and picking a day lists them under the grid. */

export type DayEntry = { key: string; label: string; right: string; onOpen: () => void };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function shiftMonth(ym: string, n: number): string {
  const [y = 0, m = 1] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** The newest day in `month` with entries, or "". */
function lastDayIn(days: Record<string, DayEntry[]>, month: string): string {
  return (
    Object.keys(days)
      .filter((d) => d.startsWith(month + "-") && days[d]?.length)
      .sort()
      .pop() ?? ""
  );
}

const TINT = ["", "bg-emerald-500/15", "bg-emerald-500/30", "bg-emerald-500/50"];

/**
 * `month` follows the Summary's month picker; arrows move away from it until the picker changes.
 */
export function HistoryCalendar({
  days,
  unit,
  month: shownMonth,
}: {
  days: Record<string, DayEntry[]>;
  unit: string;
  month: string;
}) {
  const [follow, setFollow] = useState(shownMonth);
  const [month, setMonth] = useState(shownMonth);
  const [day, setDay] = useState<string | null>(null);
  if (follow !== shownMonth) {
    setFollow(shownMonth);
    setMonth(shownMonth);
    setDay(null);
  }
  const picked = day ?? lastDayIn(days, month);
  const [y = 0, m = 1] = month.split("-").map(Number);
  const inMonth = Object.keys(days).filter((d) => d.startsWith(month + "-") && days[d]?.length);
  const total = inMonth.reduce((n, d) => n + (days[d]?.length ?? 0), 0);
  const max = Math.max(3, ...inMonth.map((d) => days[d]?.length ?? 0));
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const count = new Date(y, m, 0).getDate();
  const go = (n: number) => {
    setMonth(n ? shiftMonth(month, n) : today().slice(0, 7));
    setDay(null);
  };
  const rows = days[picked] ?? [];
  const when = picked
    ? new Date(picked + "T12:00").toLocaleDateString("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";
  const navBtn = "grid size-9 place-items-center rounded-full bg-current/5 [&>svg]:size-4";

  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <div className="mb-1 flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => go(-1)}
            className={navBtn}
          >
            <ChevronLeftIcon />
          </button>
          <p className="flex-1 text-center font-semibold">
            {new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
          </p>
          <button type="button" aria-label="Next month" onClick={() => go(1)} className={navBtn}>
            <ChevronIcon />
          </button>
          <button
            type="button"
            onClick={() => go(0)}
            className="h-9 rounded-full bg-current/5 px-3 text-sm font-medium"
          >
            Today
          </button>
        </div>
        <p className="mb-2 text-center text-sm text-neutral-500">
          {total
            ? `${plural(total, unit)} on ${plural(inMonth.length, "day")}`
            : `No ${unit}s this month`}
        </p>
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((w) => (
            <span key={w} className="text-xs text-neutral-500">
              {w}
            </span>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={`pad${i}`} />
          ))}
          {Array.from({ length: count }, (_, i) => {
            const iso = `${month}-${String(i + 1).padStart(2, "0")}`;
            const n = days[iso]?.length ?? 0;
            const lvl = n ? Math.max(1, Math.ceil((n / max) * 3)) : 0;
            const on = iso === picked;
            return (
              <button
                key={iso}
                type="button"
                aria-pressed={on}
                aria-label={`${new Date(iso + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "long" })}, ${plural(n, unit)}`}
                onClick={() => setDay(on ? "" : iso)}
                className={`relative grid aspect-square place-items-center rounded-xl text-sm tabular-nums ${TINT[lvl]} ${on ? "ring-2 ring-[#3291FF]" : ""} ${iso === today() ? "font-bold" : ""}`}
              >
                {i + 1}
                {n > 1 && (
                  <span className="absolute right-0.5 bottom-0 text-[9px] opacity-70">{n}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div className="min-w-0">
        {!picked ? (
          <p className="text-sm text-neutral-500">Pick a day to see its {unit}s.</p>
        ) : !rows.length ? (
          <p className="text-sm text-neutral-500">
            No {unit}s on {when}.
          </p>
        ) : (
          <>
            <p className="mb-2 text-xs font-semibold tracking-wide text-neutral-500 uppercase">
              {when} · {plural(rows.length, unit)}
            </p>
            <ul className="flex flex-col">
              {rows.map((r) => (
                <li key={r.key}>
                  <button
                    type="button"
                    onClick={r.onOpen}
                    className="flex w-full justify-between gap-3 border-b border-black/5 py-2 text-left last:border-b-0 dark:border-white/10"
                  >
                    <span className="min-w-0 truncate">{r.label}</span>
                    <span className="shrink-0 tabular-nums">{r.right}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
