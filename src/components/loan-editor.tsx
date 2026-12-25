import { useRef, useState } from "react";

import { ask } from "@/components/ask";
import { closedProblem } from "@/components/loan-entry-sheet";
import { AccountRows } from "@/components/loan-sheets";
import {
  type TermsDraft,
  TermsFields,
  draftTerms,
  termsDraft,
} from "@/components/loan-terms-fields";
import { MoneyFields, curOptions } from "@/components/money-fields";
import { Sheet } from "@/components/sheet";
import {
  BlockTitle,
  ColourChoice,
  Hint,
  Row,
  Rows,
  Segmented,
  Select,
  fieldClass,
} from "@/components/ui";
import { accountById } from "@/lib/accounts";
import { assetById, buyOf, endOf, pawnProblem } from "@/lib/assets";
import { type SideDraft, type SideInput, sideResult, startAccount } from "@/lib/deal-draft";
import { dealById, defaultColour, writeDeal, writeEntry } from "@/lib/deals";
import { historyProblem, termsProblem } from "@/lib/loans";
import {
  type AppState,
  type Colour,
  type Loan,
  type LoanEntry,
  type LoanKind,
  keepExpr,
  keepOrig,
  today,
  uid,
} from "@/lib/model";
import {
  type MoneyDraft,
  type MoneyResult,
  autoRate,
  moneyDraft,
  moneyResult,
} from "@/lib/money-draft";
import type { Cur } from "@/lib/money";
import { type Ctx, type Nav, fromPage, useLatest } from "@/lib/nav";
import { GlassDialogClose } from "@/ui";

type LoanDraft = {
  kind: LoanKind;
  person: string;
  name: string;
  currency: Cur;
  /** Set once the user picked a currency, so the account no longer sets it. */
  currencySet: boolean;
  /** Where the first amount came from or went; only a new loan has it. */
  side: SideDraft;
  start: string;
  notes: string;
  /** The first amount lent; only a new loan has it. */
  money: MoneyDraft;
  terms: TermsDraft;
  /** The asset a debt is pawned for: it sets the kind and the currency. */
  pawnOf?: string | undefined;
  /** Null until picked: the deal keeps its own, or a new one its type's. */
  color: Colour | null;
};
type EditNav = Extract<Nav, { kind: "loan-edit" }>;

const NAME_MAX = 60;
const KINDS: { value: LoanKind; label: string }[] = [
  { value: "lent", label: "Lent" },
  { value: "borrowed", label: "Borrowed" },
  { value: "invested", label: "Invested" },
];
const PERSON_HINT: Record<LoanKind, string> = {
  lent: "Who did you lend to?",
  borrowed: "Who did you borrow from?",
  invested: "Whose venture is it?",
};
const LOCKED_HINT = "The kind and currency are fixed once the deal has entries.";
const PAWN_HINT = "A pawn debt stays in the currency of its asset.";
const NOUN: Record<LoanKind, string> = { lent: "Loan", borrowed: "Loan", invested: "Investment" };

function newLoanDraft(state: AppState, v: EditNav | null, rates: Ctx["rates"]): LoanDraft {
  const preset = v?.preset;
  const account = preset?.account ?? startAccount(state);
  const asset = assetById(state, v?.pawnOf);
  const currency = (asset ?? accountById(state, account))?.currency ?? state.settings.currency;
  return {
    kind: v?.pawnOf ? "borrowed" : (v?.kind0 ?? "lent"),
    person: "",
    name: asset ? `Pawn of ${asset.name}`.slice(0, NAME_MAX) : "",
    currency,
    currencySet: !!asset,
    pawnOf: v?.pawnOf,
    side: { account, typed: null },
    start: today(),
    notes: "",
    money: moneyDraft(preset ? { amount: preset.amount } : null, currency, rates),
    terms: termsDraft(undefined),
    color: null,
  };
}

