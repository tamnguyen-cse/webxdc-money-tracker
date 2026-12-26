/**
 * Groups of assets, a camera collection say. A group is an account of type "collection" that its
 * assets name; a cost they share is ordinary spending that names the group in `asset`. Its figures
 * are worked out from its assets, never stored. The screen says "Group": in the code a `Group` is
 * a split.
 *
 * The write functions change the AppState they are given: call them on a copy.
 */

import { removeAccount } from "@/lib/accounts";
import { type AssetState, assetById, assetState, assetsOf, upkeepOf } from "@/lib/assets";
import { type Account, type AppState, plural, today } from "@/lib/model";
import { type Cur, type Rates, convertMinor, minor } from "@/lib/money";

export const collectionsOf = (s: AppState): Account[] =>
  s.accounts.filter((a) => a.type === "collection");

export const collectionById = (s: AppState, id?: string): Account | undefined =>
  collectionsOf(s).find((a) => a.id === id);

/** The asset's group, when it is on this device. */
export const collectionOf = (s: AppState, asset: Account): Account | undefined =>
  collectionById(s, asset.collection);

/** Its assets, archived ones included. */
export const membersOf = (s: AppState, id: string): Account[] =>
  assetsOf(s).filter((a) => a.collection === id);

/** What a cost can be booked on: an asset or a group. */
export const costTarget = (s: AppState, id?: string): Account | undefined =>
  assetById(s, id) ?? collectionById(s, id);

export type CollectionState = {
  /** How many assets have each status, those left out of the figures included. */
  owned: number;
  sold: number;
  lost: number;
  /** Minor units of the group's currency. */
  spent: number;
  shared: number;
  gotBack: number;
  stillOwned: number;
  /** null until something was sold or lost. */
  gain: number | null;
  endedCost: number;
  /** null while nothing owned has a price, or nothing is owned. */
  ifAllSold: number | null;
  /** Got back − Spent; null while anything is owned, or nothing was sold or lost. */
  result: number | null;
  /** Owned assets with no market price. */
  unpriced: number;
  /** Assets with no rate, or no buy here. */
  missing: number;
};

const isEnded = (st: AssetState): boolean => st.status === "sold" || st.status === "lost";

/* One asset in the group's currency; null when it cannot be counted. Whole amounts are converted,
   and the gain is their difference, so the figures add up. */
type Part = { ended: boolean; cost: number; gotBack: number; price: number | null };

function partOf(a: Account, st: AssetState, rates: Rates | null, to: Cur): Part | null {
  if (st.buy === null) return null;
  const conv = (v: number) => convertMinor(rates, v, a.currency, to);
  const own = st.buy + st.upkeep;
  const cost = conv(own);
  if (Number.isNaN(cost)) return null;
  const ended = isEnded(st);
  return {
    ended,
    cost,
    /* Its result plus its cost: a sale's price, or the pawn money kept on one not redeemed. */
    gotBack: ended ? conv((st.result ?? 0) + own) : 0,
    price: ended || !a.market ? null : conv(minor(a.market.price, a.currency)),
  };
}

const sumOf = (parts: Part[], value: (p: Part) => number): number =>
  parts.reduce((total, p) => total + value(p), 0);

/** What a group cost, brought back and may still bring, on `asOf`. */
export function collectionState(
  s: AppState,
  c: Account,
  rates: Rates | null,
  asOf: string,
): CollectionState {
  const members = membersOf(s, c.id).map((a) => ({ a, st: assetState(s, a, asOf) }));
  const parts = members
    .map(({ a, st }) => partOf(a, st, rates, c.currency))
    .filter((p) => p !== null);
  const ended = parts.filter((p) => p.ended);
  const kept = parts.filter((p) => !p.ended);
  const priced = kept.filter((p) => p.price !== null);
  const shared = upkeepOf(s, c.id, asOf).reduce(
    (total, m) => total + minor(m.toAmount ?? m.amount, c.currency),
    0,
  );
  const endedCost = sumOf(ended, (p) => p.cost);
  const stillOwned = sumOf(kept, (p) => p.cost);
  const gotBack = sumOf(ended, (p) => p.gotBack);
  const spent = endedCost + stillOwned + shared;
  const owned = members.filter((m) => !isEnded(m.st)).length;
  /* An asset without a price leaves on both sides: its cost alone would read as a loss. */
  const estimate =
    gotBack +
    sumOf(priced, (p) => p.price ?? 0) -
    (endedCost + shared + sumOf(priced, (p) => p.cost));
  return {
    owned,
    sold: members.filter((m) => m.st.status === "sold").length,
    lost: members.filter((m) => m.st.status === "lost").length,
    spent,
    shared,
    gotBack,
    stillOwned,
    gain: ended.length ? gotBack - endedCost : null,
    endedCost,
    ifAllSold: priced.length ? estimate : null,
    result: !owned && ended.length ? gotBack - spent : null,
    unpriced: kept.length - priced.length,
    missing: members.length - parts.length,
  };
}

/** "" or why it cannot be archived. */
export function collectionArchiveProblem(s: AppState, id: string, asOf: string): string {
  const owned = membersOf(s, id).filter((a) => !isEnded(assetState(s, a, asOf))).length;
  if (!owned) return "";
  const them = owned === 1 ? "it" : "them";
  return `It still holds ${plural(owned, "thing")} you own. Sell ${them} or move ${them} out first.`;
}

/** "" or why the asset's sale or loss cannot be deleted: it would be owned in a group put away. */
export function endDeleteProblem(s: AppState, assetId: string): string {
  const asset = assetById(s, assetId);
  const c = asset && collectionOf(s, asset);
  return c?.archived ? `Its group “${c.name}” is archived. Restore the group first.` : "";
}

/** Puts assets in the group, out of the one they were in, and takes others out of it. */
export function setMembers(
  s: AppState,
  id: string,
  change: { add: string[]; remove: string[] },
): void {
  for (const a of assetsOf(s)) {
    const joins = change.add.includes(a.id) && a.collection !== id;
    const leaves = change.remove.includes(a.id) && a.collection === id;
    if (!joins && !leaves) continue;
    if (joins) a.collection = id;
    else delete a.collection;
    a.updated = today();
  }
}

/** Removes the group alone: its assets are in none, and its shared costs stay as spending. */
export function removeCollection(s: AppState, id: string): void {
  for (const a of membersOf(s, id)) delete a.collection;
  for (const m of s.moves) {
    if (m.asset !== id) continue;
    delete m.asset;
    if (!m.to) delete m.toAmount;
  }
  removeAccount(s, id);
}
