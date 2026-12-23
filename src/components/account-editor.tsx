import { useRef, useState } from "react";

import { curOptions } from "@/components/money-fields";
import { Sheet } from "@/components/sheet";
import { Hint, Row, Rows, Segmented, Select, fieldClass } from "@/components/ui";
import {
  accountById,
  addAccount,
  balanceOf,
  currencyLocked,
  isEveryday,
  setBalance,
} from "@/lib/accounts";
import {
  type Account,
  type AppState,
  COLOURS,
  type Colour,
  type EverydayType,
  today,
  uid,
} from "@/lib/model";
import {
  type Cur,
  calcClean,
  calcInvalid,
  minor,
  money,
  readCalc,
  roundCur,
  unitOf,
} from "@/lib/money";
import { type Ctx, type Nav, useLatest } from "@/lib/nav";
import { GlassDialogClose } from "@/ui";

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
    type: "current",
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
    type: a.type === "fund" ? "fund" : "current",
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

export function draftProblem(d: AccountDraft, isNew: boolean): string {
  if (!d.name.trim()) return "Name the account.";
  if (isNew && calcInvalid(d.balance)) return BAD_FORMULA;
  return targetProblem(d);
}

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

/** "= €1.00": the text as `calc` reads it, where "1,000" is one; "" until it can be read. */
export function readAs(text: string, cur: Cur): string {
  const { n } = readCalc(text);
  return Number.isNaN(n) ? "" : `= ${money(n, cur)}`;
}

/* A full keyboard, not the decimal pad: iOS's pad has no minus. */
function AmountField({
  label,
  value,
  cur,
  onChange,
}: {
  label: string;
  value: string;
  cur: Cur;
  onChange: (value: string) => void;
}) {
  const read = readAs(value, cur);
  const input = (
    <input
      type="text"
      autoComplete="off"
      spellCheck={false}
      enterKeyHint="done"
      aria-label={label}
      aria-invalid={calcInvalid(value) || undefined}
      placeholder="0.00"
      value={value}
      onChange={(event) => onChange(calcClean(event.target.value))}
      className={`${fieldClass} w-36 text-right tabular-nums`}
    />
  );
  return (
    <div className="flex flex-col items-end gap-1">
      {input}
      {read && <span className="text-sm text-neutral-500 tabular-nums">{read}</span>}
    </div>
  );
}

function ColourChoice({ value, onChange }: { value: Colour; onChange: (c: Colour) => void }) {
  return (
    <div
      role="radiogroup"
      aria-label="Colour"
      className="grid grid-cols-5 justify-items-center gap-2"
    >
      {COLOURS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          onClick={() => onChange(c)}
          className="grid size-8 place-items-center rounded-full ring-blue-500 aria-checked:ring-2"
        >
          <span className="size-5 rounded-full" style={{ background: `var(--tag-${c}-tx)` }} />
        </button>
      ))}
    </div>
  );
}

type FieldsProps = {
  draft: AccountDraft;
  set: (patch: Partial<AccountDraft>) => void;
  isNew: boolean;
  /** Set once the account has moves: its type and currency stay. */
  locked: boolean;
};

function MoneyRows({ draft, set, isNew, locked }: FieldsProps) {
  return (
    <Rows>
      <Row label="Currency">
        <Select
          label="Currency of this account"
          value={draft.currency}
          disabled={locked}
          onChange={(v) => set({ currency: v as Cur })}
          options={curOptions}
          className="w-44"
        />
      </Row>
      {isNew && (
        <Row label="Balance now">
          <AmountField
            label="Balance now"
            cur={draft.currency}
            value={draft.balance}
            onChange={(balance) => set({ balance })}
          />
        </Row>
      )}
      {draft.type === "fund" && (
        <>
          <Row label="Target">
            <AmountField
              label="Target"
              cur={draft.currency}
              value={draft.target}
              onChange={(target) => set({ target })}
            />
          </Row>
          <Row label="Target date">
            <input
              type="date"
              aria-label="Target date"
              value={draft.targetDate}
              onChange={(event) => set({ targetDate: event.target.value })}
              className={fieldClass}
            />
          </Row>
        </>
      )}
    </Rows>
  );
}

