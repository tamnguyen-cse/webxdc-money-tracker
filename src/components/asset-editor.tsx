import { useState } from "react";

import { NewCollectionPane } from "@/components/collection-editor";
import { AccountRows } from "@/components/loan-sheets";
import { CurrencyRow, MoneyFields } from "@/components/money-fields";
import { SEARCH_GROUPS, collectionOptions } from "@/components/pickers";
import { ColourField, DateRow, Hint, SelectRow, TextRow } from "@/components/ui";
import { accountById, addAccount } from "@/lib/accounts";
import { type AssetEntry, assetById, assetEntryProblem, writeAssetEntry } from "@/lib/assets";
import {
  NOT_CHOSEN,
  type SideDraft,
  type SideInput,
  sideResult,
  startAccount,
} from "@/lib/deal-draft";
import { type Errors, errorsOf, firstError } from "@/lib/errors";
import { type Account, type AppState, keepExpr, keepOrig, today, uid } from "@/lib/model";
import { type MoneyDraft, autoRate, moneyDraft, moneyResult } from "@/lib/money-draft";
import type { Cur } from "@/lib/money";
import { type Ctx, type Nav, fromPage, underOf } from "@/lib/nav";
import { type Colour, EditorPage, Rows, TitleField } from "@/ui";

/** The choice of no account for a buy. */
export const ALREADY_OWNED = "Already owned";
export const CHOOSE_PAYER = `Choose an account, or ${ALREADY_OWNED}.`;

type AssetDraft = {
  name: string;
  purpose: string;
  /** The id of its group, "" for none; kept when that group is not on this device. */
  collection: string;
  color: Colour;
  currency: Cur;
  /** Set once the user picked a currency, so the account no longer sets it. */
  currencySet: boolean;
  /** Its buy; only a new asset writes one from here. */
  money: MoneyDraft;
  date: string;
  side: SideDraft;
};

/** `collection` is the group a new asset is added from. */
export function assetDraft(
  s: AppState,
  a: Account | undefined,
  rates: Ctx["rates"],
  collection = "",
): AssetDraft {
  const account = a ? "" : startAccount(s);
  const currency = a?.currency ?? accountById(s, account)?.currency ?? s.settings.currency;
  return {
    name: a?.name ?? "",
    purpose: a?.purpose ?? "",
    collection: a ? (a.collection ?? "") : collection,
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

type Field = "name" | "money" | "side" | "date";

/** What stops Save, by field; an edited asset only needs its name. */
export function assetErrors(
  s: AppState,
  d: AssetDraft,
  isNew: boolean,
  rates: Ctx["rates"],
): Errors<Field> {
  const name = d.name.trim() ? "" : "Name it first.";
  if (!isNew) return errorsOf({ name });
  const used = sideResult(s, d.side, sideInput(d, rates));
  const unpaid = d.side.account === NOT_CHOSEN ? CHOOSE_PAYER : used.problem;
  return errorsOf({
    name,
    money: moneyResult(d.money, d.currency).problem,
    side: unpaid,
    date: assetEntryProblem(s, "", { kind: "buy", date: d.date, side: used.side }, today()),
  });
}

export const assetProblem = (...args: Parameters<typeof assetErrors>): string =>
  firstError(assetErrors(...args));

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
  addAccount(s, {
    id,
    type: "asset",
    currency: d.currency,
    ...fieldsOf(d),
    ...(d.collection ? { collection: d.collection } : {}),
  });
  const buy: AssetEntry = { kind: "buy", date: d.date, amount: m.amount, side, notes: "" };
  keepOrig(buy, m.orig);
  keepExpr(buy, m.expr);
  writeAssetEntry(s, id, buy);
}

/** Writes a draft that has no problem over an asset; its buy and currency stay. */
export function editAsset(s: AppState, id: string, d: AssetDraft): void {
  const a = assetById(s, id);
  if (!a) return;
  Object.assign(a, fieldsOf(d));
  if (d.collection) a.collection = d.collection;
  else delete a.collection;
}

type FieldsProps = {
  ctx: Ctx;
  draft: AssetDraft;
  set: (patch: Partial<AssetDraft>) => void;
  errors: Errors<Field>;
};

function BuyRows({ ctx, draft, set, errors }: FieldsProps) {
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
      <MoneyFields
        draft={draft.money}
        cur={draft.currency}
        rates={ctx.rates}
        error={errors.money}
        onChange={(money) => set({ money })}
      />
      <DateRow
        label="Bought"
        value={draft.date}
        onChange={(date) => set({ date })}
        error={errors.date}
      />
      <AccountRows
        ctx={ctx}
        draft={draft.side}
        input={sideInput(draft, ctx.rates)}
        onChange={chooseSide}
        none={ALREADY_OWNED}
        label="Paid from"
        error={errors.side}
      />
      <CurrencyRow
        value={draft.currency}
        onChange={(currency) => set({ ...withCurrency(currency), currencySet: true })}
      />
    </>
  );
}

