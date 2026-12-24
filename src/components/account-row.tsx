import { Pill } from "@/components/ui";
import { balances, defaultAccountId, everydayAccounts } from "@/lib/accounts";
import { splitEstimate } from "@/lib/covering";
import { type Account, today } from "@/lib/model";
import { moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";

const CARD =
  "rounded-2xl bg-white p-3 shadow-sm focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:bg-neutral-900";

function AccountCard({ ctx, a, balance }: { ctx: Ctx; a: Account; balance: number }) {
  const isDefault = defaultAccountId(ctx.data) === a.id;
  const estimate = a.archived ? null : splitEstimate(ctx.data, a, balance, ctx.rates);
  /* Only a complete figure: the card has no room to say what was left out. */
  const after = estimate && !estimate.missing ? estimate.after : null;
  return (
    <li className="flex shrink-0">
      <button
        type="button"
        onClick={() => ctx.go({ kind: "account", id: a.id })}
        className={`${CARD} flex w-40 flex-col items-start gap-1 text-left`}
      >
        <span className="flex w-full items-center gap-1.5 text-sm text-neutral-500">
          <span
            className="size-2.5 shrink-0 rounded-full"
            style={{ background: `var(--tag-${a.color}-tx)` }}
          />
          <span className="truncate">{a.name}</span>
        </span>
        <span
          className={`font-semibold tabular-nums ${balance < 0 ? "text-red-600 dark:text-red-400" : ""}`}
        >
          {moneyMinor(balance, a.currency)}
        </span>
        {after !== null && (
          <span className="w-full text-xs break-words text-neutral-500 tabular-nums">
            about {moneyMinor(after, a.currency)} after splits
          </span>
        )}
        {balance < 0 && !a.archived && (
          <span className="text-xs font-medium text-red-600 dark:text-red-400">Overspent</span>
        )}
        {isDefault && <Pill text="Default" colour="blue" />}
      </button>
    </li>
  );
}

/** The accounts strip at the top of Daily; `shelf` shows the archived ones. */
export function AccountRow({ ctx, shelf }: { ctx: Ctx; shelf: boolean }) {
  const list = everydayAccounts(ctx.data, shelf);
  const held = balances(ctx.data, today());
  const add = () => ctx.go({ kind: "account-edit", id: null, fromView: false });
  const none = !shelf && !list.length && !everydayAccounts(ctx.data, true).length;
  if (none) {
    return (
      <button
        type="button"
        onClick={add}
        className={`${CARD} mt-3 w-full py-6 font-medium text-blue-600 dark:text-blue-400`}
      >
        Create your first account
      </button>
    );
  }
  if (shelf && !list.length) return null;
  return (
    <ul
      aria-label="Accounts"
      className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pt-0.5 pb-2 [scrollbar-width:none]"
    >
      {list.map((a) => (
        <AccountCard key={a.id} ctx={ctx} a={a} balance={held.get(a.id) ?? 0} />
      ))}
      {!shelf && (
        <li className="flex shrink-0">
          <button
            type="button"
            onClick={add}
            className={`${CARD} min-h-20 w-32 font-medium text-blue-600 dark:text-blue-400`}
          >
            New account
          </button>
        </li>
      )}
    </ul>
  );
}
