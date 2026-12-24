import { useState } from "react";

import { ask } from "@/components/ask";
import { ALREADY_OWNED, CHOOSE_PAYER, Problem, SaveFooter } from "@/components/asset-editor";
import { AccountRows } from "@/components/loan-sheets";
import { MoneyFields } from "@/components/money-fields";
import { Sheet } from "@/components/sheet";
import { BlockTitle, DangerButton, Hint, Row, Rows, fieldClass } from "@/components/ui";
import {
  type AssetEntry,
  assetById,
  assetEntryProblem,
  assetGain,
  assetSide,
  assetStatus,
  buyOf,
  endOf,
  removeEnd,
  writeAssetEntry,
} from "@/lib/assets";
import {
  NOT_CHOSEN,
  type SavedSide,
  type SideDraft,
  type SideInput,
  balanceChange,
  savedSideDraft,
  sideResult,
  startAccount,
} from "@/lib/deal-draft";
import { type EntrySide, dealsOf, isUnredeemed } from "@/lib/deals";
import { type Account, type AppState, type Move, keepExpr, keepOrig, today } from "@/lib/model";
import { type MoneyDraft, moneyDraft, moneyResult } from "@/lib/money-draft";
import { moneyMinor } from "@/lib/money";
import { type Ctx, type Nav, fromPage, useLatest } from "@/lib/nav";

type EntryKind = AssetEntry["kind"];
type EntryNav = Extract<Nav, { kind: "asset-entry" }>;
type EntryDraft = { date: string; notes: string; money: MoneyDraft; side: SideDraft };

const NO_SIDE: EntrySide = { account: "", amount: 0 };
const CHOOSE_RECEIVER = "Choose the account that received it.";

const EDIT_TITLE: Record<EntryKind, string> = {
  buy: "Edit Buy",
  sell: "Edit Sale",
  lose: "Edit Loss",
};
const NAME: Record<EntryKind, string> = { buy: "buy", sell: "sale", lose: "loss" };

const unredeemed = (s: AppState, id: string): number =>
  dealsOf(s).filter((l) => l.pawnOf === id && isUnredeemed(l)).length;

function written(s: AppState, id: string, e: AssetEntry): AppState {
  const after = structuredClone(s);
  writeAssetEntry(after, id, e);
  return after;
}

/** What a sale or a loss will count as once saved; "" for a buy, or without the buy here. */
export function outcomeLine(s: AppState, id: string, e: AssetEntry): string {
  const a = assetById(s, id);
  const gain = a && e.kind !== "buy" ? assetGain(written(s, id, e), id) : null;
  if (!a || gain === null) return "";
  if (!gain) return "You got back what you paid.";
  const category = gain > 0 ? "Asset gain" : "Asset loss";
  return `${moneyMinor(Math.abs(gain), a.currency)} counts as ${category}.`;
}

/** What saving this loss does to an unpaid pawn debt; "" when it closes none. */
export function closingLine(s: AppState, id: string, e: AssetEntry): string {
  const closed = e.kind === "lose" ? unredeemed(written(s, id, e), id) : 0;
  if (!closed) return "";
  return `${closed > 1 ? "Its debts are" : "Its debt is"} closed with nothing more owed.`;
}

/** What the alert says before its sale or loss is deleted. */
export function entryDeleteDetail(s: AppState, id: string, asOf: string): string {
  const drop = (draft: AppState) => removeEnd(draft, id);
  const after = structuredClone(s);
  drop(after);
  const change = balanceChange(s, drop);
  const moved = change ? ` ${change[0]?.toUpperCase()}${change.slice(1)}.` : "";
  const pawned = assetStatus(after, id, asOf) === "pawned";
  /* A debt that a sale left open was owed all along. */
  const closed = pawned ? unredeemed(s, id) : 0;
  const debts = closed > 1 ? "debts are" : "debt is";
  const again = closed ? `, and its ${debts} owed again` : "";
  return `You can’t undo this.${moved} It goes back to ${pawned ? "Pawned" : "Owning"}${again}.`;
}