export function loanDraft(
  state: AppState,
  l: Loan | undefined,
  v: EditNav | null,
  rates: Ctx["rates"],
): LoanDraft {
  if (!l) return newLoanDraft(state, v, rates);
  return {
    kind: l.kind,
    person: l.person,
    name: l.name ?? "",
    currency: l.currency,
    currencySet: true,
    pawnOf: l.pawnOf,
    side: { account: "", typed: null },
    start: l.start,
    notes: l.notes,
    money: moneyDraft(null, l.currency, rates),
    terms: termsDraft(l.terms),
    color: null,
  };
}

/** The first amount lent, in whole units, as the engine orders entries; 0 when there is none. */
function firstLend(entries: LoanEntry[]): number {
  const lends = entries.filter((e) => e.kind === "lend");
  lends.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return lends[0]?.amount ?? 0;
}

/** The loan the draft makes from `original` (or a new one), without its new first entry. */
export function draftLoan(d: LoanDraft, id: string, original: Loan | undefined): Loan {
  const loan: Loan = {
    id,
    kind: d.kind,
    person: d.person.trim(),
    currency: d.currency,
    start: d.start,
    notes: d.notes,
    updated: today(),
    terms: draftTerms(d.terms),
    entries: original ? original.entries : [],
  };
  if (d.name.trim()) loan.name = d.name.trim();
  if (d.pawnOf) loan.pawnOf = d.pawnOf;
  if (original?.archived) loan.archived = original.archived;
  return loan;
}

/** Its kind and currency are fixed: the asset sets them, or its entries are kept in them. */
export const dealLocked = (d: LoanDraft, original: Loan | undefined): boolean =>
  !!d.pawnOf || !!original?.entries.length;

function dealProblem(d: LoanDraft, original: Loan | undefined, m: MoneyResult): string {
  if (!d.person.trim()) return "Say who the deal is with.";
  if (!d.start) return "Pick the start date.";
  if (!original) return m.problem;
  const first = original.entries.reduce((a, e) => (e.date < a ? e.date : a), "9999-12-31");
  if (d.start > first) return `Pick a start on or before the first entry, ${first}.`;
  return "";
}

/**
 * "" or why the asset cannot be pawned like this. A saved pawn (`savedStart`) is checked only when
 * its start moves, so one whose asset has changed since can still be edited.
 */
export function pawnDraftProblem(
  s: AppState,
  d: Pick<LoanDraft, "pawnOf" | "start">,
  savedStart: string | undefined,
  asOf: string,
): string {
  if (!d.pawnOf || d.start === savedStart) return "";
  const bought = buyOf(s, d.pawnOf)?.date;
  const early = bought && d.start < bought;
  const date = early ? `Pick a date on or after ${bought}, when you got it.` : "";
  if (savedStart !== undefined) return date;
  if (!assetById(s, d.pawnOf)) return "The asset is no longer on this device.";
  const end = endOf(s, d.pawnOf);
  if (end) return `It was ${end.kind === "sell" ? "sold" : "lost"}, so it can’t be pawned.`;
  const ahead = d.start > asOf ? "Pick a date up to today." : "";
  return pawnProblem(s, d.pawnOf, asOf) || date || ahead;
}

/** What the first amount's account side is worked out from. */
const sideInput = (d: LoanDraft, rates: Ctx["rates"]): SideInput => ({
  money: d.money,
  cur: d.currency,
  rates,
});

/** "" or why the draft cannot be saved; the loan's history is checked under the new terms. */
export function loanProblem(
  ctx: Ctx,
  d: LoanDraft,
  original: Loan | undefined,
  m: MoneyResult,
): string {
  const closed = original ? closedProblem(original) : "";
  if (closed) return closed;
  const pawn = pawnDraftProblem(ctx.data, d, original?.start, today());
  const deal = dealProblem(d, original, m) || pawn;
  if (deal) return deal;
  const side = original ? "" : sideResult(ctx.data, d.side, sideInput(d, ctx.rates)).problem;
  if (side) return side;
  const loan = draftLoan(d, original?.id ?? "", original);
  const terms = termsProblem(loan, original ? firstLend(original.entries) : m.amount);
  return terms || (original ? historyProblem(loan) : "");
}

