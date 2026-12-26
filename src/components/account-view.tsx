import { MoveList } from "@/components/move-list";
import { ItemList } from "@/components/repeat-view";
import { askRemoval } from "@/components/remove";
import { Banner, Hint, MainButton } from "@/components/ui";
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
import { NO_FILTER, bookingSpend, dailyBookings } from "@/lib/ledger";
import { type Account, colourIn, plural, today } from "@/lib/model";
import { type Cur, minor, moneyMinor, unitOf } from "@/lib/money";
import { type Ctx, type Nav, carried } from "@/lib/nav";
import { repeatsUsing } from "@/lib/repeats";
import { BlockTitle, type PageAction, Pill, RecordPage, Row, Rows } from "@/ui";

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
    case "repeat":
    case "repeat-edit":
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
        {isDefault && <Pill colour="blue">Default</Pill>}
        <Pill colour={a.color}>{a.type === "fund" ? "Fund" : "Wallet"}</Pill>
      </Row>
      <Row label="Purpose">
        {a.purpose && <span className="min-w-0 break-words">{a.purpose}</span>}
      </Row>
      {a.type === "fund" && (
        <>
          <Row label="Target">
            {!!a.target && (
              <span className="tabular-nums">{progressLine(balance, a.target, a.currency)}</span>
            )}
          </Row>
          <Row label="Target date">{a.targetDate}</Row>
        </>
      )}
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
              <Pill colour={colourIn(ctx.data, category)}>{category}</Pill>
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

/** Deletes or archives an account once confirmed; `onDone` runs after it is gone. */
export async function runDeleteAccount(ctx: Ctx, a: Account, onDone?: () => void): Promise<void> {
  const picked = await askRemoval({
    name: a.name,
    archived: !!a.archived,
    deleteProblem: deleteProblem(ctx.data, a.id),
    archiveProblem: archiveProblem(ctx.data, a.id),
  });
  if (!picked) return;
  onDone?.();
  ctx.change((s) =>
    picked === "archive" ? archiveAccount(s, a.id, today()) : removeAccount(s, a.id),
  );
  ctx.notify(picked === "archive" ? "Account archived" : "Account deleted");
}

function accountActions(ctx: Ctx, a: Account) {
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
    ctx.notify("Default account changed");
  };
  return { restore, makeDefault };
}

/** The account's own entries of the ⋯ menu; an archived one is restored first. */
export function ownActions(ctx: Ctx, a: Account, makeDefault: () => void): PageAction[] {
  if (a.archived) return [];
  const set = { label: "Set balance", run: () => ctx.go({ kind: "set-balance", id: a.id }) };
  if (defaultAccountId(ctx.data) === a.id) return [set];
  return [set, { label: "Use for daily spending", run: makeDefault }];
}

/** An archived account that has transactions has no answer left to offer, so no Delete either. */
export const canAskDelete = (ctx: Ctx, a: Account): boolean =>
  !a.archived || !deleteProblem(ctx.data, a.id);

function AccountPage({ ctx, a }: { ctx: Ctx; a: Account }) {
  const act = accountActions(ctx, a);
  const balance = balanceOf(ctx.data, a.id, today());
  const estimate = a.archived ? null : splitEstimate(ctx.data, a, balance, ctx.rates);
  const after = estimateLines(estimate, balance, a.currency);
  const repeating = repeatsUsing(ctx.data, a.id);
  const edit = () => ctx.go({ kind: "account-edit", id: a.id, fromView: true });
  const add = () =>
    ctx.go({
      kind: "move-edit",
      id: null,
      fromView: false,
      preset: { kind: "spend", from: a.id },
      account: a.id,
    });
  return (
    <RecordPage
      crumb={a.archived ? "Daily / Archive" : "Daily"}
      title={a.name}
      {...(a.archived ? { onRestore: act.restore } : { onEdit: edit })}
      actions={ownActions(ctx, a, act.makeDefault)}
      {...(canAskDelete(ctx, a)
        ? { onDelete: () => void runDeleteAccount(ctx, a, () => ctx.go(null)) }
        : {})}
      onClose={() => ctx.go(null)}
    >
      {a.archived && (
        <Banner>
          <Pill colour="gray">Archived {a.archived}</Pill> Hidden from the list. Restore it to use
          it again.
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
      {!a.archived && <MainButton onClick={add}>Add transaction</MainButton>}
      <MonthSpending ctx={ctx} a={a} />
      {repeating.length > 0 && (
        <>
          <BlockTitle>Repeating</BlockTitle>
          <ItemList ctx={carried(ctx, { account: a.id })} list={repeating} account={a.id} />
        </>
      )}
      <BlockTitle>Transactions</BlockTitle>
      <MoveList ctx={ctx} account={a.id} />
    </RecordPage>
  );
}

/** A wallet's or fund's page: its balance, this month's spending and its transactions. */
export function AccountView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const a = accountById(ctx.data, accountPageId(nav) ?? undefined);
  return a && isEveryday(a) ? <AccountPage key={a.id} ctx={ctx} a={a} /> : null;
}
