import { useRef, useState } from "react";

import { AccountRows } from "@/components/loan-sheets";
import { MoneyFields, curOptions } from "@/components/money-fields";
import { Sheet } from "@/components/sheet";
import { ColourChoice, Hint, Row, Rows, Select, fieldClass } from "@/components/ui";
import { accountById, addAccount } from "@/lib/accounts";
import { type AssetEntry, assetById, assetEntryProblem, writeAssetEntry } from "@/lib/assets";
import {
  NOT_CHOSEN,
  type SideDraft,
  type SideInput,
  sideResult,
  startAccount,
} from "@/lib/deal-draft";
import {
  type Account,
  type AppState,
  type Colour,
  keepExpr,
  keepOrig,
  today,
  uid,
} from "@/lib/model";
import { type MoneyDraft, autoRate, moneyDraft, moneyResult } from "@/lib/money-draft";
import { type Cur, curLabel } from "@/lib/money";
import { type Ctx, type Nav, fromPage, useLatest } from "@/lib/nav";
import { GlassDialogClose } from "@/ui";

/** The choice of no account for a buy. */
export const ALREADY_OWNED = "Already owned";
export const CHOOSE_PAYER = `Choose an account, or ${ALREADY_OWNED}.`;

type AssetDraft = {
  name: string;
  purpose: string;
  color: Colour;
  currency: Cur;
  /** Set once the user picked a currency, so the account no longer sets it. */
  currencySet: boolean;
  /** Its buy; only a new asset writes one from here. */
  money: MoneyDraft;
  date: string;
  side: SideDraft;
};

export function assetDraft(s: AppState, a: Account | undefined, rates: Ctx["rates"]): AssetDraft {
  const account = a ? "" : startAccount(s);
  const currency = a?.currency ?? accountById(s, account)?.currency ?? s.settings.currency;
  return {
    name: a?.name ?? "",
    purpose: a?.purpose ?? "",
    color: a?.color ?? "brown",
    currency,
    currencySet: !!a,
    money: moneyDraft(null, currency, rates),
    date: today(),
    side: { account, typed: null },
  };
}

/** What the buy's account side is worked out from. */
const sideInput = (d: AssetDraft, rates: Ctx["rates"]): SideInput => ({
  money: d.money,
  cur: d.currency,
  rates,
});

/** "" or why the draft cannot be saved; an edited asset only needs its name. */
export function assetProblem(
  s: AppState,
  d: AssetDraft,
  isNew: boolean,
  rates: Ctx["rates"],
): string {
  if (!d.name.trim()) return "Name it first.";
  if (!isNew) return "";
  const { problem } = moneyResult(d.money, d.currency);
  if (problem) return problem;
  if (d.side.account === NOT_CHOSEN) return CHOOSE_PAYER;
  const used = sideResult(s, d.side, sideInput(d, rates));
  if (used.problem) return used.problem;
  return assetEntryProblem(s, "", { kind: "buy", date: d.date, side: used.side }, today());
}

const fieldsOf = (d: AssetDraft) => ({
  name: d.name.trim(),
  color: d.color,
  purpose: d.purpose.trim(),
  updated: today(),
});

/** Writes a draft that has no problem as a new asset with its buy. */
export function addAsset(s: AppState, id: string, d: AssetDraft, rates: Ctx["rates"]): void {
  const m = moneyResult(d.money, d.currency);
  const { side } = sideResult(s, d.side, sideInput(d, rates));
  addAccount(s, { id, type: "asset", currency: d.currency, ...fieldsOf(d) });
  const buy: AssetEntry = { kind: "buy", date: d.date, amount: m.amount, side, notes: "" };
  keepOrig(buy, m.orig);
  keepExpr(buy, m.expr);
  writeAssetEntry(s, id, buy);
}

/** What stops Save, under the pane's fields. */
export function Problem({ text }: { text: string }) {
  return (
    <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
      {text}
    </p>
  );
}

export function SaveFooter({ save }: { save: () => void }) {
  return (
    <>
      <GlassDialogClose>Cancel</GlassDialogClose>
      <GlassDialogClose variant="solid" value="save" action={save}>
        Save
      </GlassDialogClose>
    </>
  );
}

type FieldsProps = {
  ctx: Ctx;
  draft: AssetDraft;
  set: (patch: Partial<AssetDraft>) => void;
};

