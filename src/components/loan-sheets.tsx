import { CrossField } from "@/components/cross-field";
import { SEARCH_ACCOUNTS, accountOptions } from "@/components/pickers";
import { SelectRow } from "@/components/ui";
import { accountName } from "@/lib/accounts";
import {
  NOT_CHOSEN,
  type SavedSide,
  type SideDraft,
  type SideInput,
  pickAccount,
  sideResult,
} from "@/lib/deal-draft";
import type { Instalment } from "@/lib/loans";
import type { AppState, Loan, LoanEntryKind, LoanKind } from "@/lib/model";
import type { Ctx } from "@/lib/nav";

/* What the loan page and its panes share. */

export const loanLabel = (l: Loan) => l.name || l.person;

/** What is left to pay of an instalment. */
export const leftOf = (i: Instalment) => i.interest + i.base - i.paid;

/** What each entry is called on the page, and the title of its editor when it is new. */
export const ENTRY_WORDS: Record<LoanEntryKind, Record<LoanKind, { name: string; add: string }>> = {
  lend: {
    lent: { name: "Lent", add: "Lend more" },
    borrowed: { name: "Borrowed", add: "Borrow more" },
    invested: { name: "Put in", add: "Add more" },
  },
  repay: {
    lent: { name: "Repayment", add: "Record repayment" },
    borrowed: { name: "Payment", add: "Record payment" },
    invested: { name: "Return", add: "Record return" },
  },
  charge: {
    lent: { name: "Charge", add: "Add charge" },
    borrowed: { name: "Charge", add: "Add charge" },
    invested: { name: "Charge", add: "Add charge" },
  },
};

const NO_ACCOUNT = "Not from an account";

/**
 * The Account row's choices; the saved account stays one for as long as the entry is edited.
 * `none` words the choice of no account; null when one is needed.
 */
export function sideOptions(
  s: AppState,
  value: string,
  saved?: SavedSide,
  none: string | null = NO_ACCOUNT,
) {
  const unchosen = value === NOT_CHOSEN;
  const options = accountOptions(s, unchosen ? "" : value, none ?? undefined);
  if (unchosen && none === null) options.shift();
  if (unchosen) options.unshift({ value, label: "Choose an account" });
  const kept = saved?.account;
  if (!kept || options.some((o) => o.value === kept)) return options;
  return [...options, { value: kept, label: accountName(s, kept) }];
}

/** The Account row of an entry and, across currencies, what left or reached that account. */
export function AccountRows({
  ctx,
  draft,
  input,
  onChange,
  none = NO_ACCOUNT,
  label = "Account",
  error,
}: {
  ctx: Ctx;
  draft: SideDraft;
  input: SideInput;
  onChange: (next: SideDraft) => void;
  /** The choice of no account; null when one is needed. */
  none?: string | null;
  label?: string;
  error?: string | undefined;
}) {
  const r = sideResult(ctx.data, draft, input);
  return (
    <>
      <SelectRow
        label={label}
        value={draft.account}
        options={sideOptions(ctx.data, draft.account, input.saved, none)}
        search={SEARCH_ACCOUNTS}
        error={r.cur ? undefined : error}
        onChange={(account) => onChange(pickAccount(ctx.data, draft, account, input))}
      />
      {r.cur && (
        <CrossField
          label={`In ${accountName(ctx.data, draft.account)}`}
          cur={r.cur}
          value={r.text}
          error={error}
          onChange={(typed) => onChange({ ...draft, typed })}
        />
      )}
    </>
  );
}
