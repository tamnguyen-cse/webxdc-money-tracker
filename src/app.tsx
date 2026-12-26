import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { AccountEditor, SetBalancePane } from "@/components/account-editor";
import { AccountView } from "@/components/account-view";
import { AssetEditor } from "@/components/asset-editor";
import { AssetEntryEditor } from "@/components/asset-entry-sheet";
import { AssetPricePane } from "@/components/asset-price";
import { AssetView } from "@/components/asset-view";
import { AssetsView } from "@/components/assets-view";
import { CollectionAssetsPane, CollectionEditor } from "@/components/collection-editor";
import { CollectionView } from "@/components/collection-view";
import { CompletePane } from "@/components/complete-split";
import { DailyView } from "@/components/daily-view";
import { ExpenseEditor } from "@/components/expense-sheet";
import { FinancesView } from "@/components/finances-view";
import { GroupEditor, GroupView } from "@/components/group-sheets";
import { ChartIcon, HandCoinsIcon, KeyIcon, PeopleIcon, WalletIcon } from "@/components/icons";
import { InfoSheets } from "@/components/info-sheets";
import { LedgerView } from "@/components/ledger-view";
import { LoanEditor } from "@/components/loan-editor";
import { LoanEntryEditor } from "@/components/loan-entry-sheet";
import { LoanView } from "@/components/loan-view";
import { MoveEditor, MoveView } from "@/components/move-sheets";
import { RepeatEditor } from "@/components/repeat-editor";
import { RepeatView, RepeatsView } from "@/components/repeat-view";
import { SettingsView } from "@/components/settings-view";
import { SplitsView } from "@/components/splits-view";
import { SummaryView } from "@/components/summary-view";
import { getRates, refreshFx, useFx } from "@/lib/fx";
import { type Ctx, type Nav, type PageKind, topPage } from "@/lib/nav";
import { useAppData } from "@/lib/use-app-data";
import { useDue } from "@/lib/use-due";
import {
  AFTER_DIALOG_MS,
  AskHost,
  GearIcon,
  GlassButton,
  GlassTabBar,
  GlassToaster,
  PAGE_COLUMN,
  TINTED,
  TitleBar,
  isTyping,
  overTab,
  toast,
  useBackScreen,
  useGlassBar,
  usePageOpen,
  useTabKeys,
  useTabScroll,
  useTabSwipe,
  useWarmToasts,
} from "@/ui";

type Tab = "daily" | "finances" | "assets" | "splits" | "summary";

/* Settings is the gear in the title bar, not a tab. */
const TABS: readonly { value: Tab; label: string; icon: ReactNode }[] = [
  { value: "daily", label: "Daily", icon: <WalletIcon /> },
  { value: "finances", label: "Finances", icon: <HandCoinsIcon /> },
  { value: "assets", label: "Assets", icon: <KeyIcon /> },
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

/**
 * Escape leaves Settings, as Back does, unless something is open over it. The capture phase sees
 * an open pane before its own Escape closes it.
 */
function useEscape(open: boolean, leave: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || e.isComposing || overTab()) return;
      if (isTyping(e.target instanceof Element ? e.target : null)) return;
      e.preventDefault();
      leave();
    };
    addEventListener("keydown", onKeyDown, true);
    return () => removeEventListener("keydown", onKeyDown, true);
  }, [open, leave]);
}

/**
 * The view on screen: a tab, or Settings. Every switch goes through `go`, so dock taps, keys and
 * swipes all keep each view's scroll.
 */
function useViews() {
  const [tab, setTab] = useState<Tab>("daily");
  const [settings, setSettings] = useState(false);
  const { leave, savedOf } = useTabScroll<Tab | "settings">(settings ? "settings" : tab);
  const go = useCallback(
    (next: Tab | "settings") => {
      leave();
      setSettings(next === "settings");
      if (next !== "settings") setTab(next);
    },
    [leave],
  );
  const closeSettings = useCallback(() => go(tab), [go, tab]);
  useBackScreen(settings, closeSettings);
  useEscape(settings, closeSettings);
  const toggleSettings = () => go(settings ? tab : "settings");
  return { tab, settings, go, toggleSettings, savedOf };
}

