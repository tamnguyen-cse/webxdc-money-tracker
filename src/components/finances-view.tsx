import { type ReactNode, useState } from "react";

import { AssetRow } from "@/components/asset-row";
import { FinancesWarnings } from "@/components/finances-warnings";
import { HandCoinsIcon } from "@/components/icons";
import { ListTools, PAGE, ShowMore } from "@/components/list-tools";
import { KindPill, dealStatus, pawnWords, runDeleteLoan } from "@/components/loan-view";
import { Hint, Pill } from "@/components/ui";
import { assetsOf } from "@/lib/assets";
import { dealState, dealsOf } from "@/lib/deals";
import { type AssetTotals, type LoanTotals, assetTotals, loanTotals } from "@/lib/ledger";
import { type LoanState, owedNow, shortDate } from "@/lib/loans";
import { type AppState, type Loan, type LoanKind, live, plural, today } from "@/lib/model";
import { type Cur, moneyMinor } from "@/lib/money";
import type { Ctx, Nav } from "@/lib/nav";
import {
  CloseIcon,
  GlassMenuGroup,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassTabs,
  TabHero,
} from "@/ui";

type Section = "loans" | "investments" | "assets";
type Which = "all" | "lent" | "borrowed";

type SectionText = { tab: string; noun: string; kicker: string; empty: string };
const SECTIONS: Record<Section, SectionText> = {
  loans: {
    tab: "Loans",
    noun: "loan",
    kicker: "Your loans",
    empty: "No loans yet — add one with + for money you lent or borrowed.",
  },
  investments: {
    tab: "Investments",
    noun: "investment",
    kicker: "Your investments",
    empty: "No investments yet — add one with + for a deposit, a share or a bond.",
  },
  assets: {
    tab: "Assets",
    noun: "asset",
    kicker: "Your assets",
    empty: "No assets yet — add one with + for a motorbike, gold or land.",
  },
};
const TABS = (Object.keys(SECTIONS) as Section[]).map((value) => ({
  value,
  label: SECTIONS[value].tab,
}));

/** The person when the deal has a name, its asset, the next due date; else when it started. */
function rowLine(s: AppState, loan: Loan, st: LoanState, asOf: string): string {
  const next = st.next ? `next due ${shortDate(st.next.date, asOf)}` : "";
  const line = [loan.name ? loan.person : "", pawnWords(s, loan), next].filter(Boolean).join(" · ");
  return line || `since ${shortDate(loan.start, asOf)}`;
}

function LoanRow({ loan, ctx, asOf }: { loan: Loan; ctx: Ctx; asOf: string }) {
  const st = dealState(loan, asOf);
  const status = dealStatus(loan, st);
  const owed = owedNow(st);
  const label = loan.name || loan.person;
  return (
    <li className="group relative">
      <button
        type="button"
        onClick={() => ctx.go({ kind: "loan", id: loan.id })}
        className="flex w-full flex-col gap-1.5 rounded-2xl bg-white px-4 py-3 pr-12 text-left shadow-sm focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:bg-neutral-900"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate font-medium">{loan.name || loan.person}</span>
          <span className="shrink-0 font-medium tabular-nums">
            {moneyMinor(owed, loan.currency)}
          </span>
        </span>
        <span className="flex flex-wrap gap-1.5">
          <KindPill s={ctx.data} loan={loan} />
          {st.overdueCount > 0 && <Pill text="Overdue" colour="orange" />}
          {status && <Pill {...status} />}
        </span>
        <span className="text-sm text-neutral-500">{rowLine(ctx.data, loan, st, asOf)}</span>
      </button>
      <button
        type="button"
        aria-label={`Delete ${label}`}
        title="Delete"
        onClick={() => void runDeleteLoan(ctx, loan)}
        className="absolute top-2 right-2 grid size-8 place-items-center rounded-full text-neutral-400 opacity-100 hover:bg-black/5 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 dark:hover:bg-white/10 [@media(hover:none)]:opacity-100 [&_svg]:size-4"
      >
        <CloseIcon />
      </button>
    </li>
  );
}

