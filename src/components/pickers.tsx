/* The category picker, and the options of the account and asset ones. */

import { SelectRow } from "@/components/ui";
import { accountName, selectable } from "@/lib/accounts";
import { assetsOf } from "@/lib/assets";
import { collectionById, collectionsOf, costTarget } from "@/lib/collections";
import { type Account, type AppState, colourIn } from "@/lib/model";
import type { Cur } from "@/lib/money";
import { ChoicePopover, Row } from "@/ui";

type Option = { value: string; label: string; group?: string };

/** `options`, plus the record's own `value` as `label` when it is set and not among them. */
export const withOwn = (options: Option[], value: string | undefined, label: string): Option[] =>
  !value || options.some((o) => o.value === value) ? options : [...options, { value, label }];

/** "None", then the categories; one removed in Settings stays on the records that carry it. */
export function categoryOptions(s: AppState, value: string) {
  const names = [...new Set([...s.settings.categories.map((c) => c.name), value].filter(Boolean))];
  return [{ value: "", label: "None" }, ...names.map((v) => ({ value: v, label: v }))];
}

/* A popover of pills takes about ten; a longer list needs its search. */
const PILLS_MAX = 10;

/** The category of a record: pills while there are few, else a list to search. */
export function CategoryRow({
  s,
  value,
  onChange,
}: {
  s: AppState;
  value: string;
  onChange: (category: string) => void;
}) {
  const options = categoryOptions(s, value);
  if (options.length > PILLS_MAX) {
    return (
      <SelectRow
        label="Category"
        value={value}
        onChange={onChange}
        options={options}
        search="Search categories…"
      />
    );
  }
  const pills = options.map((o) => ({ ...o, colour: colourIn(s, o.value) }));
  return (
    <Row label="Category">
      <ChoicePopover title="Category" value={value} options={pills} onChange={onChange} />
    </Row>
  );
}

export const SEARCH_ACCOUNTS = "Search accounts…";
export const SEARCH_ASSETS = "Search assets…";

/**
 * The wallets and funds in use, plus the record's own `value` when it is archived or has not
 * arrived by sync. `none` labels a "" option; without it, a "" value gets "Choose an account", so
 * the select never shows an account the record does not hold.
 */
export function accountOptions(s: AppState, value: string, none?: string) {
  const inUse = selectable(s, value).map((a) => ({ value: a.id, label: a.name }));
  const options = withOwn(inUse, value, accountName(s, value));
  const empty = none ?? (value ? undefined : "Choose an account");
  return empty === undefined ? options : [{ value: "", label: empty }, ...options];
}

/** The name of the asset or group on the spending that was its cost. */
export const assetName = (s: AppState, id: string): string =>
  costTarget(s, id)?.name ?? "Removed asset";

/**
 * "None", then the groups and the assets not archived, and the record's own `value` when it is not
 * among them. The headings show only when there is a group to tell apart.
 */
export function assetOptions(s: AppState, value: string): Option[] {
  const offered = (list: Account[]) => list.filter((a) => !a.archived || a.id === value);
  const groups = offered(collectionsOf(s));
  const options = (list: Account[], group: string): Option[] =>
    list.map((a) => ({ value: a.id, label: a.name, ...(groups.length ? { group } : {}) }));
  const inUse = [...options(groups, "Groups"), ...options(offered(assetsOf(s)), "Assets")];
  return [{ value: "", label: "None" }, ...withOwn(inUse, value, assetName(s, value))];
}

export const SEARCH_GROUPS = "Search groups…";

/**
 * "None", then the groups not archived, and the asset's own `value` when it is not among them. `cur`
 * is a saved asset's currency: a group holds only assets in its own.
 */
export function collectionOptions(s: AppState, value: string, cur?: Cur): Option[] {
  const inUse = collectionsOf(s)
    .filter((c) => !c.archived && (!cur || c.currency === cur))
    .map((c) => ({ value: c.id, label: c.name }));
  const own = collectionById(s, value)?.name ?? "Removed group";
  return [{ value: "", label: "None" }, ...withOwn(inUse, value, own)];
}