/**
 * The app's logo and name. A tab's band holds its own heading, so the bar names the app. Under
 * Snaptic's minimal bar it sits in the bar's row, between its Close and ⋯, over a soft fade;
 * elsewhere it heads the page. It is hidden under a full-screen page, whose own buttons this glass
 * would melt into.
 */
function Header({ onSettings }: { onSettings: () => void }) {
  const glassBar = useGlassBar();
  const pageOpen = usePageOpen();
  const brand = (
    <span className="flex min-w-0 items-center gap-2">
      <img src="icon.png" alt="" width={28} height={28} className="rounded-lg" />
      <span className="truncate text-[15px] font-semibold">Money Tracker</span>
    </span>
  );
  const gear = (
    <GlassButton
      aria-label="Settings"
      title="Settings (,)"
      icon={<GearIcon />}
      material="tinted"
      className={`w-10 !px-0 ${TINTED}`}
      onClick={onSettings}
    />
  );
  return (
    <div className={pageOpen ? "invisible" : ""}>
      {glassBar ? (
        <TitleBar soft>
          <span className="min-w-0 flex-1">{brand}</span>
          {gear}
        </TitleBar>
      ) : (
        <header className="mb-2 flex h-14 items-center justify-between gap-2">
          {brand}
          {gear}
        </header>
      )}
    </div>
  );
}

/**
 * A page stays mounted, with its scroll, under what was opened from it, but hidden: glass buttons
 * at the same place in two pages melt into one body.
 */
function Layer({ page, nav, children }: { page: PageKind; nav: Nav; children: ReactNode }) {
  const top = topPage(nav);
  return <div className={top && top !== page ? "invisible" : "contents"}>{children}</div>;
}

/* Pages before forms, so a form opens over its page; All transactions and Repeating first, then
   the account's, a repeating item's, a group's and the asset's, as a transaction's or a deal's page opens over them. */