/** True when Save works the deal out again: its terms or its start moved. */
function recalculates(d: LoanDraft, original: Loan | undefined): boolean {
  if (!original) return false;
  const was = JSON.stringify(draftTerms(termsDraft(original.terms)));
  return was !== JSON.stringify(draftTerms(d.terms)) || d.start !== original.start;
}

/** Asks before Save works the deal out again; throws, keeping the pane open, on Cancel. */
async function confirmRecalculate(d: LoanDraft, original: Loan | undefined): Promise<void> {
  if (!recalculates(d, original)) return;
  const yes = await ask(
    "Recalculate this deal from the start?",
    "Interest, the schedule and the totals are worked out again under the new terms.",
    "Recalculate",
  );
  if (!yes) throw new Error("Not recalculated.");
}

/** Writes the draft's deal and, when it is new, its first lend. */
function commit(ctx: Ctx, d: LoanDraft, id: string, original: Loan | undefined) {
  const m = moneyResult(d.money, d.currency);
  const { side } = sideResult(ctx.data, d.side, sideInput(d, ctx.rates));
  ctx.change((s) => {
    writeDeal(s, draftLoan(d, id, dealById(s, id)), d.color ?? undefined);
    if (original) return;
    const lend: LoanEntry = { id: uid(), date: d.start, kind: "lend", amount: m.amount, notes: "" };
    keepOrig(lend, m.orig);
    keepExpr(lend, m.expr);
    writeEntry(s, id, lend, side);
  });
}

/** The pane's draft, reset whenever it opens for another loan. */
function useLoanDraft(ctx: Ctx, value: EditNav | null) {
  const original = dealById(ctx.data, value?.id);
  const initial = () => loanDraft(ctx.data, original, value, ctx.rates);
  const [forNav, setForNav] = useState(value);
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  if (value !== forNav) {
    setForNav(value);
    setDraft(initial());
    setTried(false);
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial());
  const set = (patch: Partial<LoanDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const m = moneyResult(draft.money, draft.currency);
  const problem = loanProblem(ctx, draft, original, m);
  return { original, draft, set, dirty, tried, setTried, problem };
}

/**
 * Where the closed editor leads; `saved` is the id Save wrote, or null on Cancel. A new deal
 * opens on its page, an edit goes back to the page it came from, Borrow to its account's, and a
 * pawn to its asset's, saved or not.
 */
export function closedEditor(
  value: EditNav | null,
  saved: string | null,
  original: string | undefined,
): Nav {
  if (value?.pawnOf) return fromPage(null, { account: value.account, asset: value.pawnOf });
  if (saved && !original) return { kind: "loan", id: saved };
  if (value?.fromView && original) {
    return fromPage({ kind: "loan", id: original }, value);
  }
  return value?.preset ? { kind: "account", id: value.preset.account } : null;
}

/** Creates a loan or investment, or edits its deal and terms. */
export function LoanEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "loan-edit" ? n : null));
  const { original, draft, set, dirty, tried, setTried, problem } = useLoanDraft(ctx, value);
  const savedId = useRef<string | null>(null);
  const noun = NOUN[draft.kind];
  const newTitle = draft.pawnOf ? "Pawn Asset" : `New ${noun}`;

  const save = async () => {
    setTried(true);
    if (problem) throw new Error(problem);
    if (original && !dirty) return;
    await confirmRecalculate(draft, original);
    const id = original?.id ?? uid();
    commit(ctx, draft, id, original);
    /* The pane shows until it has gone, and what it just wrote can make its draft a problem. */
    setTried(false);
    savedId.current = id;
    ctx.notify(original ? "Saved" : draft.pawnOf ? "Asset pawned" : `${noun} added`);
  };

  const onClose = (v: string) =>
    ctx.go(closedEditor(value, v === "save" ? savedId.current : null, original?.id));

  return (
    <Sheet
      open={open}
      title={original ? `Edit ${noun}` : newTitle}
      dirty={dirty}
      onClose={onClose}
      footer={
        <>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassDialogClose variant="solid" value="save" action={save}>
            Save
          </GlassDialogClose>
        </>
      }
    >
      <DealFields ctx={ctx} draft={draft} original={original} set={set} />
      <BlockTitle>Terms</BlockTitle>
      <TermsFields
        d={draft.terms}
        cur={draft.currency}
        set={(p) => set({ terms: { ...draft.terms, ...p } })}
      />
      <BlockTitle>Purpose</BlockTitle>
      <input
        aria-label="Purpose"
        placeholder="What is it for? (optional)"
        value={draft.notes}
        onChange={(event) => set({ notes: event.target.value })}
        className={`${fieldClass} w-full shrink-0`}
      />
      {tried && problem && (
        <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
          {problem}
        </p>
      )}
    </Sheet>
  );
}

