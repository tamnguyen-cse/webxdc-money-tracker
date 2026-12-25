/**
 * What each move counts as. Spending and income book their own amount, or one line per category
 * for a move with `parts` (a completed split's); a repayment books only the interest and fees the
 * engine found in it, and an asset's sale or loss only the gain or loss. Moving money between
 * accounts books nothing.
 */

import { accountById, sideMinor } from "@/lib/accounts";
import { assetById, assetGain, assetIdOf, endOf } from "@/lib/assets";
import { dealById, dealIdOf } from "@/lib/deals";
import { type Split, loanSplits } from "@/lib/loans";
import type { Account, AppState, Move } from "@/lib/model";
import { type Cur, minor } from "@/lib/money";

export type Booking = {
  move: string;
  date: string;
  kind: "expense" | "income";
  category: string;
  account: string;
  minor: number;
  cur: Cur;
};

/** Each deal's repayment splits, so the engine runs once per deal. */
export type SplitCache = Map<string, Record<string, Split>>;

function splitsOf(s: AppState, dealId: string, cache: SplitCache): Record<string, Split> {
  let splits = cache.get(dealId);
  if (!splits) {
    const loan = dealById(s, dealId);
    splits = loan ? loanSplits(loan) : {};
    cache.set(dealId, splits);
  }
  return splits;
}

/* A spend or income: the amount on its one account's side, or nothing without that account. */
function plain(s: AppState, m: Move, kind: Booking["kind"]): Booking[] {
  const side = kind === "expense" ? "from" : "to";
  const a = accountById(s, m[side]);
  if (!a) return [];
  const line = { move: m.id, date: m.date, kind, account: a.id, cur: a.currency };
  if (!m.parts?.length) {
    return [{ ...line, category: m.category ?? "", minor: sideMinor(s, m, side) }];
  }
  return m.parts.map((p) => ({
    ...line,
    category: p.category,
    minor: minor(p.amount, a.currency),
  }));
}

/* A repayment's interest and fees, at the move's own rate when it used an account. */
function earned(s: AppState, m: Move, deal: Account, split: Split): Booking[] {
  const [at, other] = m.to === deal.id ? (["to", "from"] as const) : (["from", "to"] as const);
  const id = m[other];
  const account = accountById(s, id);
  if (id && !account) return [];
  const convert = (part: number) =>
    account ? Math.round((part * sideMinor(s, m, other)) / sideMinor(s, m, at)) : part;
  /* Rounded together, with fees the remainder, so the two never exceed what arrived. */
  const interest = convert(split.interest);
  const fees = convert(split.interest + split.fees) - interest;
  const parts: [string, number, number][] = [
    ["Interest", split.interest, interest],
    ["Fees", split.fees, fees],
  ];
  return parts
    .filter(([, part]) => part > 0)
    .map(([category, , c]) => ({
      move: m.id,
      date: m.date,
      kind: deal.type === "debt" ? "expense" : "income",
      category,
      account: account?.id ?? "",
      minor: c,
      cur: account?.currency ?? deal.currency,
    }));
}

/* An asset's gain or loss, converted at the sale's own rate. Nothing until its buy, the asset and
   the account that was paid are all here, or the whole price would read as a gain. */
function ended(s: AppState, m: Move): Booking[] {
  const asset = assetById(s, assetIdOf(m));
  const gain = asset && endOf(s, asset.id)?.id === m.id ? assetGain(s, asset.id) : null;
  const account = accountById(s, m.to);
  if (!asset || !gain || (m.to && !account)) return [];
  const [soldFor, arrived] = [sideMinor(s, m, "from"), sideMinor(s, m, "to")];
  const rated = account && soldFor > 0 && arrived > 0;
  const amount = Math.abs(rated ? Math.round((gain * arrived) / soldFor) : gain);
  if (!amount) return [];
  return [
    {
      move: m.id,
      date: m.date,
      kind: gain > 0 ? "income" : "expense",
      category: gain > 0 ? "Asset gain" : "Asset loss",
      account: account?.id ?? "",
      minor: amount,
      cur: rated ? account.currency : asset.currency,
    },
  ];
}

export function moveBookings(s: AppState, m: Move, cache: SplitCache = new Map()): Booking[] {
  if (m.kind === "spend") return plain(s, m, "expense");
  if (m.kind === "income") return plain(s, m, "income");
  if (m.kind === "sell" || m.kind === "lose") return ended(s, m);
  if (m.kind !== "repay") return [];
  const deal = accountById(s, dealIdOf(s, m));
  const split = deal && splitsOf(s, deal.id, cache)[m.id];
  return deal && split ? earned(s, m, deal, split) : [];
}

export function bookings(s: AppState): Booking[] {
  const cache: SplitCache = new Map();
  return s.moves.flatMap((m) => moveBookings(s, m, cache));
}