/** The saved entry the pane edits; undefined for a new one. */
function savedEntry(s: AppState, value: EntryNav | null): Move | undefined {
  if (!value) return undefined;
  if (value.entry === "buy") return buyOf(s, value.id);
  const end = endOf(s, value.id);
  return end?.kind === value.entry ? end : undefined;
}

/* The entry's amount in the asset's currency: what arrived for a buy, what left for a sale. */
const ownAmount = (m: Move): number => (m.kind === "buy" ? (m.toAmount ?? m.amount) : m.amount);

const savedSide = (m: Move | undefined): SavedSide | undefined =>
  m && { ...assetSide(m), entryAmount: ownAmount(m) };

/** The pane's draft: the saved entry, or a new one dated today. */
export function entryDraft(ctx: Ctx, a: Account, m: Move | undefined): EntryDraft {
  const saved = savedSide(m);
  if (!m || !saved) {
    return {
      date: today(),
      notes: "",
      money: moneyDraft(null, a.currency, ctx.rates),
      side: { account: startAccount(ctx.data), typed: null },
    };
  }
  const { orig, expr } = m;
  const amount = { amount: ownAmount(m), ...(orig && { orig }), ...(expr && { expr }) };
  return {
    date: m.date,
    notes: m.notes,
    money: moneyDraft(amount, a.currency, ctx.rates),
    side: savedSideDraft(saved),
  };
}

const sideInput = (ctx: Ctx, a: Account, d: EntryDraft, m: Move | undefined): SideInput => ({
  money: d.money,
  cur: a.currency,
  rates: ctx.rates,
  saved: savedSide(m),
});

/** The entry the draft makes, null while its amount is not one, and why it cannot be saved. */
type Made = { entry: AssetEntry | null; problem: string };

/** The entry the draft makes in place of `original`, if there is one. */
export function makeEntry(
  ctx: Ctx,
  a: Account,
  kind: EntryKind,
  d: EntryDraft,
  original: Move | undefined,
): Made {
  const common = { kind, date: d.date, notes: d.notes.trim() };
  const check = (side: EntrySide) =>
    assetEntryProblem(ctx.data, a.id, { kind, date: d.date, side }, today());
  if (kind === "lose") {
    return { entry: { ...common, amount: 0, side: NO_SIDE }, problem: check(NO_SIDE) };
  }
  const m = moneyResult(d.money, a.currency);
  if (m.problem) return { entry: null, problem: m.problem };
  const used = sideResult(ctx.data, d.side, sideInput(ctx, a, d, original));
  const entry: AssetEntry = { ...common, amount: m.amount, side: used.side };
  keepOrig(entry, m.orig);
  keepExpr(entry, m.expr);
  if (d.side.account === NOT_CHOSEN) {
    return { entry, problem: kind === "buy" ? CHOOSE_PAYER : CHOOSE_RECEIVER };
  }
  return { entry, problem: used.problem || check(used.side) };
}

/** The pane's title and the toast after Save. */
function entryText(kind: EntryKind, editing: boolean, pawned: boolean) {
  // a buy is made with its asset, so it only ever opens here to be edited
  if (editing || kind === "buy") return { title: EDIT_TITLE[kind], saved: "Saved" };
  if (kind === "sell") return { title: "Sell Asset", saved: "Asset sold" };
  return pawned
    ? { title: "Not Redeemed", saved: "Marked as not redeemed" }
    : { title: "Mark as Lost", saved: "Marked as lost" };
}

