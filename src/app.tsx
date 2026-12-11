import { useCallback, useEffect, useState } from "react";

import { AskHost, cancelQuestion } from "@/components/ask";
import { ExpenseEditor } from "@/components/expense-sheet";
import { GroupEditor, GroupView } from "@/components/group-sheets";
import { InfoSheets } from "@/components/info-sheets";
import { GlassTabs } from "@/components/liquid-glass";
import { warmLean } from "@/components/liquid-glass/glass-gather";
import { GlassToaster, toast } from "@/components/liquid-glass/glass-toast";
import { SettingsView } from "@/components/settings-view";
import { SplitsView } from "@/components/splits-view";
import { SummaryView } from "@/components/summary-view";
import { TransactionsView } from "@/components/transactions-view";
import { TxnEditor, TxnView } from "@/components/txn-sheets";
import { getRates, refreshFx, useFx } from "@/lib/fx";
import type { Ctx, Nav } from "@/lib/nav";
import { useAppData } from "@/lib/use-app-data";
import { bindTitleBar, showBackButton } from "@/lib/webxdc";

type Tab = "txns" | "splits" | "summary" | "settings";

/* Words only: four tabs with icons do not fit a phone's width at 48 px. */
const TABS = [
  { value: "txns", label: "Transactions" },
  { value: "splits", label: "Splits" },
  { value: "summary", label: "Summary" },
  { value: "settings", label: "Settings" },
] as const;

const TITLES: Record<Tab, string> = {
  txns: "Transactions",
  splits: "Splits",
  summary: "Summary",
  settings: "Settings",
};

/* The dialog's pane takes 150 ms to go; a toast that arrives meanwhile draws the page in while
   the pane is still on it, so the two motions share frames. */
const AFTER_DIALOG_MS = 200;

/* A toast's first arrival makes the page lean's WebGL context, program and first picture of
   the page, mid-motion. Made once while the app is idle, the first toast is as smooth as the
   rest. Toasts stand at the top right. Safari has no requestIdleCallback. */
function useWarmToasts() {
  useEffect(() => {
    const warm = () => warmLean({ x: innerWidth - 120, y: 48 });
    if ("requestIdleCallback" in window) {
      const id = requestIdleCallback(warm, { timeout: 2000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(warm, 800);
    return () => clearTimeout(id);
  }, []);
}

/** Rates on start and whenever the device comes back online (they fail quietly offline). */
function useRatesRefresh() {
  useEffect(() => {
    const refresh = () => void refreshFx(false);
    refresh();
    addEventListener("online", refresh);
    return () => removeEventListener("online", refresh);
  }, []);
}

/**
 * The messenger's Close turns into Back while a pane is open; Back does what Escape does (a
 * pane with unsaved changes asks first). Snaptic's title bar is set up once.
 */
function useMessengerBar(open: boolean) {
  useEffect(() => void bindTitleBar(), []);
  useEffect(() => void showBackButton(open), [open]);
  useEffect(() => {
    const back = () => {
      if (cancelQuestion()) return;
      const target = document.activeElement ?? document.body;
      target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    };
    addEventListener("webxdc-back", back);
    return () => removeEventListener("webxdc-back", back);
  }, []);
}

export function App() {
  const { data, error, change } = useAppData();
  const [tab, setTab] = useState<Tab>("txns");
  const [nav, setNav] = useState<Nav>(null);
  useFx();
  useWarmToasts();
  useRatesRefresh();
  useMessengerBar(nav !== null);

  const notify = useCallback((text: string) => {
    setTimeout(() => toast.success(text), AFTER_DIALOG_MS);
  }, []);
  const ctx: Ctx = { data, change, rates: getRates(), go: setNav, notify };

  return (
    <div className="app-shell mx-auto min-h-dvh max-w-2xl px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[calc(96px+env(safe-area-inset-bottom))]">
      <header className="app-header mb-3 flex h-14 items-center justify-between gap-2">
        <h1 className="truncate text-2xl font-bold tracking-tight">{TITLES[tab]}</h1>
        <img src="./icon.png" alt="" className="size-8 rounded-lg" />
      </header>

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-2xl bg-red-100 p-4 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          Saved data could not be read, so nothing is saved until this is fixed: {error}
        </p>
      )}

      {/* Every view stays mounted and the others are hidden: mounting a view on each switch
          builds its glass again while the tab lens is still travelling. */}
      <main>
        <section hidden={tab !== "txns"}>
          <TransactionsView ctx={ctx} />
        </section>
        <section hidden={tab !== "splits"}>
          <SplitsView ctx={ctx} />
        </section>
        <section hidden={tab !== "summary"}>
          <SummaryView ctx={ctx} />
        </section>
        <section hidden={tab !== "settings"}>
          <SettingsView ctx={ctx} />
        </section>
      </main>

      <TxnView ctx={ctx} nav={nav} />
      <TxnEditor ctx={ctx} nav={nav} />
      <GroupView ctx={ctx} nav={nav} />
      <GroupEditor ctx={ctx} nav={nav} />
      <ExpenseEditor ctx={ctx} nav={nav} />
      <InfoSheets ctx={ctx} nav={nav} />
      <AskHost />

      <nav className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] flex justify-center">
        <GlassTabs
          aria-label="Sections"
          size="lg"
          value={tab}
          onValueChange={(v) => {
            setTab(v as Tab);
            scrollTo({ top: 0 });
          }}
          options={TABS}
        />
      </nav>

      <GlassToaster />
    </div>
  );
}
