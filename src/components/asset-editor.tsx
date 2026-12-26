import { useState } from "react";

import { NewCollectionPane } from "@/components/collection-editor";
import { AccountRows } from "@/components/loan-sheets";
import { AmountRow, CurrencyRow } from "@/components/money-fields";
import { SEARCH_GROUPS, collectionOptions } from "@/components/pickers";
import { ColourField, DateRow, Hint, SelectRow, TextRow } from "@/components/ui";
import { accountById, addAccount } from "@/lib/accounts";
import { type AssetEntry, assetById, assetEntryProblem, writeAssetEntry } from "@/lib/assets";
import { collectionById } from "@/lib/collections";
import {
  NOT_CHOSEN,
  type SideDraft,
  type SideInput,
  sideResult,
  startAccount,
} from "@/lib/deal-draft";
import { type Errors, errorsOf, firstError } from "@/lib/errors";
import { type Account, type AppState, keepExpr, today, uid } from "@/lib/model";
import { amountResult } from "@/lib/money-draft";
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
  /** What it was bought for, as typed; only a new asset writes its buy from here. */
  amount: string;
  date: string;
  side: SideDraft;
};

/** What choosing a group sets on a new asset: its currency too, as a group holds only that one. */
export function withGroup(
  s: AppState,
  collection: string,
): Partial<AssetDraft> & { collection: string } {
  const group = collectionById(s, collection);
  return { collection, ...(group ? { currency: group.currency, currencySet: true } : {}) };
}

/** `collection` is the group a new asset is added from. */
export function assetDraft(s: AppState, a: Account | undefined, collection = ""): AssetDraft {
  const account = a ? "" : startAccount(s);
  const currency = a?.currency ?? accountById(s, account)?.currency ?? s.settings.currency;
  const group = a ? { collection: a.collection ?? "" } : withGroup(s, collection);
  return {
    name: a?.name ?? "",
    purpose: a?.purpose ?? "",
    color: a?.color ?? "brown",
    currency,
    currencySet: !!a,
    ...group,
    amount: "",
    date: today(),
    side: { account, typed: null },
  };
}

/** What the buy's account side is worked out from. */
const sideInput = (d: AssetDraft, rates: Ctx["rates"]): SideInput => ({
  amount: d.amount,
  cur: d.currency,
  rates,
});

type Field = "name" | "amount" | "side" | "date";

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
    amount: amountResult(d.amount, d.currency).problem,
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
  const m = amountResult(d.amount, d.currency);
  const { side } = sideResult(s, d.side, sideInput(d, rates));
  addAccount(s, {
    id,
    type: "asset",
    currency: d.currency,
    ...fieldsOf(d),
    ...(d.collection ? { collection: d.collection } : {}),
  });
  const buy: AssetEntry = { kind: "buy", date: d.date, amount: m.amount, side, notes: "" };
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
  const chooseSide = (side: SideDraft) => {
    const cur = accountById(ctx.data, side.account)?.currency;
    const follow = !draft.currencySet && cur && cur !== draft.currency;
    set(follow ? { side, currency: cur } : { side });
  };
  return (
    <>
      <AmountRow
        text={draft.amount}
        cur={draft.currency}
        error={errors.amount}
        onChange={(amount) => set({ amount })}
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
        locked={!!collectionById(ctx.data, draft.collection)}
        onChange={(currency) => set({ currency, currencySet: true })}
      />
    </>
  );
}

type AssetFieldsProps = FieldsProps & { original: Account | undefined };

/* Its group, and a way to make one without leaving the page. */
function GroupRows({ ctx, draft, set, original }: AssetFieldsProps) {
  const [making, setMaking] = useState(false);
  return (
    <>
      <SelectRow
        label="Group"
        value={draft.collection}
        onChange={(id) => set(original ? { collection: id } : withGroup(ctx.data, id))}
        options={collectionOptions(ctx.data, draft.collection, original?.currency)}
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
        onMade={(collection) => set({ collection, currencySet: true })}
      />
    </>
  );
}

function AssetFields(props: AssetFieldsProps) {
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
        {original ? <CurrencyRow value={original.currency} locked /> : <BuyRows {...props} />}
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
  const [opened] = useState(() => assetDraft(ctx.data, original, nav.collection));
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
