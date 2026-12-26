import { useState } from "react";

import { AssetRow } from "@/components/asset-row";
import { CollectionRow } from "@/components/collection-view";
import { KeyIcon } from "@/components/icons";
import {
  BY_NAME_SORT,
  NAME_SORTS,
  type NameSort,
  ResetFilters,
  STEP,
  ShowFilter,
  SortFilter,
  emptyText,
} from "@/components/list-filters";
import { assetsOf } from "@/lib/assets";
import { collectionOf, collectionsOf } from "@/lib/collections";
import { type AssetTotals, assetTotals } from "@/lib/ledger";
import { type Account, type AppState, live, plural, today } from "@/lib/model";
import { type Cur, moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import { LAYOUT_KEY } from "@/lib/storage";
import {
  EmptyPanel,
  GlassMenuSeparator,
  GrowingList,
  LayoutFilter,
  type ListLayout,
  ListTools,
  TabHero,
  useListLayout,
} from "@/ui";

type AssetFilter = { q: string; shelf: boolean; sort: NameSort };
const DEFAULTS: AssetFilter = { q: "", shelf: false, sort: "name" };

type Counts = { count: number; archived: number; missing: number };

/**
 * The line under the title. The band cuts a long line short, so what the figure leaves out comes
 * before the archived ones.
 */
export function assetSummary(c: Counts): string {
  if (!c.count && !c.archived) return "Things you own";
  const have = c.missing === 1 ? "has" : "have";
  const missing = c.missing ? `${plural(c.missing, "price")} ${have} no rate` : "";
  const archived = c.archived ? `${c.archived} archived` : "";
  return [plural(c.count, "asset"), missing, archived].filter(Boolean).join(" · ");
}

const assetStats = (t: AssetTotals, cur: Cur) => [
  { value: t.paid ? moneyMinor(t.paid, cur) : "—", label: "paid for them" },
  { value: t.pawned ? String(t.pawned) : "—", label: "pawned" },
];

/**
 * The groups and assets of a shelf, sorted together. An asset in use shows on its group's page
 * instead, until a search looks for it; one in an archived group is searched for on the Archive
 * shelf. An asset whose group is not here is in the list, as one in no group.
 */
export function assetList(s: AppState, f: AssetFilter): Account[] {
  const needle = f.q.trim().toLowerCase();
  const listed = (a: Account) => {
    if (a.archived) return f.shelf;
    const group = collectionOf(s, a);
    if (!group) return !f.shelf;
    return !!needle && !!group.archived === f.shelf;
  };
  return [
    ...collectionsOf(s).filter((c) => !!c.archived === f.shelf),
    ...assetsOf(s).filter(listed),
  ]
    .filter((a) => `${a.name} ${a.purpose}`.toLowerCase().includes(needle))
    .sort(BY_NAME_SORT[f.sort]);
}

type FiltersProps = {
  f: AssetFilter;
  set: (patch: Partial<AssetFilter>) => void;
  changed: boolean;
  active: number;
  archived: number;
  layout: ListLayout;
  onLayout: (layout: ListLayout) => void;
};

function Filters({ f, set, changed, active, archived, layout, onLayout }: FiltersProps) {
  return (
    <>
      <ShowFilter
        shelf={f.shelf}
        onShelf={(shelf) => set({ shelf })}
        active={`Active (${active})`}
        shelved={`Archive (${archived})`}
      />
      <GlassMenuSeparator />
      <SortFilter value={f.sort} options={NAME_SORTS} onPick={(sort) => set({ sort })} />
      <LayoutFilter value={layout} onPick={onLayout} />
      <ResetFilters changed={changed} onReset={() => set({ ...DEFAULTS, q: f.q })} />
    </>
  );
}

/** The Assets tab: the things you own, and the groups of them. */
export function AssetsView({ ctx }: { ctx: Ctx }) {
  const [f, setF] = useState(DEFAULTS);
  const [layout, setLayout] = useListLayout(LAYOUT_KEY);
  const set = (patch: Partial<AssetFilter>) => setF((x) => ({ ...x, ...patch }));
  const { data, rates } = ctx;
  const asOf = today();
  const cur = data.settings.currency;
  const all = assetsOf(data);
  const count = live(all).length;
  const archived = all.length - count;
  const totals = assetTotals(data, rates, cur, asOf);
  const list = assetList(data, f);
  const changed = f.shelf || f.sort !== DEFAULTS.sort;

  return (
    <>
      <TabHero
        tone="blue"
        icon={<KeyIcon />}
        title="Assets"
        summary={assetSummary({ count, archived, missing: totals.missing })}
        kicker={f.shelf ? "Archive" : "Your assets"}
        stats={
          f.shelf
            ? [
                { value: String(archived), label: "archived" },
                { value: String(count), label: "active" },
              ]
            : assetStats(totals, cur)
        }
      >
        <ListTools
          query={f.q}
          onQuery={(q) => set({ q })}
          searchLabel="Search assets"
          menu={
            <Filters
              f={f}
              set={set}
              changed={changed}
              active={assetList(data, DEFAULTS).length}
              archived={assetList(data, { ...DEFAULTS, shelf: true }).length}
              layout={layout}
              onLayout={setLayout}
            />
          }
          menuChanged={changed}
          newLabel="New asset"
          onNew={f.shelf ? null : () => ctx.go({ kind: "asset-edit", id: null })}
        />
      </TabHero>
      {list.length === 0 ? (
        <EmptyPanel>
          {emptyText("assets", { query: f.q, filtered: false, shelf: f.shelf })}
        </EmptyPanel>
      ) : (
        <GrowingList
          items={list}
          step={STEP}
          resetKey={JSON.stringify(f)}
          layout={layout}
          keyOf={(a) => a.id}
        >
          {(a) =>
            a.type === "collection" ? (
              <CollectionRow c={a} ctx={ctx} asOf={asOf} />
            ) : (
              <AssetRow asset={a} ctx={ctx} asOf={asOf} group={collectionOf(data, a)?.name} />
            )
          }
        </GrowingList>
      )}
    </>
  );
}
