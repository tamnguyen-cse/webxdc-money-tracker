import { useState } from "react";

import { confirmArchive, confirmDelete, tell } from "@/components/ask";
import { PAGE, ShowMore } from "@/components/list-tools";
import { MoveRow } from "@/components/move-row";
import { type MoreAction, RecordPage } from "@/components/record-page";
import { Banner, BlockTitle, Hint, Pill, Row, Rows } from "@/components/ui";
import {
  accountById,
  archiveAccount,
  archiveProblem,
  balanceOf,
  defaultAccountId,
  deleteProblem,
  isEveryday,
  removeAccount,
} from "@/lib/accounts";
import { type Estimate, splitEstimate } from "@/lib/covering";
import { NO_FILTER, bookingSpend, dailyBookings, dailyMoves } from "@/lib/ledger";
import { type Account, colourIn, plural, today } from "@/lib/model";
import { type Cur, minor, moneyMinor, unitOf } from "@/lib/money";
import type { Ctx, Nav } from "@/lib/nav";
import { GlassButton, TINTED } from "@/ui";

/** The account whose page shows: it stays under its own panes and what was opened from it. */
export function accountPageId(n: Nav): string | null {
  switch (n?.kind) {
    case "account":
    case "set-balance":
      return n.id;
    case "account-edit":
      return n.fromView ? n.id : null;
    case "move":
    case "move-edit":
    case "loan":
    case "loan-entry":
    case "asset":
    case "asset-edit":
    case "asset-entry":
    case "asset-price":
      return n.account ?? null;
    case "loan-edit":
      // Borrow has only its preset, and stays over the page it was asked from; a pawn does not
      return n.account ?? (n.asset ? null : (n.preset?.account ?? null));
    default:
      return null;
  }
}

/** "€300.00 of €1,000.00 · 30%"; `balance` in minor units, `target` in whole ones. */
export function progressLine(balance: number, target: number, cur: Cur): string {
  const goal = minor(target, cur);
  const percent = Math.max(0, Math.floor((balance * 100) / goal));
  return `${moneyMinor(balance, cur)} of ${moneyMinor(goal, cur)} · ${percent}%`;
}

/**
 * What the page says of the splits an account covers. `low` only when splits are what take the
 * account below zero; `balance` in minor units.
 */
export function estimateLines(e: Estimate | null, balance: number, cur: Cur) {
  const after = e?.after ?? null;
  return {
    value: after === null ? "" : `about ${moneyMinor(after, cur)}`,
    note: e?.missing
      ? `The estimate leaves out ${plural(e.missing, "split")} (no exchange rate yet).`
      : "",
    low: after !== null && after < 0 && balance >= 0,
  };
}

type SummaryProps = { a: Account; balance: number; isDefault: boolean; after: string };

function Summary({ a, balance, isDefault, after }: SummaryProps) {
  return (
    <Rows>
      <Row label="Balance">
        <b
          className={`text-lg tabular-nums ${balance < 0 ? "text-red-600 dark:text-red-400" : ""}`}
        >
          {moneyMinor(balance, a.currency)}
        </b>
      </Row>
      {after && (
        <Row label="After splits">
          <span className="min-w-0 break-words text-neutral-500 tabular-nums">{after}</span>
        </Row>
      )}
      <Row label="Type">
        {isDefault && <Pill text="Default" colour="blue" />}
        <Pill text={a.type === "fund" ? "Fund" : "Wallet"} colour={a.color} />
      </Row>
      {a.purpose && (
        <Row label="Purpose">
          <span className="min-w-0 break-words">{a.purpose}</span>
        </Row>
      )}
      {a.type === "fund" && !!a.target && (
        <Row label="Target">
          <span className="tabular-nums">{progressLine(balance, a.target, a.currency)}</span>
        </Row>
      )}
      {a.type === "fund" && a.targetDate && <Row label="Target date">{a.targetDate}</Row>}
    </Rows>
  );
}

/** The ways out of an overspent account; `balance` in minor units, below zero. */
export function overspentWays(id: string, balance: number, cur: Cur): { label: string; to: Nav }[] {
  const add = (kind: "income" | "move"): Nav => ({
    kind: "move-edit",
    id: null,
    fromView: false,
    preset: { kind, to: id },
    account: id,
  });
  const borrow: Nav = {
    kind: "loan-edit",
    id: null,
    fromView: false,
    kind0: "borrowed",
    preset: { account: id, amount: -balance / unitOf(cur) },
  };
  return [
    { label: "Add income", to: add("income") },
    { label: "Move money", to: add("move") },
    { label: "Borrow", to: borrow },
  ];
}

function Overspent({ ctx, a, balance }: { ctx: Ctx; a: Account; balance: number }) {
  return (
    <Banner>
      <p className="font-semibold text-red-600 dark:text-red-400">
        Overspent by {moneyMinor(-balance, a.currency)}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {overspentWays(a.id, balance, a.currency).map((w) => (
          <button
            key={w.label}
            type="button"
            onClick={() => ctx.go(w.to)}
            className="h-10 grow rounded-xl bg-current/8 px-3 font-medium whitespace-nowrap"
          >
            {w.label}
          </button>
        ))}
      </div>
    </Banner>
  );
}

