import { accountById, isEveryday } from "@/lib/accounts";
import { assetById, assetIdOf } from "@/lib/assets";
import { dealIdOf } from "@/lib/deals";
import { moveTitle } from "@/lib/ledger";
import type { AppState, DealType, Move } from "@/lib/model";
import type { Ctx, Nav } from "@/lib/nav";
import { confirmDelete, tell } from "@/ui";

const DEAL_WORDS: Record<DealType, string> = {
  loan: "loan",
  debt: "debt",
  investment: "investment",
};

/** What a deal is called on its transactions. */
export const dealWord = (type: DealType): string => DEAL_WORDS[type];

/** The type of the deal a move belongs to, if it has one here. */
export const dealTypeOf = (s: AppState, m: Move): DealType | undefined =>
  accountById(s, dealIdOf(s, m))?.type as DealType | undefined;

export type Owner = { word: string; name: string; to: NonNullable<Nav> };

/** The deal or asset that owns a move, where alone it is changed or deleted; else null. */
export function ownerOf(s: AppState, m: Move): Owner | null {
  const type = dealTypeOf(s, m);
  const deal = dealIdOf(s, m);
  if (type && deal) {
    const name = accountById(s, deal)?.name ?? "";
    return { word: dealWord(type), name, to: { kind: "loan", id: deal } };
  }
  const asset = assetById(s, assetIdOf(m));
  return asset ? { word: "asset", name: asset.name, to: { kind: "asset", id: asset.id } } : null;
}

/** Which balances a delete changes, or "" when it touches no wallet or fund. */
function balanceNote(s: AppState, m: Move): string {
  const names = [m.from, m.to].flatMap((id) => {
    const a = accountById(s, id);
    return a && isEveryday(a) ? [a.name] : [];
  });
  if (!names.length) return "";
  const many = names.length > 1;
  return `The balance${many ? "s" : ""} of ${names.join(" and ")} change${many ? "" : "s"}.`;
}

/**
 * Deletes a transaction once confirmed; `onDone` runs after it is gone. One that a deal or an
 * asset owns stays: it can only be deleted there.
 */
export async function runDeleteMove(ctx: Ctx, m: Move, onDone?: () => void): Promise<void> {
  const title = moveTitle(ctx.data, m) || "Transaction";
  const owner = ownerOf(ctx.data, m);
  if (owner) {
    const whose = owner.name ? `the ${owner.word} “${owner.name}”` : `its ${owner.word}`;
    return tell(`“${title}” can’t be deleted here`, `It belongs to ${whose}. Change it there.`);
  }
  const detail = balanceNote(ctx.data, m);
  const sure = await confirmDelete({
    name: title,
    canArchive: false,
    ...(detail ? { detail } : {}),
  });
  if (!sure) return;
  ctx.change((s) => {
    s.moves = s.moves.filter((x) => x.id !== m.id);
  });
  onDone?.();
  ctx.notify("Transaction deleted");
}
