import { useState } from "react";

import { CurrencyRow } from "@/components/money-fields";
import { ColourField, DateRow, Hint, TabsRow, TextRow } from "@/components/ui";
import {
  accountById,
  addAccount,
  balanceOf,
  currencyLocked,
  isEveryday,
  setBalance,
} from "@/lib/accounts";
import { type Errors, errorsOf, firstError } from "@/lib/errors";
import { type Account, type AppState, type EverydayType, today, uid } from "@/lib/model";
import {
  type Cur,
  calcClean,
  calcInvalid,
  minor,
  readAs,
  readCalc,
  roundCur,
  unitOf,
} from "@/lib/money";
import { type Ctx, type Nav, useLatest } from "@/lib/nav";
import { COLOURS, type Colour, EditorPage, FIELD, FormDialog, Row, Rows, TitleField } from "@/ui";

type AccountDraft = {
  type: EverydayType;
  name: string;
  purpose: string;
  currency: Cur;
  color: Colour;
  target: string;
  targetDate: string;
  /** "Balance now", of a new account only. */
  balance: string;
};

const BAD_FORMULA = "The amount can't be worked out — fix the formula.";

/* A new account takes the first colour none has yet, so it stands apart. */
const freeColour = (s: AppState): Colour =>
  COLOURS.find((c) => c !== "gray" && !s.accounts.some((a) => a.color === c)) ?? "gray";

export function accountDraft(s: AppState, a: Account | undefined): AccountDraft {
  const blank: AccountDraft = {
    type: "wallet",
    name: "",
    purpose: "",
    currency: s.settings.currency,
    color: freeColour(s),
    target: "",
    targetDate: "",
    balance: "",
  };
  if (!a) return blank;
  return {
    ...blank,
    type: a.type === "fund" ? "fund" : "wallet",
    name: a.name,
    purpose: a.purpose,
    currency: a.currency,
    color: a.color,
    target: a.target ? String(a.target) : "",
    targetDate: a.targetDate ?? "",
  };
}

function targetProblem(d: AccountDraft): string {
  if (d.type !== "fund" || !d.target.trim()) return "";
  if (calcInvalid(d.target)) return BAD_FORMULA;
  if (minor(readCalc(d.target).n, d.currency) > 0) return "";
  return "A target is above zero. Leave it empty for none.";
}

type Field = "name" | "balance" | "target";

export function draftErrors(d: AccountDraft, isNew: boolean): Errors<Field> {
  return errorsOf({
    name: d.name.trim() ? "" : "Name the account.",
    balance: isNew && calcInvalid(d.balance) ? BAD_FORMULA : "",
    target: targetProblem(d),
  });
}

export const draftProblem = (d: AccountDraft, isNew: boolean): string =>
  firstError(draftErrors(d, isNew));

function fieldsOf(d: AccountDraft) {
  return {
    type: d.type,
    name: d.name.trim(),
    purpose: d.purpose.trim(),
    currency: d.currency,
    color: d.color,
    updated: today(),
  };
}

function keepTarget(a: Account, d: AccountDraft): void {
  delete a.target;
  delete a.targetDate;
  if (d.type !== "fund") return;
  if (d.target.trim()) a.target = roundCur(readCalc(d.target).n, d.currency);
  if (d.targetDate) a.targetDate = d.targetDate;
}

/** Writes a draft that has no problem; a new account's balance is recorded as set today. */
export function saveAccount(
  s: AppState,
  { id, isNew }: { id: string; isNew: boolean },
  d: AccountDraft,
): void {
  const existing = accountById(s, id);
  const a: Account = existing ?? { id, ...fieldsOf(d) };
  Object.assign(a, fieldsOf(d));
  keepTarget(a, d);
  if (!existing) addAccount(s, a);
  if (isNew && d.balance.trim()) setBalance(s, id, readCalc(d.balance).n, today(), uid());
}

function AmountRow({
  label,
  value,
  cur,
  onChange,
  error,
  signed = false,
}: {
  label: string;
  value: string;
  cur: Cur;
  onChange: (value: string) => void;
  error?: string | undefined;
  /** May be below zero: a full keyboard, as iOS's decimal pad has no minus. */
  signed?: boolean;
}) {
  const read = readAs(value, cur);
  return (
    <Row label={label} error={error}>
      <input
        type="text"
        inputMode={signed ? "text" : "decimal"}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
        aria-label={label}
        aria-invalid={calcInvalid(value) || !!error || undefined}
        placeholder="0.00"
        value={value}
        onChange={(event) => onChange(calcClean(event.target.value))}
        className={`${FIELD} w-36 text-right tabular-nums`}
      />
      <span className="text-sm opacity-60">{cur}</span>
      {read && <span className="w-full text-sm tabular-nums opacity-70">{read}</span>}
    </Row>
  );
}

const TYPES = [
  { value: "wallet", label: "Wallet" },
  { value: "fund", label: "Fund" },
] as const;

type FieldsProps = {
  draft: AccountDraft;
  set: (patch: Partial<AccountDraft>) => void;
  isNew: boolean;
  /** Set once the account has moves: its type and currency stay. */
  locked: boolean;
  errors: Errors<Field>;
};