/** The pane's draft, reset whenever it opens for another entry. */
function useEntryDraft(ctx: Ctx, value: EntryNav | null) {
  const asset = assetById(ctx.data, value?.id);
  const original = savedEntry(ctx.data, value);
  const kind = value?.entry ?? "sell";
  const fresh = () => ({
    editing: !!original,
    draft: asset ? entryDraft(ctx, asset, original) : null,
    text: entryText(
      kind,
      !!original,
      !!asset && assetStatus(ctx.data, asset.id, today()) === "pawned",
    ),
  });
  const [forNav, setForNav] = useState(value);
  // as opened: rates or a synced record arriving later must not make it dirty or retitle it
  const [opened, setOpened] = useState(fresh);
  const [draft, setDraft] = useState(opened.draft);
  const [tried, setTried] = useState(false);
  if (value !== forNav) {
    setForNav(value);
    const next = fresh();
    setOpened(next);
    setDraft(next.draft);
    setTried(false);
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(opened.draft);
  const set = (patch: Partial<EntryDraft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const made = asset && draft ? makeEntry(ctx, asset, kind, draft, original) : null;
  const { editing, text } = opened;
  return { asset, original, editing, kind, draft, set, dirty, tried, setTried, made, text };
}

function EntryFields({
  ctx,
  a,
  kind,
  draft,
  set,
  input,
}: {
  ctx: Ctx;
  a: Account;
  kind: EntryKind;
  draft: EntryDraft;
  set: (patch: Partial<EntryDraft>) => void;
  input: SideInput;
}) {
  return (
    <>
      <Rows>
        {kind !== "lose" && (
          <MoneyFields
            draft={draft.money}
            cur={a.currency}
            rates={ctx.rates}
            onChange={(money) => set({ money })}
          />
        )}
        <Row label="Date">
          <input
            type="date"
            aria-label="Date"
            value={draft.date}
            onChange={(event) => set({ date: event.target.value })}
            className={fieldClass}
          />
        </Row>
        {kind !== "lose" && (
          <AccountRows
            ctx={ctx}
            draft={draft.side}
            input={input}
            onChange={(side) => set({ side })}
            none={kind === "buy" ? ALREADY_OWNED : null}
            label={kind === "buy" ? "Paid from" : "Received in"}
          />
        )}
      </Rows>
      <BlockTitle>Notes</BlockTitle>
      <textarea
        aria-label="Notes"
        rows={2}
        placeholder="Add notes…"
        value={draft.notes}
        onChange={(event) => set({ notes: event.target.value })}
        className={`${fieldClass} h-auto w-full py-2`}
      />
    </>
  );
}

function Outcome({ s, id, entry }: { s: AppState; id: string; entry: AssetEntry }) {
  const text = [outcomeLine(s, id, entry), closingLine(s, id, entry)].filter(Boolean).join(" ");
  return text ? <Hint>{text}</Hint> : null;
}

/** Sells an asset, marks it lost or not redeemed, or edits its buy, its sale or its loss. */
export function AssetEntryEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "asset-entry" ? n : null));
  const { asset, original, editing, kind, draft, set, dirty, tried, setTried, made, text } =
    useEntryDraft(ctx, value);
  const back = () =>
    ctx.go(fromPage(asset ? { kind: "asset", id: asset.id } : null, { account: value?.account }));

  const save = () => {
    setTried(true);
    if (!asset || !made) return;
    const { entry, problem } = made;
    if (!entry || problem) throw new Error(problem);
    if (original && !dirty) return;
    ctx.change((s) => writeAssetEntry(s, asset.id, entry));
    ctx.notify(text.saved);
  };

  const remove = async () => {
    if (!asset) return;
    const title = `Delete the ${NAME[kind]} of “${asset.name}”?`;
    if (!(await ask(title, entryDeleteDetail(ctx.data, asset.id, today()), "Delete"))) return;
    ctx.change((s) => removeEnd(s, asset.id));
    back();
    ctx.notify("Deleted");
  };

  return (
    <Sheet
      open={open && !!asset}
      title={text.title}
      dirty={dirty}
      initialFocus={kind === "lose" ? "content" : undefined}
      onClose={back}
      footer={<SaveFooter save={save} />}
    >
      {asset && draft && (
        <EntryFields
          ctx={ctx}
          a={asset}
          kind={kind}
          draft={draft}
          set={set}
          input={sideInput(ctx, asset, draft, original)}
        />
      )}
      {asset && made?.entry && <Outcome s={ctx.data} id={asset.id} entry={made.entry} />}
      {tried && made?.problem && <Problem text={made.problem} />}
      {/* a new entry is saved while the pane closes, so `original` alone would show it then */}
      {editing && original && kind !== "buy" && (
        <DangerButton onClick={() => void remove()}>Delete</DangerButton>
      )}
    </Sheet>
  );
}
