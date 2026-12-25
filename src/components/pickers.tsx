/* The options of the category, account and asset pickers, for `Select`. */

import { accountName, selectable } from "@/lib/accounts";
import { assetById, assetsOf } from "@/lib/assets";
import type { AppState } from "@/lib/model";

type Option = { value: string; label: string };

/** `options`, plus the record's own `value` as `label` when it is set and not among them. */
export const withOwn = (options: Option[], value: string | undefined, label: string): Option[] =>
  !value || options.some((o) => o.value === value) ? options : [...options, { value, label }];

/** "None", then the categories; one removed in Settings stays on the records that carry it. */
export function categoryOptions(s: AppState, value: string) {
  const names = [...new Set([...s.settings.categories.map((c) => c.name), value].filter(Boolean))];
  return [{ value: "", label: "None" }, ...names.map((v) => ({ value: v, label: v }))];
}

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

/** An asset's name on the spending that was its upkeep. */
export const assetName = (s: AppState, id: string): string =>
  assetById(s, id)?.name ?? "Removed asset";

/** "None", then the assets not archived, and the record's own `value` when it is not among them. */
export function assetOptions(s: AppState, value: string): Option[] {
  const inUse = assetsOf(s)
    .filter((a) => !a.archived)
    .map((a) => ({ value: a.id, label: a.name }));
  return [{ value: "", label: "None" }, ...withOwn(inUse, value, assetName(s, value))];
}
