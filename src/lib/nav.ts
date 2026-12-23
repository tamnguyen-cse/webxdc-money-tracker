import { useState } from "react";

import type { AppState, LoanEntryKind, LoanKind } from "@/lib/model";
import type { Rates } from "@/lib/money";

/** What a new transaction starts as. `from` and `to` are account ids. */
export type MovePreset = { kind: "spend" | "income" | "move"; from?: string; to?: string };

/**
 * Which pane is open. A record opens read-only first; its editor goes back to the view it was
 * opened from (`fromView`), and an expense's editor back to its split. A move's or a deal's
 * `account` is the account page it was opened from, which stays under it and is returned to.
 */
export type Nav =
  | { kind: "account"; id: string }
  | { kind: "account-edit"; id: string | null; fromView: boolean }
  | { kind: "set-balance"; id: string }
  | { kind: "move"; id: string; account?: string }
  | {
      kind: "move-edit";
      id: string | null;
      fromView: boolean;
      preset?: MovePreset;
      account?: string;
    }
  | { kind: "group"; id: string }
  | { kind: "group-edit"; id: string | null; fromView: boolean }
  | { kind: "expense-edit"; group: string; id: string | null }
  | { kind: "group-complete"; id: string }
  | { kind: "loan"; id: string; account?: string }
  | {
      kind: "loan-edit";
      id: string | null;
      fromView: boolean;
      kind0?: LoanKind;
      /** A new deal's first amount, in whole units, and the account that receives or pays it. */
      preset?: { account: string; amount: number };
      account?: string;
    }
  | {
      kind: "loan-entry";
      loan: string;
      entry: LoanEntryKind;
      id: string | null;
      account?: string;
    }
  | { kind: "about" }
  | { kind: "help" }
  | null;

/** What every view and pane gets: the data, the one way to change it, and navigation. */
export type Ctx = {
  data: AppState;
  change: (edit: (draft: AppState) => void) => void;
  rates: Rates | null;
  go: (next: Nav) => void;
  /** Shows a toast once the pane it follows has gone. */
  notify: (text: string) => void;
};

/**
 * Where `next` leads when the deal on screen was opened from an account page: the deal's page
 * and panes keep `account`, and leaving the deal returns to that account's page.
 */
export function fromAccount(next: Nav, account: string | undefined): Nav {
  if (!account) return next;
  if (!next) return { kind: "account", id: account };
  const deal = next.kind === "loan" || next.kind === "loan-edit" || next.kind === "loan-entry";
  return deal ? { ...next, account } : next;
}

/** `ctx` whose navigation keeps the account page a deal was opened from. */
export const carried = (ctx: Ctx, account: string | undefined): Ctx => ({
  ...ctx,
  go: (next) => ctx.go(fromAccount(next, account)),
});

/**
 * The last value `pick` found in `nav`, kept while its pane closes, so the pane keeps its
 * content as it animates out. `open` says whether it is the open one.
 */
export function useLatest<T>(
  nav: Nav,
  pick: (nav: Nav) => T | null,
): { open: boolean; value: T | null } {
  const now = pick(nav);
  const [last, setLast] = useState<T | null>(now);
  if (now !== null && now !== last) setLast(now);
  return { open: now !== null, value: now ?? last };
}
