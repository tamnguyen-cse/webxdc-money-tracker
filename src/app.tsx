import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { AccountEditor, SetBalancePane } from "@/components/account-editor";
import { AccountView } from "@/components/account-view";
import { AskHost } from "@/components/ask";
import { AssetEditor } from "@/components/asset-editor";
import { AssetEntryEditor } from "@/components/asset-entry-sheet";
import { AssetPricePane } from "@/components/asset-price";
import { AssetView } from "@/components/asset-view";
import { CompletePane } from "@/components/complete-split";
import { DailyView } from "@/components/daily-view";
import { ExpenseEditor } from "@/components/expense-sheet";
import { FinancesView } from "@/components/finances-view";
import { GroupEditor, GroupView } from "@/components/group-sheets";
import { ChartIcon, HandCoinsIcon, PeopleIcon, WalletIcon } from "@/components/icons";
import { InfoSheets } from "@/components/info-sheets";
import { LoanEditor } from "@/components/loan-editor";
import { LoanEntryEditor } from "@/components/loan-entry-sheet";
import { LoanView } from "@/components/loan-view";
import { MoveEditor, MoveView } from "@/components/move-sheets";
import { SettingsView } from "@/components/settings-view";
import { SplitsView } from "@/components/splits-view";
import { SummaryView } from "@/components/summary-view";
import { getRates, refreshFx, useFx } from "@/lib/fx";
import type { Ctx, Nav } from "@/lib/nav";
import { useAppData } from "@/lib/use-app-data";
import {
  AFTER_DIALOG_MS,
  GearIcon,
  GlassButton,
  GlassTabs,
  GlassToaster,
  TAB_HIGHLIGHT,
  TINTED,
  TitleBar,
  toast,
  useBackScreen,
  useGlassBar,
  useWarmToasts,
} from "@/ui";

type Tab = "daily" | "finances" | "splits" | "summary" | "settings";
type MainTab = Exclude<Tab, "settings">;

/* Icons alone, as Instagram's dock: a few tabs fit the smallest phone, and each says its
   name to a screen reader. Settings is the gear in the title bar, not a tab. */
const TABS: readonly { value: MainTab; label: string; icon: ReactNode }[] = [
  { value: "daily", label: "Daily", icon: <WalletIcon /> },
  { value: "finances", label: "Finances", icon: <HandCoinsIcon /> },
  { value: "splits", label: "Splits", icon: <PeopleIcon /> },
  { value: "summary", label: "Summary", icon: <ChartIcon /> },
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

const OVERLAY_SEL = "[role=alertdialog], [role=dialog], [role=menu], [role=listbox]";

function hasOpenOverlay(): boolean {
  for (const el of document.querySelectorAll(OVERLAY_SEL)) {
    if (el.closest("[hidden], [data-closed], [inert]")) continue;
    if (el.checkVisibility?.() ?? true) return true;
  }
  return false;
}

/** "," opens or closes Settings; Escape leaves it. Both wait while a page, pane or menu is open. */
function useShortcuts(open: boolean, toggle: () => void, leave: () => void) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      if (e.metaKey || e.ctrlKey || e.altKey || hasOpenOverlay()) return;
      const target = e.target as HTMLElement | null;
      if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable))
        return;
      if (e.key === "Escape" && open) leave();
      else if (e.key === ",") toggle();
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", onKeyDown);
    return () => removeEventListener("keydown", onKeyDown);
  }, [open, toggle, leave]);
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
function Header({ onSettings }: { onSettings: () => void }) {
  const glassBar = useGlassBar();
  const brand = (
    <span className="flex min-w-0 items-center gap-2">
      <img src="./icon.png" alt="" width={28} height={28} className="rounded-lg" />
      <span className="truncate text-[15px] font-semibold">Money Tracker</span>
    </span>
  );
  const gear = (
    <GlassButton
      aria-label="Settings"
      title="Settings"
      icon={<GearIcon />}
      material="tinted"
      className={`w-10 !px-0 ${TINTED}`}
      onClick={onSettings}
    />
  );
  if (glassBar)
    return (
      <TitleBar soft>
        <span className="min-w-0 flex-1">{brand}</span>
        {gear}
      </TitleBar>
    );
  return (
    <header className="mb-2 flex h-14 items-center justify-between gap-2">
      {brand}
      {gear}
    </header>
  );
}

export function App() {
  const { data, error, change } = useAppData();
  const [tab, setTab] = useState<Tab>("daily");
  const [prevTab, setPrevTab] = useState<MainTab>("daily");
  const [nav, setNav] = useState<Nav>(null);
  const leaveTab = useTabScroll(tab);
  const switchTab = useCallback(
    (next: Tab) => {
      leaveTab();
      if (next !== "settings") setPrevTab(next);
      setTab(next);
    },
    [leaveTab],
  );
  const toggleSettings = useCallback(() => {
    leaveTab();
    if (tab === "settings") {
      setTab(prevTab);
    } else {
      setPrevTab(tab);
      setTab("settings");
    }
  }, [leaveTab, prevTab, tab]);
  const leaveSettings = useCallback(() => {
    if (tab !== "settings") return;
    leaveTab();
    setTab(prevTab);
  }, [leaveTab, prevTab, tab]);
  useBackScreen(tab === "settings", leaveSettings);
  useShortcuts(tab === "settings" && nav === null, toggleSettings, leaveSettings);
  useFx();
  useWarmToasts();
  useRatesRefresh();

  const notify = useCallback((text: string) => {
    setTimeout(() => toast.success(text), AFTER_DIALOG_MS);
  }, []);
  const ctx: Ctx = { data, change, rates: getRates(), go: setNav, notify };

  return (
    <div className="app-shell mx-auto min-h-dvh max-w-2xl overflow-x-clip px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[calc(112px+env(safe-area-inset-bottom))]">
      <Header onSettings={toggleSettings} />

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
        <section hidden={tab !== "daily"}>
          <DailyView ctx={ctx} />
        </section>
        <section hidden={tab !== "finances"}>
          <FinancesView ctx={ctx} />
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

      {/* Pages before panes, so a pane opens over its page; the account page first, then the
          asset's, as a transaction's or a deal's page opens over them. */}
      <AccountView ctx={ctx} nav={nav} />
      <AssetView ctx={ctx} nav={nav} />
      <MoveView ctx={ctx} nav={nav} />
      <GroupView ctx={ctx} nav={nav} />
      <LoanView ctx={ctx} nav={nav} />
      <AccountEditor ctx={ctx} nav={nav} />
      <AssetEditor ctx={ctx} nav={nav} />
      <AssetEntryEditor ctx={ctx} nav={nav} />
      <AssetPricePane ctx={ctx} nav={nav} />
      <SetBalancePane ctx={ctx} nav={nav} />
      <MoveEditor ctx={ctx} nav={nav} />
      <GroupEditor ctx={ctx} nav={nav} />
      <ExpenseEditor ctx={ctx} nav={nav} />
      <CompletePane ctx={ctx} nav={nav} />
      <LoanEditor ctx={ctx} nav={nav} />
      <LoanEntryEditor ctx={ctx} nav={nav} />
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
          value={tab === "settings" ? null : tab}
          onValueChange={(v) => switchTab(v as Tab)}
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
