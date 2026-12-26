import { useState } from "react";

import { BY_NAME_SORT } from "@/components/list-filters";
import { CurrencyRow } from "@/components/money-fields";
import { ColourField, Hint, TextRow } from "@/components/ui";
import { addAccount, currencyLocked } from "@/lib/accounts";
import { assetsOf } from "@/lib/assets";
import { collectionById, collectionOf, membersOf, setMembers } from "@/lib/collections";
import { type Account, type AppState, today, uid } from "@/lib/model";
import type { Cur } from "@/lib/money";
import { type Ctx, type Nav, useLatest } from "@/lib/nav";
import { Checkbox, type Colour, EditorPage, FormDialog, Rows, TitleField } from "@/ui";

type CollectionDraft = { name: string; purpose: string; color: Colour; currency: Cur };

const NO_NAME = "Name the group.";
const NAME_MAX = 60;

/** Writes a draft that has a name, as a new group when there is none with this id. */
export function saveCollection(s: AppState, id: string, d: CollectionDraft): void {
  const fields = {
    name: d.name.trim(),
    purpose: d.purpose.trim(),
    color: d.color,
    updated: today(),
  };
  const c = collectionById(s, id);
  if (!c) return addAccount(s, { id, type: "collection", currency: d.currency, ...fields });
  /* An asset or a shared cost may have arrived while the page was open. */
  Object.assign(c, fields, currencyLocked(s, id) ? {} : { currency: d.currency });
}

function CollectionEditorPage({ ctx, c }: { ctx: Ctx; c: Account }) {
  const [opened] = useState<CollectionDraft>(() => ({
    name: c.name,
    purpose: c.purpose,
    color: c.color,
    currency: c.currency,
  }));
  const [draft, setDraft] = useState(opened);
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<CollectionDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(opened);
  const locked = currencyLocked(ctx.data, c.id);
  const problem = draft.name.trim() ? "" : NO_NAME;
  const leave = () => ctx.go({ kind: "collection", id: c.id });

  const save = () => {
    setTried(true);
    if (problem) return;
    if (dirty) {
      ctx.change((s) => saveCollection(s, c.id, draft));
      ctx.notify("Group saved");
    }
    leave();
  };

  return (
    <EditorPage crumb="Assets / Edit" dirty={dirty} onSave={save} onClose={leave}>
      <TitleField
        value={draft.name}
        placeholder="Group name"
        error={tried ? problem : ""}
        onChange={(name) => set({ name: name.slice(0, NAME_MAX) })}
      />
      <Rows>
        <CurrencyRow
          value={locked ? c.currency : draft.currency}
          locked={locked}
          onChange={(currency) => set({ currency })}
        />
        <TextRow
          label="Purpose"
          placeholder="What is it for?"
          value={draft.purpose}
          onChange={(purpose) => set({ purpose })}
        />
      </Rows>
      <Hint>
        {locked
          ? "Its currency is fixed once it has an asset or a shared cost."
          : "It holds assets in this currency only."}
      </Hint>
      <ColourField value={draft.color} onChange={(color) => set({ color })} />
    </EditorPage>
  );
}

