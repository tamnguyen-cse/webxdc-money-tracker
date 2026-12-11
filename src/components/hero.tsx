import type { ReactNode } from "react";

/* The band of colour at the top of a tab. The clear glass of the card and the controls on it
   bends these shapes: plain DOM colour, which the glass can see. */
const TONES = {
  indigo: ["bg-indigo-600", "bg-fuchsia-500", "bg-amber-400", "bg-sky-400"],
  orange: ["bg-orange-500", "bg-rose-500", "bg-yellow-300", "bg-violet-500"],
  green: ["bg-emerald-600", "bg-teal-400", "bg-lime-300", "bg-sky-500"],
} as const;

export type Tone = keyof typeof TONES;

export function Hero({ tone, children }: { tone: Tone; children: ReactNode }) {
  const [base, a, b, c] = TONES[tone];
  return (
    <section className="relative isolate mb-4 flex flex-col gap-3 rounded-3xl p-3 sm:p-4">
      <div aria-hidden className={`absolute inset-0 -z-10 overflow-hidden rounded-3xl ${base}`}>
        <span className={`absolute -top-10 -left-6 size-40 rounded-full ${a}`} />
        <span className={`absolute top-6 right-4 size-28 rounded-full ${b}`} />
        <span className={`absolute -bottom-12 left-1/3 size-36 rounded-full ${c}`} />
      </div>
      {children}
    </section>
  );
}

/** One figure on the hero's card: the number, then what it is. */
export function Stat({ value, label, tone = "" }: { value: string; label: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <p className={`truncate text-xl font-semibold tracking-tight tabular-nums ${tone}`}>
        {value}
      </p>
      <p className="text-xs opacity-70">{label}</p>
    </div>
  );
}