function AccountFields({ draft, set, isNew, locked, errors }: FieldsProps) {
  const fund = draft.type === "fund";
  return (
    <>
      <TitleField
        value={draft.name}
        placeholder="New account"
        error={errors.name}
        onChange={(name) => set({ name: name.slice(0, 40) })}
      />
      <Hint>A name such as Bank, Card or Cash, never an account number.</Hint>
      <Rows>
        {isNew && (
          <AmountRow
            label="Balance now"
            cur={draft.currency}
            value={draft.balance}
            signed
            error={errors.balance}
            onChange={(balance) => set({ balance })}
          />
        )}
        {locked ? (
          <Row label="Type">{fund ? "Fund" : "Wallet"}</Row>
        ) : (
          <TabsRow
            label="Type"
            value={draft.type}
            onChange={(type) => set({ type })}
            options={TYPES}
          />
        )}
        <TextRow
          label="Purpose"
          placeholder="What is it for?"
          value={draft.purpose}
          onChange={(purpose) => set({ purpose })}
        />
        {fund && (
          <>
            <AmountRow
              label="Target"
              cur={draft.currency}
              value={draft.target}
              error={errors.target}
              onChange={(target) => set({ target })}
            />
            <DateRow
              label="Target date"
              value={draft.targetDate}
              onChange={(targetDate) => set({ targetDate })}
            />
          </>
        )}
        <CurrencyRow
          value={draft.currency}
          locked={locked}
          onChange={(currency) => set({ currency })}
        />
      </Rows>
      <Hint>
        {fund ? "Money set aside for one purpose." : "Money you spend from: a bank, a card, cash."}
        {locked && " Type and currency are fixed once a transaction or a repeating one uses it."}
      </Hint>
      <ColourField value={draft.color} onChange={(color) => set({ color })} />
    </>
  );
}

type EditNav = Extract<Nav, { kind: "account-edit" }>;

function AccountEditorPage({ ctx, nav }: { ctx: Ctx; nav: EditNav }) {
  const { id } = nav;
  const original = accountById(ctx.data, id ?? undefined);
  const [opened] = useState(() => accountDraft(ctx.data, original));
  const [draft, setDraft] = useState(opened);
  const [tried, setTried] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(opened);
  const errors = draftErrors(draft, !id);
  const leave = () =>
    ctx.go(nav.fromView && original ? { kind: "account", id: original.id } : null);

  const save = () => {
    setTried(true);
    if (firstError(errors)) return;
    if (!id || dirty) {
      const target = { id: id ?? uid(), isNew: !id };
      ctx.change((s) => saveAccount(s, target, draft));
      ctx.notify(id ? "Account saved" : "Account added");
    }
    leave();
  };

  return (
    <EditorPage
      crumb={id ? "Daily / Edit" : "Daily / New"}
      dirty={dirty}
      onSave={save}
      onClose={leave}
    >
      <AccountFields
        draft={draft}
        set={(patch) => setDraft((d) => ({ ...d, ...patch }))}
        isNew={!id}
        locked={!!id && currencyLocked(ctx.data, id)}
        errors={tried ? errors : {}}
      />
    </EditorPage>
  );
}

/** The editor page of a wallet or fund, new or not. */
export function AccountEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  return nav?.kind === "account-edit" ? <AccountEditorPage ctx={ctx} nav={nav} /> : null;
}

/** The balance today in whole units, as the Set balance field starts. */
function balanceText(s: AppState, a: Account | undefined): string {
  return a ? String(balanceOf(s, a.id, today()) / unitOf(a.currency)) : "";
}

function balanceProblem(text: string): string {
  if (!text.trim()) return "Type the balance.";
  return calcInvalid(text) ? BAD_FORMULA : "";
}

/** The Set balance form: what the account holds today, recorded as a correction. */
export function SetBalancePane({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "set-balance" ? n : null));
  const found = accountById(ctx.data, value?.id);
  const a = found && isEveryday(found) ? found : undefined;
  const [forNav, setForNav] = useState(value);
  /* The text the form opened with: a move synced meanwhile must not make it look edited. */
  const [opened, setOpened] = useState(() => balanceText(ctx.data, a));
  const [text, setText] = useState(opened);
  const [tried, setTried] = useState(false);
  if (value !== forNav) {
    setForNav(value);
    const now = balanceText(ctx.data, a);
    setOpened(now);
    setText(now);
    setTried(false);
  }
  const problem = balanceProblem(text);
  const dirty = text !== opened;
  const leave = () => ctx.go(a ? { kind: "account", id: a.id } : null);

  const save = () => {
    setTried(true);
    if (problem) return;
    if (a && dirty) {
      ctx.change((s) => setBalance(s, a.id, readCalc(text).n, today(), uid()));
      ctx.notify("Balance set");
    }
    leave();
  };

  return (
    <FormDialog open={open} title="Set balance" dirty={dirty} onSave={save} onClose={leave}>
      <Rows>
        <AmountRow
          label="Balance"
          cur={a?.currency ?? ctx.data.settings.currency}
          value={text}
          signed
          error={tried ? problem : undefined}
          onChange={setText}
        />
      </Rows>
      <Hint>Records the difference. It counts as neither spending nor income.</Hint>
    </FormDialog>
  );
}
