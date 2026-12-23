import { useState } from "react";

import { HandCoinsIcon } from "@/components/icons";
import { ListTools, PAGE, ShowMore } from "@/components/list-tools";
import { runDeleteLoan } from "@/components/loan-view";
import { Hint, Pill } from "@/components/ui";
import { dealsOf } from "@/lib/deals";
import { type LoanTotals, loanTotals } from "@/lib/ledger";
import { type LoanState, loanState, owedNow, shortDate } from "@/lib/loans";
import { type Loan, type LoanKind, live, today } from "@/lib/model";
import { type Cur, moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import {
  CloseIcon,
  GlassMenuGroup,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassTabs,
  TabHero,
} from "@/ui";

type Section = "loans" | "investments";
type Which = "all" | "lent" | "borrowed";

const KIND_LABEL: Record<LoanKind, string> = {
  lent: "Lent",
  borrowed: "Borrowed",
  invested: "Invested",
};
const KIND_COLOUR = { lent: "green", borrowed: "orange", invested: "gray" } as const;

/** The person when the deal has a name, and the next due date; else when it started. */
function rowLine(loan: Loan, st: LoanState, asOf: string): string {
  const next = st.next ? `next due ${shortDate(st.next.date, asOf)}` : "";
  const line = [loan.name ? loan.person : "", next].filter(Boolean).join(" · ");
  return line || `since ${shortDate(loan.start, asOf)}`;
}

function LoanRow({ loan, ctx, asOf }: { loan: Loan; ctx: Ctx; asOf: string }) {
  const st = loanState(loan, asOf);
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
          <Pill text={KIND_LABEL[loan.kind]} colour={KIND_COLOUR[loan.kind]} />
          {st.overdueCount > 0 && <Pill text="Overdue" colour="orange" />}
          {st.paidOff && <Pill text="Paid off" colour="blue" />}
        </span>
        <span className="text-sm text-neutral-500">{rowLine(loan, st, asOf)}</span>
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
  investing,
  which,
  onWhich,
  shelf,
  onShelf,
  active,
  archived,
}: {
  investing: boolean;
  which: Which;
  onWhich: (v: Which) => void;
  shelf: boolean;
  onShelf: (v: boolean) => void;
  active: number;
  archived: number;
}) {
  return (
    <>
      {!investing && (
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

function bandStats(t: LoanTotals, investing: boolean, nextPayout: string | undefined, cur: Cur) {
  const dash = (v: number) => (v ? moneyMinor(v, cur) : "—");
  if (investing)
    return [
      { value: dash(t.putIn), label: "put in" },
      { value: dash(t.returns), label: "returns received" },
      { value: dash(t.worth), label: "worth" },
      { value: nextPayout ? shortDate(nextPayout, today()) : "—", label: "next payout" },
    ];
  return [
    { value: dash(t.owedToYou), label: "owed to you" },
    { value: dash(t.youOwe), label: "you owe" },
    { value: String(t.overdue), label: "overdue" },
    {
      value: t.owedToYou || t.youOwe ? moneyMinor(t.owedToYou - t.youOwe, cur) : "—",
      label: "net",
    },
  ];
}

function summaryLine(
  total: number,
  count: number,
  archived: number,
  missing: number,
  investing: boolean,
) {
  if (!total) return "Money lent, borrowed or invested";
  const noun = investing ? "investment" : "loan";
  return `${count} ${noun}${count === 1 ? "" : "s"}${archived ? ` · ${archived} archived` : ""}${
    missing ? ` · ${missing} left out (no exchange rate yet)` : ""
  }`;
}

function emptyText(needle: string, q: string, shelf: boolean, investing: boolean) {
  if (needle) return `Nothing matches “${q}”.`;
  if (shelf) return "Nothing archived.";
  return investing
    ? "No investments yet — add one with + for a deposit, a share or a bond."
    : "No loans yet — add one with + for money you lent or borrowed.";
}

function earliestNext(loans: Loan[], asOf: string): string | undefined {
  return live(loans)
    .map((l) => loanState(l, asOf).next?.date)
    .filter((d): d is string => !!d)
    .sort()[0];
}

function kicker(shelf: boolean, investing: boolean): string {
  if (shelf) return "Archive";
  return investing ? "Your investments" : "Your loans";
}

/** The kind a new deal starts as: what the section and the Kind filter show. */
function newKind(investing: boolean, which: Which): LoanKind {
  if (investing) return "invested";
  return which === "borrowed" ? "borrowed" : "lent";
}

function visibleLoans(inSection: Loan[], f: { shelf: boolean; which: Which; needle: string }) {
  return inSection
    .filter((l) => !!l.archived === f.shelf)
    .filter((l) => l.kind === "invested" || f.which === "all" || l.kind === f.which)
    .filter(
      (l) => !f.needle || `${l.person} ${l.name || ""} ${l.notes}`.toLowerCase().includes(f.needle),
    )
    .sort((a, b) => (a.name || a.person).localeCompare(b.name || b.person));
}

export function FinancesView({ ctx }: { ctx: Ctx }) {
  const [section, setSection] = useState<Section>("loans");
  const [q, setQ] = useState("");
  const [which, setWhich] = useState<Which>("all");
  const [shelf, setShelf] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const { data, rates } = ctx;
  const cur = data.settings.currency;
  const asOf = today();
  const deals = dealsOf(data);
  const t = loanTotals(deals, rates, cur, asOf);
  const investing = section === "investments";
  const needle = q.trim().toLowerCase();
  const inSection = deals.filter((l) => (l.kind === "invested") === investing);
  const archived = inSection.length - live(inSection).length;
  const list = visibleLoans(inSection, { shelf, which, needle });

  const nextPayout = investing ? earliestNext(inSection, asOf) : undefined;

  const reset = () => setShown(PAGE);
  const count = live(inSection).length;

  return (
    <>
      <TabHero
        tone="violet"
        icon={<HandCoinsIcon />}
        title="Finances"
        summary={summaryLine(deals.length, count, archived, t.missing, investing)}
        kicker={kicker(shelf, investing)}
        stats={bandStats(t, investing, nextPayout, cur)}
      >
        <GlassTabs
          aria-label="Finances section"
          value={section}
          onValueChange={(v) => {
            setSection(v as Section);
            setShelf(false);
            reset();
          }}
          options={[
            { value: "loans", label: "Loans" },
            { value: "investments", label: "Investments" },
          ]}
        />
        <ListTools
          query={q}
          onQuery={(v) => {
            setQ(v);
            reset();
          }}
          filters={
            <FinanceFilters
              investing={investing}
              which={which}
              onWhich={(v) => {
                setWhich(v);
                reset();
              }}
              shelf={shelf}
              onShelf={(v) => {
                setShelf(v);
                reset();
              }}
              active={inSection.length - archived}
              archived={archived}
            />
          }
          filtered={shelf || (!investing && which !== "all")}
          newLabel={investing ? "New investment" : "New loan"}
          onNew={
            shelf
              ? null
              : () =>
                  ctx.go({
                    kind: "loan-edit",
                    id: null,
                    fromView: false,
                    kind0: newKind(investing, which),
                  })
          }
        />
      </TabHero>
      {list.length === 0 ? (
        <div className="py-10 text-center">
          <Hint>{emptyText(needle, q, shelf, investing)}</Hint>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.slice(0, shown).map((l) => (
            <LoanRow key={l.id} loan={l} ctx={ctx} asOf={asOf} />
          ))}
        </ul>
      )}
      <ShowMore shown={shown} total={list.length} onMore={() => setShown((n) => n + PAGE)} />
    </>
  );
}