/* Its group, and a way to make one without leaving the page. */
function GroupRows({ ctx, draft, set }: FieldsProps) {
  const [making, setMaking] = useState(false);
  return (
    <>
      <SelectRow
        label="Group"
        value={draft.collection}
        onChange={(collection) => set({ collection })}
        options={collectionOptions(ctx.data, draft.collection)}
        search={SEARCH_GROUPS}
      />
      <div className="flex justify-end border-b border-black/5 py-1.5 dark:border-white/10">
        <button
          type="button"
          onClick={() => setMaking(true)}
          className="h-10 rounded-xl bg-current/8 px-4 text-sm font-medium"
        >
          + New group
        </button>
      </div>
      <NewCollectionPane
        ctx={ctx}
        open={making}
        currency={draft.currency}
        onClose={() => setMaking(false)}
        onMade={(collection) => set({ collection })}
      />
    </>
  );
}

function AssetFields(props: FieldsProps & { original: Account | undefined }) {
  const { draft, set, original, errors } = props;
  return (
    <>
      <TitleField
        value={draft.name}
        placeholder="New asset"
        error={errors.name}
        onChange={(name) => set({ name: name.slice(0, 60) })}
      />
      <Rows>
        {original ? (
          <CurrencyRow value={original.currency} locked onChange={() => {}} />
        ) : (
          <BuyRows {...props} />
        )}
        <TextRow
          label="Purpose"
          placeholder="What is it for?"
          value={draft.purpose}
          onChange={(purpose) => set({ purpose })}
        />
        <GroupRows {...props} />
      </Rows>
      <Hint>
        {original
          ? "Change its price or date under History, on its page."
          : "Buying is not spending. Its price and upkeep are kept in this currency."}
      </Hint>
      <ColourField value={draft.color} onChange={(color) => set({ color })} />
    </>
  );
}

type EditNav = Extract<Nav, { kind: "asset-edit" }>;

function AssetEditorPage({ ctx, nav }: { ctx: Ctx; nav: EditNav }) {
  const { id } = nav;
  const original = assetById(ctx.data, id ?? undefined);
  // the draft as opened: rates arriving later must not make an untouched one dirty
  const [opened] = useState(() => assetDraft(ctx.data, original, ctx.rates, nav.collection));
  const [draft, setDraft] = useState(opened);
  const [tried, setTried] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(opened);
  const errors = assetErrors(ctx.data, draft, !id, ctx.rates);
  const leave = () => ctx.go(fromPage(id ? { kind: "asset", id } : null, underOf(nav)));

  const save = () => {
    setTried(true);
    if (firstError(errors)) return;
    if (!id || dirty) {
      ctx.change((s) => {
        if (!id) return addAsset(s, uid(), draft, ctx.rates);
        editAsset(s, id, draft);
      });
      ctx.notify(id ? "Asset saved" : "Asset added");
    }
    leave();
  };

  return (
    <EditorPage
      crumb={id ? "Assets / Edit" : "Assets / New"}
      dirty={dirty}
      onSave={save}
      onClose={leave}
    >
      <AssetFields
        ctx={ctx}
        draft={draft}
        set={(patch) => setDraft((d) => ({ ...d, ...patch }))}
        original={original}
        errors={tried ? errors : {}}
      />
    </EditorPage>
  );
}

/** Adds an asset with its buy, or edits an asset's name, colour, purpose and group. */
export function AssetEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  return nav?.kind === "asset-edit" ? <AssetEditorPage ctx={ctx} nav={nav} /> : null;
}