/** The editor page of a group: its name, colour, currency and purpose. */
export function CollectionEditor({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const c = collectionById(ctx.data, nav?.kind === "collection-edit" ? nav.id : undefined);
  return c ? <CollectionEditorPage key={c.id} ctx={ctx} c={c} /> : null;
}

type NewProps = {
  ctx: Ctx;
  open: boolean;
  /** The currency of the asset it is made for, which it takes. */
  currency: Cur;
  onClose: () => void;
  onMade: (id: string) => void;
};

/** Makes a group from the editor of an asset, which then picks it. */
export function NewCollectionPane({ ctx, open, currency, onClose, onMade }: NewProps) {
  const [wasOpen, setWasOpen] = useState(open);
  const [name, setName] = useState("");
  const [tried, setTried] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName("");
      setTried(false);
    }
  }
  const problem = name.trim() ? "" : NO_NAME;

  const save = () => {
    setTried(true);
    if (problem) return;
    const id = uid();
    ctx.change((s) => saveCollection(s, id, { name, currency, purpose: "", color: "indigo" }));
    ctx.notify("Group added");
    onMade(id);
    onClose();
  };

  return (
    <FormDialog open={open} title="New group" dirty={!!name} onSave={save} onClose={onClose}>
      <Rows>
        <TextRow
          label="Name"
          placeholder="Cameras"
          maxLength={NAME_MAX}
          value={name}
          error={tried ? problem : ""}
          onChange={setName}
        />
        <CurrencyRow value={currency} locked />
      </Rows>
    </FormDialog>
  );
}

/** What `setMembers` is to change, from the ticks as opened and as they are now. */
export const memberChange = (was: ReadonlySet<string>, now: ReadonlySet<string>) => ({
  add: [...now].filter((id) => !was.has(id)),
  remove: [...was].filter((id) => !now.has(id)),
});

/** The assets a group may hold, by name, and any in another currency that it holds already. */
export const choosable = (s: AppState, c: Account, held: ReadonlySet<string>): Account[] =>
  assetsOf(s)
    .filter((a) => a.currency === c.currency || held.has(a.id))
    .sort(BY_NAME_SORT.name);

type TickProps = { a: Account; note: string; checked: boolean; onChange: (on: boolean) => void };

/* One asset to tick; `note` says which group it would leave, or that its currency differs. */
function AssetTick({ a, note, checked, onChange }: TickProps) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 border-b border-black/5 py-1.5 last:border-b-0 dark:border-white/10">
      <Checkbox label={a.name} checked={checked} onChange={onChange} />
      {note && <span className="min-w-0 truncate text-sm opacity-60">{note}</span>}
    </div>
  );
}

/** Ticks the assets already recorded that belong to a group. */
export function CollectionAssetsPane({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "collection-assets" ? n : null));
  const s = ctx.data;
  const c = collectionById(s, value?.id);
  const ticked = () => new Set(c ? membersOf(s, c.id).map((a) => a.id) : []);
  const [forNav, setForNav] = useState(value);
  // the ticks as opened: an asset synced meanwhile must not be taken out again
  const [opened, setOpened] = useState(ticked);
  const [now, setNow] = useState(opened);
  if (value !== forNav) {
    setForNav(value);
    const next = ticked();
    setOpened(next);
    setNow(next);
  }
  const change = memberChange(opened, now);
  const dirty = change.add.length + change.remove.length > 0;
  const leave = () => ctx.go(c ? { kind: "collection", id: c.id } : null);
  const tick = (id: string, on: boolean) => {
    const next = new Set(now);
    if (on) next.add(id);
    else next.delete(id);
    setNow(next);
  };
  const save = () => {
    if (c && dirty) {
      ctx.change((draft) => setMembers(draft, c.id, change));
      ctx.notify("Group saved");
    }
    leave();
  };
  const noteOf = (a: Account): string => {
    if (a.currency !== c?.currency) return a.currency;
    const group = collectionOf(s, a);
    return group && group.id !== c.id ? `in ${group.name}` : "";
  };
  const list = c ? choosable(s, c, opened) : [];
  return (
    <FormDialog
      open={open && !!c}
      title="Choose assets"
      dirty={dirty}
      onSave={save}
      onClose={leave}
    >
      {list.length ? (
        <Rows>
          {list.map((a) => (
            <AssetTick
              key={a.id}
              a={a}
              note={noteOf(a)}
              checked={now.has(a.id)}
              onChange={(on) => tick(a.id, on)}
            />
          ))}
        </Rows>
      ) : (
        <Hint>No assets in {c?.currency} yet.</Hint>
      )}
    </FormDialog>
  );
}
