import { useState } from "react";

import type { AppState, LoanEntryKind, LoanKind } from "@/lib/model";
import type { Rates } from "@/lib/money";

/** What a new transaction starts as. `from`, `to` and `asset` (for upkeep) are account ids. */
export type MovePreset = {
  kind: "spend" | "income" | "move";
  from?: string;
  to?: string;
  asset?: string;
};

/**
 * The pages a record was opened from. They stay under it, and leaving it returns to them: the
 * asset's first, then its group's (`collection`), the repeating item's (`repeat`), the account's,
 * and last All transactions (`ledger`) or Repeating (`repeats`).
 */
export type Under = {
  account?: string;
  asset?: string;
  collection?: string;
  repeat?: string;
  ledger?: true;
  repeats?: true;
};
type UnderAsset = Omit<Under, "asset">;

/**
 * Which page or pane is open. A record opens read-only first; its editor goes back to the view it
 * was opened from (`fromView`), and an expense's editor back to its split. A move, a deal and an
 * asset also carry the pages they were opened from (see `Under`).
 */
export type Nav =
  | { kind: "account"; id: string }
  | { kind: "account-edit"; id: string | null; fromView: boolean }
  | { kind: "set-balance"; id: string }
  | { kind: "ledger" }
  | ({ kind: "move"; id: string } & Under)
  | ({
      kind: "move-edit";
      id: string | null;
      fromView: boolean;
      preset?: MovePreset;
      /** The repeating item whose due occurrence is being entered. */
      due?: string;
    } & Under)
  | { kind: "repeats" }
  | ({ kind: "repeat"; id: string } & Omit<Under, "repeat">)
  | ({ kind: "repeat-edit"; id: string } & Omit<Under, "repeat">)
  | { kind: "group"; id: string }
  | { kind: "group-edit"; id: string | null; fromView: boolean }
  | { kind: "expense-edit"; group: string; id: string | null }
  | { kind: "group-complete"; id: string }
  | ({ kind: "loan"; id: string } & Under)
  | ({
      kind: "loan-edit";
      id: string | null;
      fromView: boolean;
      kind0?: LoanKind;
      /** A new deal's first amount, in whole units, and the account that receives or pays it. */
      preset?: { account: string; amount: number };
      /** The asset a new debt is pawned for. */
      pawnOf?: string;
    } & Under)
  | ({ kind: "loan-entry"; loan: string; entry: LoanEntryKind; id: string | null } & Under)
  | ({ kind: "asset"; id: string } & UnderAsset)
  | ({ kind: "asset-edit"; id: string | null } & UnderAsset)
  | ({ kind: "asset-entry"; id: string; entry: "buy" | "sell" | "lose" } & UnderAsset)
  | ({ kind: "asset-price"; id: string } & UnderAsset)
  | { kind: "collection"; id: string }
  | { kind: "collection-edit"; id: string }
  | { kind: "collection-assets"; id: string }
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
  /** The name of the tab on screen, which a page with none under it returns to. */
  home: string;
  /** The transactions repeating items added on this device, until `dismissAdded`. */
  added: readonly string[];
  dismissAdded: () => void;
};

const underFields = ({ account, asset, collection, repeat, ledger, repeats }: Under): Under => ({
  ...(account ? { account } : {}),
  ...(asset ? { asset } : {}),
  ...(collection ? { collection } : {}),
  ...(repeat ? { repeat } : {}),
  ...(ledger ? { ledger } : {}),
  ...(repeats ? { repeats } : {}),
});

/** The pages the record in `nav` was opened from. */
export const underOf = (nav: Nav): Under => underFields((nav ?? {}) as Under);

/**
 * Where `next` leads when the record on screen was opened from another page: a transaction and a
 * deal keep every page under them, an asset the ones under its own. Leaving (null) returns to the
 * one on top (see `Under`).
 */
export function fromPage(next: Nav, under: Under): Nav {
  const { asset, ...below } = underFields(under);
  if (!next) {
    if (asset) return { kind: "asset", id: asset, ...below };
    if (below.collection) return { kind: "collection", id: below.collection };
    const { repeat, ...rest } = below;
    if (repeat) return { kind: "repeat", id: repeat, ...rest };
    if (below.account) return { kind: "account", id: below.account };
    if (below.repeats) return { kind: "repeats" };
    return below.ledger ? { kind: "ledger" } : null;
  }
  switch (next.kind) {
    case "move":
    case "move-edit":
    case "loan":
    case "loan-edit":
    case "loan-entry":
      return { ...next, ...below, ...(asset ? { asset } : {}) };
    case "asset":
    case "asset-edit":
    case "asset-entry":
    case "asset-price":
    case "repeat":
    case "repeat-edit":
      return { ...next, ...below };
    default:
      return next;
  }
}

/** True while All transactions shows, or stays under what was opened from it. */
export const ledgerOpen = (nav: Nav): boolean => nav?.kind === "ledger" || !!underOf(nav).ledger;

/** True while Repeating shows, or stays under what was opened from it. */
export const repeatsOpen = (nav: Nav): boolean => nav?.kind === "repeats" || !!underOf(nav).repeats;

/** `ctx` whose navigation keeps the pages a record was opened from. */
export const carried = (ctx: Ctx, under: Under): Ctx => ({
  ...ctx,
  go: (next) => ctx.go(fromPage(next, under)),
});

/** The asset whose page shows, under its own panes and what was opened from it. */
export function assetPageId(nav: Nav): string | null {
  switch (nav?.kind) {
    case "asset":
    case "asset-edit":
    case "asset-entry":
    case "asset-price":
      return nav.id;
    case "move":
    case "move-edit":
    case "loan":
    case "loan-edit":
    case "loan-entry":
      return nav.asset ?? null;
    default:
      return null;
  }
}

/** The group whose page shows, under its own panes and what was opened from it. */
export function collectionPageId(nav: Nav): string | null {
  switch (nav?.kind) {
    case "collection":
    case "collection-edit":
    case "collection-assets":
      return nav.id;
    default:
      return underOf(nav).collection ?? null;
  }
}

/** The repeating item whose page shows, under its editor and what was opened from it. */
export const repeatPageId = (nav: Nav): string | null =>
  nav?.kind === "repeat" || nav?.kind === "repeat-edit" ? nav.id : (underOf(nav).repeat ?? null);

/** The full-screen pages. An editor is one too, over the page it was opened from. */
export type PageKind =
  | "ledger"
  | "repeats"
  | "repeat"
  | "account"
  | "collection"
  | "asset"
  | "move"
  | "group"
  | "loan"
  | "editor";

const TOP_PAGE: Record<NonNullable<Nav>["kind"], PageKind | null> = {
  account: "account",
  "set-balance": "account",
  "account-edit": "editor",
  ledger: "ledger",
  repeats: "repeats",
  repeat: "repeat",
  "repeat-edit": "editor",
  collection: "collection",
  "collection-assets": "collection",
  "collection-edit": "editor",
  asset: "asset",
  "asset-entry": "asset",
  "asset-price": "asset",
  "asset-edit": "editor",
  move: "move",
  "move-edit": "editor",
  group: "group",
  "expense-edit": "group",
  "group-complete": "group",
  "group-edit": "editor",
  loan: "loan",
  "loan-entry": "loan",
  "loan-edit": "editor",
  about: null,
  help: null,
};

/** The page in sight: the ones under it stay mounted, but hidden (`Layer` in `app.tsx`). */
export const topPage = (nav: Nav): PageKind | null => (nav ? TOP_PAGE[nav.kind] : null);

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