function AccountFields(props: FieldsProps) {
  const { draft, set, locked } = props;
  return (
    <>
      <Segmented
        label="Type"
        value={draft.type}
        disabled={locked}
        onChange={(type) => set({ type })}
        options={[
          { value: "current", label: "Current" },
          { value: "fund", label: "Fund" },
        ]}
      />
      <input
        aria-label="Name of the account"
        placeholder="Name (Bank, Cash, Wallet…)"
        maxLength={40}
        value={draft.name}
        onChange={(event) => set({ name: event.target.value })}
        className={`${fieldClass} h-12 w-full text-[17px] font-semibold`}
      />
      <Hint>A name only, never an account number.</Hint>
      <input
        aria-label="Purpose"
        placeholder="What is it for? (optional)"
        value={draft.purpose}
        onChange={(event) => set({ purpose: event.target.value })}
        className={`${fieldClass} w-full`}
      />
      <MoneyRows {...props} />
      {locked && <Hint>Type and currency are fixed once the account has transactions.</Hint>}
      <ColourChoice value={draft.color} onChange={(color) => set({ color })} />
    </>
  );
}

function Problem({ text }: { text: string }) {
  return (
    <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
      {text}
    </p>
  );
}

function SaveFooter({ save }: { save: () => void }) {
  return (
    <>
      <GlassDialogClose>Cancel</GlassDialogClose>
      <GlassDialogClose variant="solid" value="save" action={save}>
        Save
      </GlassDialogClose>
    </>
  );
}

/** The new and edit pane of a current or fund. */
export function AccountEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "account-edit" ? n : null));
  const id = value?.id ?? null;
  const original = accountById(ctx.data, id ?? undefined);
  const [forNav, setForNav] = useState(value);
  const [draft, setDraft] = useState(() => accountDraft(ctx.data, original));
  const [tried, setTried] = useState(false);
  if (value !== forNav) {
    setForNav(value);
    setDraft(accountDraft(ctx.data, original));
    setTried(false);
  }
  const savedId = useRef("");
  const dirty = JSON.stringify(draft) !== JSON.stringify(accountDraft(ctx.data, original));
  const problem = draftProblem(draft, !id);

  const save = () => {
    setTried(true);
    if (problem) throw new Error(problem);
    if (id && !dirty) return;
    const target = { id: id ?? uid(), isNew: !id };
    ctx.change((s) => saveAccount(s, target, draft));
    savedId.current = target.id;
    ctx.notify(id ? "Account saved" : "Account added");
  };

  const onClose = (v: string) => {
    if (v === "save" && !id) return ctx.go({ kind: "account", id: savedId.current });
    ctx.go(value?.fromView && original ? { kind: "account", id: original.id } : null);
  };

  return (
    <Sheet
      open={open}
      title={id ? "Edit Account" : "New Account"}
      dirty={dirty}
      onClose={onClose}
      footer={<SaveFooter save={save} />}
    >
      <AccountFields
        draft={draft}
        set={(patch) => setDraft((d) => ({ ...d, ...patch }))}
        isNew={!id}
        locked={!!id && currencyLocked(ctx.data, id)}
      />
      {tried && problem && <Problem text={problem} />}
    </Sheet>
  );
}

/** The balance today in whole units, as the Set Balance field starts. */
function balanceText(s: AppState, a: Account | undefined): string {
  return a ? String(balanceOf(s, a.id, today()) / unitOf(a.currency)) : "";
}

function balanceProblem(text: string): string {
  if (!text.trim()) return "Type the balance.";
  return calcInvalid(text) ? BAD_FORMULA : "";
}

/** The Set Balance pane: what the account holds today, recorded as a correction. */
export function SetBalancePane({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "set-balance" ? n : null));
  const found = accountById(ctx.data, value?.id);
  const a = found && isEveryday(found) ? found : undefined;
  const [forNav, setForNav] = useState(value);
  /* The text the pane opened with: a move synced meanwhile must not make it look edited. */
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

  const save = () => {
    setTried(true);
    if (problem) throw new Error(problem);
    if (!a || !dirty) return;
    ctx.change((s) => setBalance(s, a.id, readCalc(text).n, today(), uid()));
    ctx.notify("Balance set");
  };

  return (
    <Sheet
      open={open}
      title="Set Balance"
      dirty={dirty}
      onClose={() => ctx.go(a ? { kind: "account", id: a.id } : null)}
      footer={<SaveFooter save={save} />}
    >
      <Rows>
        <Row label={a ? `${a.name} (${a.currency})` : "Balance"}>
          <AmountField
            label="Balance"
            cur={a?.currency ?? ctx.data.settings.currency}
            value={text}
            onChange={setText}
          />
        </Row>
      </Rows>
      <Hint>Records the difference. It counts as neither spending nor income.</Hint>
      {tried && problem && <Problem text={problem} />}
    </Sheet>
  );
}