function Pages({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  return (
    <>
      <Layer page="ledger" nav={nav}>
        <LedgerView ctx={ctx} nav={nav} />
      </Layer>
      <Layer page="repeats" nav={nav}>
        <RepeatsView ctx={ctx} nav={nav} />
      </Layer>
      <Layer page="account" nav={nav}>
        <AccountView ctx={ctx} nav={nav} />
      </Layer>
      <Layer page="repeat" nav={nav}>
        <RepeatView ctx={ctx} nav={nav} />
      </Layer>
      <Layer page="collection" nav={nav}>
        <CollectionView ctx={ctx} nav={nav} />
      </Layer>
      <Layer page="asset" nav={nav}>
        <AssetView ctx={ctx} nav={nav} />
      </Layer>
      <Layer page="move" nav={nav}>
        <MoveView ctx={ctx} nav={nav} />
      </Layer>
      <Layer page="group" nav={nav}>
        <GroupView ctx={ctx} nav={nav} />
      </Layer>
      <Layer page="loan" nav={nav}>
        <LoanView ctx={ctx} nav={nav} />
      </Layer>
      <AccountEditor ctx={ctx} nav={nav} />
      <CollectionEditor ctx={ctx} nav={nav} />
      <AssetEditor ctx={ctx} nav={nav} />
      <MoveEditor ctx={ctx} nav={nav} />
      <RepeatEditor ctx={ctx} nav={nav} />
      <GroupEditor ctx={ctx} nav={nav} />
      <LoanEditor ctx={ctx} nav={nav} />
      <AssetEntryEditor ctx={ctx} nav={nav} />
      <AssetPricePane ctx={ctx} nav={nav} />
      <CollectionAssetsPane ctx={ctx} nav={nav} />
      <SetBalancePane ctx={ctx} nav={nav} />
      <ExpenseEditor ctx={ctx} nav={nav} />
      <CompletePane ctx={ctx} nav={nav} />
      <LoanEntryEditor ctx={ctx} nav={nav} />
      <InfoSheets ctx={ctx} nav={nav} />
    </>
  );
}

const VIEWS: Record<Tab, (props: { ctx: Ctx }) => ReactNode> = {
  daily: DailyView,
  finances: FinancesView,
  assets: AssetsView,
  splits: SplitsView,
  summary: SummaryView,
};

export function App() {
  const { data, error, change } = useAppData();
  const { tab, settings, go, toggleSettings, savedOf } = useViews();
  const [nav, setNav] = useState<Nav>(null);
  const glassBar = useGlassBar();
  const sliding = useRef<HTMLDivElement>(null);
  const toTab = (index: number) => {
    const next = TABS[index];
    if (next) go(next.value);
  };
  useTabKeys({
    tabs: TABS.length,
    onTab: toTab,
    onSettings: toggleSettings,
    onHelp: () => setNav({ kind: "help" }),
  });
  useTabSwipe(
    sliding,
    TABS.findIndex((t) => t.value === tab),
    TABS.length,
    !settings,
    toTab,
    (index) => savedOf(TABS[index]?.value ?? tab),
  );
  useFx();
  useWarmToasts();
  useRatesRefresh();

  const notify = useCallback((text: string) => {
    setTimeout(() => toast.success(text), AFTER_DIALOG_MS);
  }, []);
  const due = useDue({ data, error, change });
  const home = TABS.find((t) => t.value === tab)?.label ?? "";
  const ctx: Ctx = { data, change, rates: getRates(), go: setNav, notify, home, ...due };

  return (
    // Clipped sideways: a swipe's neighbour sits beside the page, and any width past the screen
    // makes a phone widen the layout, which drops the dock off screen.
    <div
      className={`${PAGE_COLUMN} min-h-dvh overflow-x-clip px-4 pb-[calc(112px+env(safe-area-inset-bottom))] ${
        glassBar
          ? "pt-[calc(env(safe-area-inset-top)+20px)]"
          : "pt-[max(16px,env(safe-area-inset-top))]"
      }`}
    >
      <Header onSettings={toggleSettings} />

      <div ref={sliding}>
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-2xl bg-red-100 p-4 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
          >
            Saved data could not be read, so nothing is saved until this is fixed: {error}
          </p>
        )}

        {/* Every view stays mounted and the others are hidden: mounting a view on each switch
            builds its glass again while the tab lens is still travelling, and a swipe shows the
            neighbour's real section. `main` is positioned for that; one section per tab, in the
            dock's order. */}
        <main className="relative">
          {TABS.map(({ value, label }) => {
            const View = VIEWS[value];
            return (
              <section
                key={value}
                role="tabpanel"
                aria-label={label}
                hidden={settings || tab !== value}
              >
                <View ctx={ctx} />
              </section>
            );
          })}
          <section aria-label="Settings" hidden={!settings} className="mx-auto max-w-2xl">
            <SettingsView ctx={ctx} />
          </section>
        </main>
      </div>

      <Pages ctx={ctx} nav={nav} />
      <AskHost />

      {/* No tab is chosen while Settings is open, so a tap on any of them leaves it. The bar's
          glass reaches past it, so `overflow-x-clip` cuts it at the screen's edge. */}
      <nav
        aria-label="Tabs"
        className="pointer-events-none fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-10 flex justify-center overflow-x-clip px-4"
      >
        <GlassTabBar
          aria-label="Tabs"
          className="pointer-events-auto"
          value={settings ? null : tab}
          onValueChange={go}
          items={TABS}
        />
      </nav>

      <GlassToaster />
    </div>
  );
}
