import { useState } from "react";

import { closedProblem } from "@/components/loan-entry-sheet";
import { AccountRows } from "@/components/loan-sheets";
import {
  type TermsDraft,
  TermsFields,
  draftTerms,
  termsDraft,
} from "@/components/loan-terms-fields";
import { CurrencyRow, MoneyFields } from "@/components/money-fields";
import {
  ColourField,
  DateRow,
  FormError,
  Hint,
  NotesField,
  TabsRow,
  TextRow,
} from "@/components/ui";
import { accountById } from "@/lib/accounts";
import { assetById, buyOf, endOf, pawnProblem } from "@/lib/assets";
import { type SideDraft, type SideInput, sideResult, startAccount } from "@/lib/deal-draft";
import { dealById, defaultColour, writeDeal, writeEntry } from "@/lib/deals";
import { type Errors, errorsOf, firstError } from "@/lib/errors";
import { historyProblem, termsErrors } from "@/lib/loans";
import {
  type AppState,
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
import { type Ctx, type Nav, fromPage } from "@/lib/nav";
import { BlockTitle, type Colour, EditorPage, Row, Rows, TitleField, ask } from "@/ui";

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

function startProblem(d: LoanDraft, original: Loan | undefined): string {
  if (!d.start) return "Pick the start date.";
  if (!original) return "";
  const first = original.entries.reduce((a, e) => (e.date < a ? e.date : a), "9999-12-31");
  return d.start > first ? `Pick a start on or before the first entry, ${first}.` : "";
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

type Field = "form" | "person" | "money" | "start" | "side" | "earn" | "payback" | "compound";

/* The terms and, on a saved deal, whether its history still adds up under them. */
function dealTermsErrors(d: LoanDraft, original: Loan | undefined, m: MoneyResult): Errors<Field> {
  const loan = draftLoan(d, original?.id ?? "", original);
  const terms = termsErrors(loan, original ? firstLend(original.entries) : m.amount);
  if (firstError(terms) || !original) return terms;
  return errorsOf({ form: historyProblem(loan) });
}

/** What stops Save, by field. The terms are judged only once the amount is right. */
export function loanErrors(
  ctx: Ctx,
  d: LoanDraft,
  original: Loan | undefined,
  m: MoneyResult,
): Errors<Field> {
  const closed = original ? closedProblem(original) : "";
  if (closed) return { form: closed };
  const isNew = !original;
  const pawn = pawnDraftProblem(ctx.data, d, original?.start, today());
  const own = errorsOf<Field>({
    person: d.person.trim() ? "" : "Say who the deal is with.",
    money: isNew ? m.problem : "",
    start: startProblem(d, original) || pawn,
    side: isNew ? sideResult(ctx.data, d.side, sideInput(d, ctx.rates)).problem : "",
  });
  return own.money || own.start ? own : { ...own, ...dealTermsErrors(d, original, m) };
}

export const loanProblem = (...args: Parameters<typeof loanErrors>): string =>
  firstError(loanErrors(...args));

/** True when Save works the deal out again: its terms or its start moved. */
function recalculates(d: LoanDraft, original: Loan | undefined): boolean {
  if (!original) return false;
  const was = JSON.stringify(draftTerms(termsDraft(original.terms)));
  return was !== JSON.stringify(draftTerms(d.terms)) || d.start !== original.start;
}

/** Asks before Save works the deal out again; false on Cancel, which keeps the editor open. */
async function confirmRecalculate(d: LoanDraft, original: Loan | undefined): Promise<boolean> {
  if (!recalculates(d, original)) return true;
  return ask(
    "Recalculate this deal from the start?",
    "Interest, the schedule and the totals are worked out again under the new terms.",
    "Recalculate",
  );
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

/**
 * Where the closed editor leads, saved or not: an edit to the page it came from, Borrow to its
 * account's, a pawn to its asset's, and a new deal to the list.
 */
export function closedEditor(value: EditNav, original: string | undefined): Nav {
  if (value.pawnOf) {
    return fromPage(null, {
      ...(value.account ? { account: value.account } : {}),
      asset: value.pawnOf,
    });
  }
  if (value.fromView && original) return fromPage({ kind: "loan", id: original }, value);
  return value.preset ? { kind: "account", id: value.preset.account } : null;
}

const crumbOf = (d: LoanDraft, editing: boolean): string => {
  if (editing) return "Finances / Edit";
  return d.pawnOf ? "Finances / Pawn" : "Finances / New";
};

function LoanEditorPage({ ctx, nav }: { ctx: Ctx; nav: EditNav }) {
  const original = dealById(ctx.data, nav.id ?? undefined);
  // the draft as opened: rates arriving later must not make an untouched one dirty
  const [opened] = useState(() => loanDraft(ctx.data, original, nav, ctx.rates));
  const [draft, setDraft] = useState(opened);
  const [tried, setTried] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(opened);
  const set = (patch: Partial<LoanDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const errors = loanErrors(ctx, draft, original, moneyResult(draft.money, draft.currency));
  const shown = tried ? errors : {};
  const noun = NOUN[draft.kind];
  const leave = () => ctx.go(closedEditor(nav, original?.id));

  const save = async () => {
    setTried(true);
    if (firstError(errors)) return;
    if (!original || dirty) {
      if (!(await confirmRecalculate(draft, original))) return;
      commit(ctx, draft, original?.id ?? uid(), original);
      ctx.notify(original ? `${noun} saved` : draft.pawnOf ? "Asset pawned" : `${noun} added`);
    }
    leave();
  };

  return (
    <EditorPage
      crumb={crumbOf(draft, !!original)}
      dirty={dirty}
      onSave={() => void save()}
      onClose={leave}
    >
      <FormError text={shown.form} />
      <DealFields ctx={ctx} draft={draft} original={original} set={set} errors={shown} />
      <BlockTitle>Terms</BlockTitle>
      <TermsFields
        d={draft.terms}
        cur={draft.currency}
        set={(p) => set({ terms: { ...draft.terms, ...p } })}
        errors={shown}
      />
      <ColourField
        value={
          draft.color ?? accountById(ctx.data, original?.id)?.color ?? defaultColour(draft.kind)
        }
        onChange={(color) => set({ color })}
      />
      <NotesField value={draft.notes} onChange={(notes) => set({ notes })} />
    </EditorPage>
  );
}

/** The editor page of a loan or investment: its deal and terms. */
export function LoanEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  return nav?.kind === "loan-edit" ? <LoanEditorPage ctx={ctx} nav={nav} /> : null;
}

type DealProps = {
  ctx: Ctx;
  draft: LoanDraft;
  original: Loan | undefined;
  set: (patch: Partial<LoanDraft>) => void;
  errors: Errors<Field>;
};

function DealFields({ ctx, draft, original, set, errors }: DealProps) {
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
      <TitleField
        value={draft.person}
        placeholder={pawned ? "Who holds it?" : PERSON_HINT[draft.kind]}
        error={errors.person}
        onChange={(person) => set({ person: person.slice(0, 40) })}
      />
      <Rows>
        {!pawned &&
          (locked ? (
            <Row label="Kind">{KINDS.find((k) => k.value === draft.kind)?.label}</Row>
          ) : (
            <TabsRow
              label="Kind"
              value={draft.kind}
              options={KINDS}
              onChange={(kind) => set({ kind })}
            />
          ))}
        <TextRow
          label="Name"
          placeholder="Optional"
          maxLength={NAME_MAX}
          value={draft.name}
          onChange={(name) => set({ name })}
        />
        {!original && (
          <MoneyFields
            draft={draft.money}
            cur={draft.currency}
            rates={ctx.rates}
            error={errors.money}
            onChange={(money) => set({ money })}
          />
        )}
        <DateRow
          label="Start"
          value={draft.start}
          onChange={(start) => set({ start })}
          error={errors.start}
        />
        {!original && (
          <AccountRows
            ctx={ctx}
            draft={draft.side}
            input={sideInput(draft, ctx.rates)}
            onChange={chooseSide}
            error={errors.side}
          />
        )}
        <CurrencyRow
          value={draft.currency}
          locked={locked}
          onChange={(currency) => set({ ...withCurrency(currency), currencySet: true })}
        />
      </Rows>
      <Hint>{locked ? lockedHint : "Amounts and interest are kept in this currency."}</Hint>
    </>
  );
}