function MonthSpending({ ctx, a }: { ctx: Ctx; a: Account }) {
  const filter = { ...NO_FILTER, account: a.id, month: today().slice(0, 7) };
  const spent = bookingSpend(dailyBookings(ctx.data, filter), a.currency, ctx.rates);
  return (
    <>
      <BlockTitle>This month’s spending</BlockTitle>
      {spent.length ? (
        <Rows>
          {spent.map(([category, c]) => (
            <div key={category} className="flex min-h-12 items-center justify-between gap-3">
              <Pill text={category} colour={colourIn(ctx.data, category)} />
              <span className="tabular-nums">{moneyMinor(c, a.currency)}</span>
            </div>
          ))}
        </Rows>
      ) : (
        <Hint>Nothing spent this month.</Hint>
      )}
    </>
  );
}

function Transactions({ ctx, a }: { ctx: Ctx; a: Account }) {
  const [shown, setShown] = useState(PAGE);
  const list = dailyMoves(ctx.data, { ...NO_FILTER, account: a.id });
  return (
    <>
      <BlockTitle>Transactions</BlockTitle>
      {list.length ? (
        <div>
          <ul className="flex flex-col gap-2">
            {list.slice(0, shown).map((m) => (
              <MoveRow key={m.id} ctx={ctx} m={m} account={a.id} />
            ))}
          </ul>
          <ShowMore shown={shown} total={list.length} onMore={() => setShown(shown + PAGE)} />
        </div>
      ) : (
        <Hint>No transactions yet.</Hint>
      )}
    </>
  );
}

function accountActions(ctx: Ctx, a: Account) {
  const close = () => ctx.go(null);
  const archive = async () => {
    const problem = archiveProblem(ctx.data, a.id);
    if (problem) return tell(`“${a.name}” can’t be archived`, problem);
    if (!(await confirmArchive(a.name))) return;
    ctx.change((s) => archiveAccount(s, a.id, today()));
    close();
    ctx.notify("Account archived");
  };
  const remove = async () => {
    const problem = deleteProblem(ctx.data, a.id);
    if (problem) return tell(`“${a.name}” can’t be deleted`, problem);
    if (!(await confirmDelete(a.name))) return;
    ctx.change((s) => removeAccount(s, a.id));
    close();
    ctx.notify("Account deleted");
  };
  const restore = () => {
    ctx.change((s) => {
      delete accountById(s, a.id)?.archived;
    });
    ctx.notify("Account restored");
  };
  const makeDefault = () => {
    ctx.change((s) => {
      s.settings.defaultAccount = a.id;
    });
    ctx.notify("Used for daily spending");
  };
  return { archive, remove, restore, makeDefault };
}

type Actions = ReturnType<typeof accountActions>;

export function moreActions(ctx: Ctx, a: Account, act: Actions): MoreAction[] {
  const del = { label: "Delete", run: () => void act.remove(), destructive: true };
  if (a.archived) {
    return deleteProblem(ctx.data, a.id) ? [] : [{ ...del, label: "Delete Forever" }];
  }
  const more: MoreAction[] = [
    { label: "Set balance", run: () => ctx.go({ kind: "set-balance", id: a.id }) },
  ];
  if (defaultAccountId(ctx.data) !== a.id) {
    more.push({ label: "Use for daily spending", run: act.makeDefault });
  }
  more.push({ label: "Archive", run: () => void act.archive() }, del);
  return more;
}

function AccountPage({ ctx, nav, a }: { ctx: Ctx; nav: Nav; a: Account }) {
  const act = accountActions(ctx, a);
  const balance = balanceOf(ctx.data, a.id, today());
  const estimate = a.archived ? null : splitEstimate(ctx.data, a, balance, ctx.rates);
  const after = estimateLines(estimate, balance, a.currency);
  const edit = () => ctx.go({ kind: "account-edit", id: a.id, fromView: true });
  return (
    <RecordPage
      open
      crumb="Daily"
      title={a.name}
      main={
        <GlassButton material="tinted" className={TINTED} onClick={a.archived ? act.restore : edit}>
          {a.archived ? "Restore" : "Edit"}
        </GlassButton>
      }
      more={moreActions(ctx, a, act)}
      // A transaction's page sits over this one and Escape reaches both.
      onClose={() => {
        if (nav?.kind === "account") ctx.go(null);
      }}
    >
      {a.archived && (
        <Banner>
          <Pill text={`Archived ${a.archived}`} colour="gray" /> Hidden from the list. Restore it to
          use it again.
        </Banner>
      )}
      {balance < 0 && !a.archived && <Overspent ctx={ctx} a={a} balance={balance} />}
      <Summary
        a={a}
        balance={balance}
        isDefault={defaultAccountId(ctx.data) === a.id}
        after={after.value}
      />
      {after.note && <Hint>{after.note}</Hint>}
      {after.low && <Hint warn>Your share of splits would take this account below zero.</Hint>}
      <MonthSpending ctx={ctx} a={a} />
      <Transactions ctx={ctx} a={a} />
    </RecordPage>
  );
}

/** A wallet's or fund's page: its balance, this month's spending and its transactions. */
export function AccountView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const a = accountById(ctx.data, accountPageId(nav) ?? undefined);
  return a && isEveryday(a) ? <AccountPage key={a.id} ctx={ctx} nav={nav} a={a} /> : null;
}