function BuyFields({ ctx, draft, set }: FieldsProps) {
  // an amount typed in the asset's currency follows it; one typed in another keeps its own
  const withCurrency = (currency: Cur): Partial<AssetDraft> => {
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
      <Rows>
        <MoneyFields
          draft={draft.money}
          cur={draft.currency}
          rates={ctx.rates}
          onChange={(money) => set({ money })}
        />
        <Row label="Bought">
          <input
            type="date"
            aria-label="Bought"
            value={draft.date}
            onChange={(event) => set({ date: event.target.value })}
            className={fieldClass}
          />
        </Row>
        <AccountRows
          ctx={ctx}
          draft={draft.side}
          input={sideInput(draft, ctx.rates)}
          onChange={chooseSide}
          none={ALREADY_OWNED}
          label="Paid from"
        />
        <Row label="Currency">
          <Select
            label="Currency of this asset"
            value={draft.currency}
            onChange={(v) => set({ ...withCurrency(v as Cur), currencySet: true })}
            options={curOptions(draft.currency)}
            className="w-44"
          />
        </Row>
      </Rows>
      <Hint>Buying is not spending. Its price and upkeep are kept in this currency.</Hint>
    </>
  );
}

function AssetFields(props: FieldsProps & { original: Account | undefined }) {
  const { draft, set, original } = props;
  return (
    <>
      <input
        aria-label="Name of the asset"
        placeholder="Name (Motorbike, Gold, Phone…)"
        maxLength={60}
        value={draft.name}
        onChange={(event) => set({ name: event.target.value })}
        className={`${fieldClass} h-12 w-full text-[17px] font-semibold`}
      />
      {original ? (
        <>
          <Rows>
            <Row label="Currency">{curLabel(original.currency)}</Row>
          </Rows>
          <Hint>Change its price or date under History.</Hint>
        </>
      ) : (
        <BuyFields {...props} />
      )}
      <ColourChoice value={draft.color} onChange={(color) => set({ color })} />
      <input
        aria-label="Purpose"
        placeholder="What is it for? (optional)"
        value={draft.purpose}
        onChange={(event) => set({ purpose: event.target.value })}
        className={`${fieldClass} w-full`}
      />
    </>
  );
}

/** Adds an asset with its buy, or edits an asset's name, colour and purpose. */
export function AssetEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "asset-edit" ? n : null));
  const id = value?.id ?? null;
  const original = assetById(ctx.data, id ?? undefined);
  const [forNav, setForNav] = useState(value);
  // the draft as opened: rates arriving later must not make an untouched one dirty
  const [opened, setOpened] = useState(() => assetDraft(ctx.data, original, ctx.rates));
  const [draft, setDraft] = useState(opened);
  const [tried, setTried] = useState(false);
  if (value !== forNav) {
    setForNav(value);
    const next = assetDraft(ctx.data, original, ctx.rates);
    setOpened(next);
    setDraft(next);
    setTried(false);
  }
  const savedId = useRef("");
  const dirty = JSON.stringify(draft) !== JSON.stringify(opened);
  const problem = assetProblem(ctx.data, draft, !id, ctx.rates);

  const save = () => {
    setTried(true);
    if (problem) throw new Error(problem);
    if (id && !dirty) return;
    savedId.current = id ?? uid();
    ctx.change((s) => {
      if (!id) return addAsset(s, savedId.current, draft, ctx.rates);
      const a = assetById(s, id);
      if (a) Object.assign(a, fieldsOf(draft));
    });
    ctx.notify(id ? "Asset saved" : "Asset added");
  };

  const onClose = (v: string) => {
    const page = id ?? (v === "save" ? savedId.current : null);
    ctx.go(fromPage(page ? { kind: "asset", id: page } : null, { account: value?.account }));
  };

  return (
    <Sheet
      open={open}
      title={id ? "Edit Asset" : "New Asset"}
      dirty={dirty}
      onClose={onClose}
      footer={<SaveFooter save={save} />}
    >
      <AssetFields
        ctx={ctx}
        draft={draft}
        set={(patch) => setDraft((d) => ({ ...d, ...patch }))}
        original={original}
      />
      {tried && problem && <Problem text={problem} />}
    </Sheet>
  );
}
