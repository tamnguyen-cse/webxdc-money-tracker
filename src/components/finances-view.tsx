import { useState } from "react";

import { HandCoinsIcon } from "@/components/icons";
import { ListTools, PAGE, ShowMore } from "@/components/list-tools";
import { Hint, Pill } from "@/components/ui";
import { loanTotals } from "@/lib/ledger";
import { loanState, owedNow } from "@/lib/loans";
import { type Loan, type LoanKind, live, today } from "@/lib/model";
import { moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import {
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

function LoanRow({ loan, ctx, asOf }: { loan: Loan; ctx: Ctx; asOf: string }) {
  const st = loanState(loan, asOf);
  const owed = owedNow(st);
  return (
    <li>
      <button
        type="button"
        onClick={() => ctx.go({ kind: "loan", id: loan.id })}
        className="flex w-full flex-col gap-1.5 rounded-2xl bg-white px-4 py-3 text-left shadow-sm dark:bg-neutral-900"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate font-medium">{loan.name || loan.person}</span>
          <span className="shrink-0 font-medium tabular-nums">
            {moneyMinor(owed, loan.currency)}
          </span>
        </span>
        <span className="flex flex-wrap gap-1.5">
          <Pill
            text={KIND_LABEL[loan.kind]}
            colour={loan.kind === "lent" ? "green" : loan.kind === "borrowed" ? "orange" : "gray"}
          />
          {st.overdueCount > 0 && <Pill text="Overdue" colour="orange" />}
          {st.paidOff && <Pill text="Paid off" colour="blue" />}
        </span>
        <span className="text-sm text-neutral-500">
          {[loan.name ? loan.person : "", st.next ? `next due ${st.next.date}` : ""]
            .filter(Boolean)
            .join(" · ") || `since ${loan.start}`}
        </span>
      </button>
    </li>
  );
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
  const t = loanTotals(data, rates, cur, asOf);
  const investing = section === "investments";
  const needle = q.trim().toLowerCase();
  const inSection = data.loans.filter((l) => (l.kind === "invested") === investing);
  const archived = inSection.length - live(inSection).length;
  const list = inSection
    .filter((l) => !!l.archived === shelf)
    .filter((l) => investing || which === "all" || l.kind === which)
    .filter(
      (l) => !needle || `${l.person} ${l.name || ""} ${l.notes}`.toLowerCase().includes(needle),
    )
    .sort((a, b) => (a.name || a.person).localeCompare(b.name || b.person));

  const nextPayout = investing
    ? live(inSection)
        .map((l) => loanState(l, asOf).next?.date)
        .filter((d): d is string => !!d)
        .sort()[0]
    : undefined;

  const reset = () => setShown(PAGE);
  const filters = (
    <>
      {!investing && (
        <GlassMenuGroup>
          <GlassMenuLabel>Kind</GlassMenuLabel>
          <GlassMenuRadioGroup
            value={which}
            onValueChange={(v: string) => {
              setWhich(v as Which);
              reset();
            }}
          >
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
          onValueChange={(v: string) => {
            setShelf(v === "archive");
            reset();
          }}
        >
          <GlassMenuRadioItem value="active">
            Active ({inSection.length - archived})
          </GlassMenuRadioItem>
          <GlassMenuRadioItem value="archive">Archive ({archived})</GlassMenuRadioItem>
        </GlassMenuRadioGroup>
      </GlassMenuGroup>
    </>
  );

  const dash = (v: number) => (v ? moneyMinor(v, cur) : "—");
  const stats = investing
    ? [
        { value: dash(t.putIn), label: "put in" },
        { value: dash(t.returns), label: "returns received" },
        { value: dash(t.putIn + t.returns), label: "worth" },
        { value: nextPayout ?? "—", label: "next payout" },
      ]
    : [
        { value: dash(t.owedToYou), label: "owed to you" },
        { value: dash(t.youOwe), label: "you owe" },
        { value: String(t.overdue), label: "overdue" },
        {
          value: t.owedToYou === t.youOwe ? "—" : moneyMinor(t.owedToYou - t.youOwe, cur),
          label: "net",
        },
      ];
  const count = live(inSection).length;

  return (
    <>
      <TabHero
        tone="violet"
        icon={<HandCoinsIcon />}
        title="Finances"
        summary={
          data.loans.length
            ? `${count} ${investing ? "investment" : "loan"}${count === 1 ? "" : "s"}${
                archived ? ` · ${archived} archived` : ""
              }${t.missing ? ` · ${t.missing} left out (no exchange rate yet)` : ""}`
            : "Money lent, borrowed or invested"
        }
        kicker={shelf ? "Archive" : investing ? "Your investments" : "Your loans"}
        stats={stats}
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
          filters={filters}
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
                    kind0: investing ? "invested" : which === "borrowed" ? "borrowed" : "lent",
                  })
          }
        />
      </TabHero>
      {list.length === 0 ? (
        <div className="py-10 text-center">
          <Hint>
            {needle
              ? `Nothing matches “${q}”.`
              : shelf
                ? "Nothing archived."
                : investing
                  ? "No investments yet — add one with + for a deposit, a share or a bond."
                  : "No loans yet — add one with + for money you lent or borrowed."}
          </Hint>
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