function FinanceFilters({
  byKind,
  which,
  onWhich,
  shelf,
  onShelf,
  active,
  archived,
}: {
  /** Offers Lent and Borrowed. */
  byKind: boolean;
  which: Which;
  onWhich: (v: Which) => void;
  shelf: boolean;
  onShelf: (v: boolean) => void;
  active: number;
  archived: number;
}) {
  return (
    <>
      {byKind && (
        <GlassMenuGroup>
          <GlassMenuLabel>Kind</GlassMenuLabel>
          <GlassMenuRadioGroup value={which} onValueChange={(v: string) => onWhich(v as Which)}>
            <GlassMenuRadioItem value="all">All</GlassMenuRadioItem>
            <GlassMenuRadioItem value="lent">Lent</GlassMenuRadioItem>
            <GlassMenuRadioItem value="borrowed">Borrowed</GlassMenuRadioItem>
          </GlassMenuRadioGroup>
        </GlassMenuGroup>
      )}
      <GlassMenuGroup>
        <GlassMenuLabel>Show</GlassMenuLabel>
        <GlassMenuRadioGroup
          value={shelf ? "archive" : "active"}
          onValueChange={(v: string) => onShelf(v === "archive")}
        >
          <GlassMenuRadioItem value="active">Active ({active})</GlassMenuRadioItem>
          <GlassMenuRadioItem value="archive">Archive ({archived})</GlassMenuRadioItem>
        </GlassMenuRadioGroup>
      </GlassMenuGroup>
    </>
  );
}

const dash = (v: number, cur: Cur) => (v ? moneyMinor(v, cur) : "—");

function loanStats(t: LoanTotals, cur: Cur) {
  const net = t.owedToYou || t.youOwe ? moneyMinor(t.owedToYou - t.youOwe, cur) : "—";
  return [
    { value: dash(t.owedToYou, cur), label: "owed to you" },
    { value: dash(t.youOwe, cur), label: "you owe" },
    { value: String(t.overdue), label: "overdue" },
    { value: net, label: "net" },
  ];
}

function investmentStats(t: LoanTotals, nextPayout: string | undefined, cur: Cur, asOf: string) {
  return [
    { value: dash(t.putIn, cur), label: "put in" },
    { value: dash(t.returns, cur), label: "returns received" },
    { value: dash(t.worth, cur), label: "worth" },
    { value: nextPayout ? shortDate(nextPayout, asOf) : "—", label: "next payout" },
  ];
}

const assetStats = (t: AssetTotals, cur: Cur) => [
  { value: String(t.owned), label: "owned" },
  { value: dash(t.paid, cur), label: "paid for them" },
  { value: String(t.pawned), label: "pawned" },
];

type Counts = { count: number; archived: number; missing: number };

/**
 * The line under the title; `nothing` when Finances holds no record at all. The band cuts a long
 * line short, so what an asset's figure leaves out comes before the archived ones.
 */
export function summaryLine(section: Section, nothing: boolean, c: Counts): string {
  if (nothing) return "What you lend, owe, invest in and own";
  const count = plural(c.count, SECTIONS[section].noun);
  const archived = c.archived ? `${c.archived} archived` : "";
  if (section === "assets") {
    const have = c.missing === 1 ? "has" : "have";
    const missing = c.missing ? `${plural(c.missing, "price")} ${have} no rate` : "";
    return [count, missing, archived].filter(Boolean).join(" · ");
  }
  const missing = c.missing ? `${c.missing} left out (no exchange rate yet)` : "";
  return [count, archived, missing].filter(Boolean).join(" · ");
}

function emptyText(needle: string, q: string, shelf: boolean, section: Section) {
  if (needle) return `Nothing matches “${q}”.`;
  return shelf ? "Nothing archived." : SECTIONS[section].empty;
}

function earliestNext(loans: Loan[], asOf: string): string | undefined {
  return live(loans)
    .map((l) => dealState(l, asOf).next?.date)
    .filter((d): d is string => !!d)
    .sort()[0];
}

/** What + opens: a deal of the kind the section and the Kind filter show, or an asset. */
function newRecord(section: Section, which: Which): Nav {
  if (section === "assets") return { kind: "asset-edit", id: null };
  const lending = which === "borrowed" ? "borrowed" : "lent";
  const kind0: LoanKind = section === "investments" ? "invested" : lending;
  return { kind: "loan-edit", id: null, fromView: false, kind0 };
}

