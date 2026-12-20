import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { AskHost } from "@/components/ask";
import { ExpenseEditor } from "@/components/expense-sheet";
import { GroupEditor, GroupView } from "@/components/group-sheets";
import { ChartIcon, PeopleIcon, WalletIcon } from "@/components/icons";
import { InfoSheets } from "@/components/info-sheets";
import { SettingsView } from "@/components/settings-view";
import { SplitsView } from "@/components/splits-view";
import { SummaryView } from "@/components/summary-view";
import { TransactionsView } from "@/components/transactions-view";
import { TxnEditor, TxnView } from "@/components/txn-sheets";
import { getRates, refreshFx, useFx } from "@/lib/fx";
import type { Ctx, Nav } from "@/lib/nav";
import { useAppData } from "@/lib/use-app-data";
import {
  AFTER_DIALOG_MS,
  GearIcon,
  GlassTabs,
  GlassToaster,
  TAB_HIGHLIGHT,
  TitleBar,
  toast,
  useGlassBar,
  useWarmToasts,
} from "@/ui";

type Tab = "txns" | "splits" | "summary" | "settings";

/* Icons alone, as Instagram's dock: four tabs fit the smallest phone, and each says its name
   to a screen reader. */
const TABS: readonly { value: Tab; label: string; icon: ReactNode }[] = [
  { value: "txns", label: "Transactions", icon: <WalletIcon /> },
  { value: "splits", label: "Splits", icon: <PeopleIcon /> },
  { value: "summary", label: "Summary", icon: <ChartIcon /> },
  { value: "settings", label: "Settings", icon: <GearIcon /> },
];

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
 * Each tab keeps its own window scroll, since one window scroll serves every view: the tab
 * switched to is scrolled back to where it was left before it paints.
 */
function useTabScroll(tab: Tab): () => void {
  const shown = useRef(tab);
  const saved = useRef<Partial<Record<Tab, number>>>({});
  useLayoutEffect(() => {
    if (shown.current === tab) return;
    shown.current = tab;
    scrollTo(0, saved.current[tab] ?? 0);
  }, [tab]);
  return useCallback(() => {
    saved.current[shown.current] = scrollY;
  }, []);
}

/**
 * The app's logo and name. A tab's band holds its own heading, so the bar names the app. Under
 * Snaptic's minimal bar it sits in the bar's row, between its Close and ⋯, over a soft fade;
 * elsewhere it heads the page.
 */
function Header() {
  const glassBar = useGlassBar();
  const brand = (
    <span className="flex min-w-0 items-center gap-2">
      <img src="./icon.png" alt="" width={28} height={28} className="rounded-lg" />
      <span className="truncate text-[15px] font-semibold">Money Tracker</span>
    </span>
  );
  if (glassBar)
    return (
      <TitleBar soft>
        <span className="flex min-w-0 flex-1 justify-center">{brand}</span>
      </TitleBar>
    );
  return <header className="mb-2 flex h-14 items-center">{brand}</header>;
}

export function App() {
  const { data, error, change } = useAppData();
  const [tab, setTab] = useState<Tab>("txns");
  const [nav, setNav] = useState<Nav>(null);
  const leaveTab = useTabScroll(tab);
  useFx();
  useWarmToasts();
  useRatesRefresh();

  const notify = useCallback((text: string) => {
    setTimeout(() => toast.success(text), AFTER_DIALOG_MS);
  }, []);
  const ctx: Ctx = { data, change, rates: getRates(), go: setNav, notify };

  return (
    <div className="app-shell mx-auto min-h-dvh max-w-2xl overflow-x-clip px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[calc(112px+env(safe-area-inset-bottom))]">
      <Header />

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

      {/* One wide frosted pill floating over the page, as Instagram's: icons spread evenly, the
          selected one on an opaque pill the lens carries. Plain CSS frost: a clear-glass bar
          retook its picture of the page on every scroll frame. */}
      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-10 flex justify-center px-2"
      >
        <GlassTabs
          aria-label="Sections"
          size="lg"
          className="w-full max-w-md justify-between !bg-white/70 p-1.5 shadow-lg ring-1 shadow-black/10 ring-black/5 backdrop-blur-xl backdrop-saturate-150 dark:!bg-neutral-900/70 dark:shadow-black/40 dark:ring-white/10 [&_svg]:!size-6 [&>[role=radio]]:h-11 [&>[role=radio]]:flex-1"
          highlightClassName={TAB_HIGHLIGHT}
          value={tab}
          onValueChange={(v) => {
            leaveTab();
            setTab(v as Tab);
          }}
          options={TABS.map((t) => ({
            value: t.value,
            label: "",
            icon: t.icon,
            "aria-label": t.label,
          }))}
        />
      </nav>

      <GlassToaster />
    </div>
  );
}
