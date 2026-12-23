import { CrossField } from "@/components/cross-field";
import { accountOptions } from "@/components/pickers";
import { Row, Select } from "@/components/ui";
import { accountById, accountName, balances } from "@/lib/accounts";
import type { EntrySide } from "@/lib/deals";
import type { Instalment } from "@/lib/loans";
import { type AppState, type Loan, type LoanEntryKind, type LoanKind, today } from "@/lib/model";
import { crossAmount } from "@/lib/money-draft";
import { type Cur, calcInvalid, readCalc, roundCur } from "@/lib/money";
import type { Ctx } from "@/lib/nav";

/* What the loan page and its panes share. */

export const loanLabel = (l: Loan) => l.name || l.person;

/** What is left to pay of an instalment. */
export const leftOf = (i: Instalment) => i.interest + i.base - i.paid;

/** What each entry is called on the page, and the title of its editor when it is new. */
export const ENTRY_WORDS: Record<LoanEntryKind, Record<LoanKind, { name: string; add: string }>> = {
  lend: {
    lent: { name: "Lent", add: "Lend More" },
    borrowed: { name: "Borrowed", add: "Borrow More" },
    invested: { name: "Put in", add: "Add More" },
  },
  repay: {
    lent: { name: "Repayment", add: "Record Repayment" },
    borrowed: { name: "Payment", add: "Record Payment" },
    invested: { name: "Return", add: "Record Return" },
  },
  charge: {
    lent: { name: "Charge", add: "Add Charge" },
    borrowed: { name: "Charge", add: "Add Charge" },
    invested: { name: "Charge", add: "Add Charge" },
  },
};

/** The account of an entry as the pane holds it: `account` is "" for none. */
export type SideDraft = {
  account: string;
  /** The amount in the account's currency; null while it follows the entry's amount. */
  typed: string | null;
};

/** What a saved entry used: its side, and the entry's own amount. */
export type SavedSide = EntrySide & { entryAmount: number };

/** A saved account amount stays as it is, so a later rate never moves it. */
export function savedSideDraft(s: AppState, saved: SavedSide, dealCur: Cur): SideDraft {
  const cur = accountById(s, saved.account)?.currency;
  // an account that has not arrived has no currency: the amounts have to say
  const unknown = !!saved.account && saved.amount !== saved.entryAmount;
  const differ = cur ? cur !== dealCur : unknown;
  return { account: saved.account, typed: differ ? String(saved.amount) : null };
}

/** The side after another account is chosen: a typed amount lasts while the currency does. */
function pickAccount(
  s: AppState,
  side: SideDraft,
  account: string,
  dealCur: Cur,
  saved: SavedSide | undefined,
): SideDraft {
  if (saved && account === saved.account) return savedSideDraft(s, saved, dealCur);
  const cur = accountById(s, account)?.currency;
  const keep = cur !== undefined && cur === accountById(s, side.account)?.currency;
  return { account, typed: keep ? side.typed : null };
}

/** `cur` and `text` are set only when the account keeps another currency than the deal. */
type SideResult = { side: EntrySide; problem: string; cur: Cur | null; text: string };

/** What Save writes for the account, given the entry's `amount` in the deal's currency. */
export function sideResult(ctx: Ctx, draft: SideDraft, amount: number, dealCur: Cur): SideResult {
  const plain = { problem: "", cur: null, text: "" };
  const { account, typed } = draft;
  if (!account) return { ...plain, side: { account, amount: 0 } };
  const cur = accountById(ctx.data, account)?.currency;
  if (!cur || cur === dealCur) {
    const kept = !cur && typed !== null ? Number(typed) : amount;
    return { ...plain, side: { account, amount: kept } };
  }
  const follows = crossAmount(amount, dealCur, cur, ctx.rates);
  const text = typed ?? (follows > 0 ? String(follows) : "");
  const value = calcInvalid(text) ? NaN : roundCur(readCalc(text).n, cur);
  const problem = value > 0 ? "" : `Type the amount in ${cur}.`;
  return { side: { account, amount: value }, problem, cur, text };
}

/** The Account row of an entry and, across currencies, what left or reached that account. */
export function AccountRows({
  ctx,
  draft,
  amount,
  cur,
  saved,
  onChange,
}: {
  ctx: Ctx;
  draft: SideDraft;
  amount: number;
  cur: Cur;
  saved?: SavedSide | undefined;
  onChange: (next: SideDraft) => void;
}) {
  const r = sideResult(ctx, draft, amount, cur);
  return (
    <>
      <Row label="Account">
        <Select
          label="Account"
          value={draft.account}
          options={accountOptions(ctx.data, draft.account, "Not from an account")}
          onChange={(account) => onChange(pickAccount(ctx.data, draft, account, cur, saved))}
        />
      </Row>
      {r.cur && (
        <CrossField
          label={`In ${accountName(ctx.data, draft.account)}`}
          cur={r.cur}
          value={r.text}
          onChange={(typed) => onChange({ ...draft, typed })}
        />
      )}
    </>
  );
}

/* Later than any date a move can carry, to count the future ones too. */
const ALL_DATES = "9999-12-31";

/**
 * "the balance of Bank changes": the currents and funds that `edit` would move, today or
 * later; "" when none would.
 */
export function balanceChange(s: AppState, edit: (draft: AppState) => void): string {
  const after = structuredClone(s);
  edit(after);
  const pairs = [today(), ALL_DATES].map((d) => [balances(s, d), balances(after, d)] as const);
  const names = s.accounts
    .filter((a) => pairs.some(([was, now]) => was.get(a.id) !== now.get(a.id)))
    .map((a) => a.name);
  const last = names.pop();
  if (last === undefined) return "";
  if (!names.length) return `the balance of ${last} changes`;
  return `the balances of ${names.join(", ")} and ${last} change`;
}