/** One record of a section, whichever kind: what the filters read and its row. */
type Item = {
  id: string;
  archived?: string;
  title: string;
  words: string;
  kind?: LoanKind;
  row: () => ReactNode;
};

function dealItem(l: Loan, ctx: Ctx, asOf: string): Item {
  return {
    id: l.id,
    archived: l.archived,
    title: l.name || l.person,
    words: `${l.person} ${l.name || ""}`,
    kind: l.kind,
    row: () => <LoanRow key={l.id} loan={l} ctx={ctx} asOf={asOf} />,
  };
}

/** The section's records and its band: figures and how many had no rate. */
function sectionOf(ctx: Ctx, section: Section, asOf: string) {
  const { data, rates } = ctx;
  const cur = data.settings.currency;
  if (section === "assets") {
    const t = assetTotals(data, rates, cur, asOf);
    const items = assetsOf(data).map((a): Item => ({
      id: a.id,
      archived: a.archived,
      title: a.name,
      words: a.name,
      row: () => <AssetRow key={a.id} asset={a} ctx={ctx} asOf={asOf} />,
    }));
    return { items, stats: assetStats(t, cur), missing: t.missing };
  }
  const investing = section === "investments";
  const all = dealsOf(data);
  const deals = all.filter((l) => (l.kind === "invested") === investing);
  const t = loanTotals(all, rates, cur, asOf);
  const stats = investing
    ? investmentStats(t, earliestNext(deals, asOf), cur, asOf)
    : loanStats(t, cur);
  return { items: deals.map((l) => dealItem(l, ctx, asOf)), stats, missing: t.missing };
}

function visible(items: Item[], f: { shelf: boolean; which: Which; needle: string }): Item[] {
  return items
    .filter((x) => !!x.archived === f.shelf)
    .filter((x) => f.which === "all" || x.kind === f.which)
    .filter((x) => !f.needle || x.words.toLowerCase().includes(f.needle))
    .sort((a, b) => a.title.localeCompare(b.title));
}

const isEmpty = (s: AppState): boolean => !dealsOf(s).length && !assetsOf(s).length;

export function FinancesView({ ctx }: { ctx: Ctx }) {
  const [section, setSection] = useState<Section>("loans");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<Which>("all");
  const [shelf, setShelf] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const { items, stats, missing } = sectionOf(ctx, section, today());
  const which = section === "loans" ? kind : "all";
  const needle = q.trim().toLowerCase();
  const count = live(items).length;
  const archived = items.length - count;
  const list = visible(items, { shelf, which, needle });
  /* Another list starts at its first page again. */
  const relist =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setShown(PAGE);
    };

  return (
    <>
      <TabHero
        tone="violet"
        icon={<HandCoinsIcon />}
        title="Finances"
        summary={summaryLine(section, isEmpty(ctx.data), { count, archived, missing })}
        kicker={shelf ? "Archive" : SECTIONS[section].kicker}
        stats={stats}
      >
        <FinancesWarnings ctx={ctx} />
        <GlassTabs
          aria-label="Finances section"
          value={section}
          onValueChange={relist((v: string) => {
            setSection(v as Section);
            setShelf(false);
          })}
          options={TABS}
        />
        <ListTools
          query={q}
          onQuery={relist(setQ)}
          filters={
            <FinanceFilters
              byKind={section === "loans"}
              which={which}
              onWhich={relist(setKind)}
              shelf={shelf}
              onShelf={relist(setShelf)}
              active={count}
              archived={archived}
            />
          }
          filtered={shelf || which !== "all"}
          newLabel={`New ${SECTIONS[section].noun}`}
          onNew={shelf ? null : () => ctx.go(newRecord(section, which))}
        />
      </TabHero>
      {list.length === 0 ? (
        <div className="py-10 text-center">
          <Hint>{emptyText(needle, q, shelf, section)}</Hint>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">{list.slice(0, shown).map((x) => x.row())}</ul>
      )}
      <ShowMore shown={shown} total={list.length} onMore={() => setShown((n) => n + PAGE)} />
    </>
  );
}