function DealFields({
  ctx,
  draft,
  original,
  set,
}: {
  ctx: Ctx;
  draft: LoanDraft;
  original: Loan | undefined;
  set: (patch: Partial<LoanDraft>) => void;
}) {
  const pawned = !!draft.pawnOf;
  const locked = dealLocked(draft, original);
  const lockedHint = pawned ? PAWN_HINT : LOCKED_HINT;
  // an amount typed in the deal's currency follows it; one typed in another keeps its own
  const withCurrency = (currency: Cur): Partial<LoanDraft> => {
    const m = draft.money;
    const inCur = m.inCur === draft.currency ? currency : m.inCur;
    return { currency, money: autoRate({ ...m, inCur, rateSet: false }, currency, ctx.rates) };
  };
  const chooseSide = (side: SideDraft) => {
    const cur = accountById(ctx.data, side.account)?.currency;
    const follow = !draft.currencySet && cur && cur !== draft.currency;
    set(follow ? { side, ...withCurrency(cur) } : { side });
  };
  return (
    <>
      {!pawned && (
        <Segmented
          label="Kind"
          value={draft.kind}
          options={KINDS}
          disabled={locked}
          onChange={(kind) => set({ kind })}
        />
      )}
      <input
        aria-label="Person"
        placeholder={pawned ? "Who holds it?" : PERSON_HINT[draft.kind]}
        maxLength={40}
        value={draft.person}
        onChange={(event) => set({ person: event.target.value })}
        className={`${fieldClass} h-12 w-full shrink-0 text-[17px] font-semibold`}
      />
      <input
        aria-label="Name"
        placeholder="Name this deal (optional)"
        maxLength={NAME_MAX}
        value={draft.name}
        onChange={(event) => set({ name: event.target.value })}
        className={`${fieldClass} w-full shrink-0`}
      />
      <Rows>
        {!original && (
          <MoneyFields
            draft={draft.money}
            cur={draft.currency}
            rates={ctx.rates}
            onChange={(money) => set({ money })}
          />
        )}
        <Row label="Start">
          <input
            type="date"
            aria-label="Start date"
            value={draft.start}
            onChange={(event) => set({ start: event.target.value })}
            className={fieldClass}
          />
        </Row>
        {!original && (
          <AccountRows
            ctx={ctx}
            draft={draft.side}
            input={sideInput(draft, ctx.rates)}
            onChange={chooseSide}
          />
        )}
        <Row label="Currency">
          <Select
            label="Currency of this deal"
            value={draft.currency}
            disabled={locked}
            onChange={(v) => set({ ...withCurrency(v as Cur), currencySet: true })}
            options={curOptions(draft.currency)}
            className="w-44"
          />
        </Row>
      </Rows>
      <Hint>{locked ? lockedHint : "Amounts and interest are kept in this currency."}</Hint>
      <ColourChoice
        value={
          draft.color ?? accountById(ctx.data, original?.id)?.color ?? defaultColour(draft.kind)
        }
        onChange={(color) => set({ color })}
      />
    </>
  );
}
