/**
 * Exchange rates, fetched at most every 12 hours and cached in this browser under FX_KEY.
 * Inside the messenger there is no internet: the fetch fails, the cache (or a rate typed in an
 * editor) is used, and the Settings page says so.
 */

import { useSyncExternalStore } from "react";

import { CUR_CODES, type Rates } from "@/lib/money";

export const FX_KEY = "money-tracker-fx";
const FX_MAX_AGE_MS = 12 * 3600 * 1000;

export type Fx = { rates: Rates; date: string; source: string; fetched: string };

type Source = {
  name: string;
  url: string;
  read: (d: unknown) => { rates: Record<string, unknown>; date: string } | null;
};

const SOURCES: Source[] = [
  {
    name: "open.er-api.com",
    url: "https://open.er-api.com/v6/latest/EUR",
    read: (d) => {
      const x = d as {
        result?: string;
        rates?: Record<string, unknown>;
        time_last_update_unix?: number;
      };
      return x?.result === "success" && x.rates
        ? {
            rates: x.rates,
            date: new Date((x.time_last_update_unix ?? 0) * 1000).toISOString().slice(0, 10),
          }
        : null;
    },
  },
  {
    name: "fawazahmed0/currency-api",
    url: "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.json",
    read: (d) => {
      const x = d as { eur?: Record<string, unknown>; date?: string };
      return x?.eur
        ? {
            rates: Object.fromEntries(Object.entries(x.eur).map(([k, v]) => [k.toUpperCase(), v])),
            date: x.date ?? "",
          }
        : null;
    },
  },
];

/** Only our currencies, only positive numbers. */
export function pickRates(all: Record<string, unknown>): Rates {
  const out: Rates = {};
  for (const c of CUR_CODES) {
    const v = Number(all[c]);
    if (c !== "EUR" && v > 0) out[c] = v;
  }
  return out;
}

function loadFx(): Fx | null {
  try {
    const f = JSON.parse(localStorage.getItem(FX_KEY) ?? "null") as Fx | null;
    return f?.rates && Object.keys(pickRates(f.rates)).length ? f : null;
  } catch (error) {
    console.warn("Cached exchange rates unreadable:", error);
    return null;
  }
}

type FxState = { fx: Fx | null; note: string };
let current: FxState = { fx: loadFx(), note: "" };
const listeners = new Set<() => void>();
function set(next: FxState) {
  current = next;
  for (const l of listeners) l();
}

export function useFx(): FxState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

export const getRates = (): Rates | null => current.fx?.rates ?? null;

/**
 * Fetches today's EUR rates unless the cached ones are fresh. On failure the cache stays, the
 * note says so, and a forced refresh rejects so the button can show it.
 */
export async function refreshFx(force: boolean): Promise<void> {
  const { fx } = current;
  if (!force && fx && Date.now() - Date.parse(fx.fetched) < FX_MAX_AGE_MS) return;
  const errors: string[] = [];
  // The sources are tried one after another: the second only when the first fails.
  for (const src of SOURCES) {
    try {
      // oxlint-disable-next-line no-await-in-loop -- a fallback, tried only after a failure
      const r = await fetch(src.url, { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      // oxlint-disable-next-line no-await-in-loop -- the reply of the one source being tried
      const got = src.read(await r.json());
      const rates = got ? pickRates(got.rates) : {};
      if (!got || Object.keys(rates).length < CUR_CODES.length - 1) {
        throw new Error("rates missing in the reply");
      }
      const next: Fx = {
        rates,
        date: got.date,
        source: src.name,
        fetched: new Date().toISOString(),
      };
      let note = "";
      try {
        localStorage.setItem(FX_KEY, JSON.stringify(next));
      } catch {
        note = "rates not cached (storage unavailable)";
      }
      set({ fx: next, note });
      return;
    } catch (error) {
      errors.push(`${src.name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  console.warn("Exchange rates not refreshed —", errors.join("; "));
  set({ fx, note: fx ? "offline — using the cached rates" : "could not fetch rates (offline?)" });
  if (force) throw new Error("Could not fetch rates");
}

/** "1 EUR = 1.1606 USD · 168.42 JPY · …" */
export function fxLine(fx: Fx | null): string {
  if (!fx)
    return "No exchange rates yet. Refresh when online; totals leave out other currencies until then.";
  const rows = CUR_CODES.filter((c) => c !== "EUR" && (fx.rates[c] ?? 0) > 0).map(
    (c) =>
      `${Number((fx.rates[c] ?? 0).toPrecision(6)).toLocaleString("en-US", { maximumFractionDigits: 4 })} ${c}`,
  );
  return `1 EUR = ${rows.join(" · ")} · rates of ${fx.date} (${fx.source})`;
}
