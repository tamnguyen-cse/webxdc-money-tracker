import { PeopleIcon } from "@/components/icons";
import { useState } from "react";

import { runDeleteGroup } from "@/components/group-sheets";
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
import { splitsOwing } from "@/lib/ledger";
import { type Group, plural } from "@/lib/model";
import { moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import { LAYOUT_KEY } from "@/lib/storage";
import { groupMeta, myBalance, openSplits, peopleCount } from "@/lib/splits";
import {
  type Colour,
  EmptyPanel,
  GlassMenuSeparator,
  GrowingList,
  LayoutFilter,
  ListTools,
  Pill,
  RowCard,
  TabHero,
  useListLayout,
} from "@/ui";

/** Where you stand in a split, as its pill. */
function standing(g: Group): { text: string; colour: Colour } {
  if (g.completed) return { text: "completed", colour: "gray" };
  const c = myBalance(g);
  if (!c) return { text: "settled", colour: "blue" };
  return c > 0 ? { text: "owed to you", colour: "green" } : { text: "you owe", colour: "orange" };
}

function GroupRow({ g, ctx }: { g: Group; ctx: Ctx }) {
  const c = myBalance(g);
  const { text, colour } = standing(g);
  return (
    <RowCard
      name={g.name}
      onOpen={() => ctx.go({ kind: "group", id: g.id })}
      onDelete={() => void runDeleteGroup(ctx, g)}
    >
      <span className="flex w-full items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-semibold">{g.name}</span>
        {!g.completed && c !== 0 && (
          <span className="shrink-0 font-semibold tabular-nums">
            {moneyMinor(Math.abs(c), g.currency)}
          </span>
        )}
      </span>
      <span className="flex flex-wrap gap-1.5">
        <Pill colour="gray">{peopleCount(g.people.length)}</Pill>
        <Pill colour={colour}>{text}</Pill>
      </span>
      <span className="text-sm text-neutral-500">{groupMeta(g)}</span>
      {g.notes && (
        <span className="line-clamp-2 text-sm whitespace-pre-line text-neutral-500">{g.notes}</span>
      )}
    </RowCard>
  );
}

const wordsOf = (g: Group): string =>
  `${g.name} ${g.notes || ""} ${g.people.map((p) => p.name).join(" ")}`.toLowerCase();

export function SplitsView({ ctx }: { ctx: Ctx }) {
  const [q, setQ] = useState("");
  const [shelf, setShelf] = useState(false);
  const [sort, setSort] = useState<NameSort>("name");
  const [layout, setLayout] = useListLayout(LAYOUT_KEY);
  const { data, rates } = ctx;
  const cur = data.settings.currency;
  const active = openSplits(data).length;
  const completed = data.groups.length - active;
  const owing = splitsOwing(data, rates);
  const needle = q.trim().toLowerCase();
  const list = data.groups
    .filter((g) => !!g.completed === shelf && wordsOf(g).includes(needle))
    .sort(BY_NAME_SORT[sort]);
  const changed = shelf || sort !== "name";
  const figure = (c: number) => (c ? moneyMinor(c, cur) : "—");

  return (
    <>
      <TabHero
        tone="orange"
        icon={<PeopleIcon />}
        title="Splits"
        summary={
          data.groups.length
            ? `${plural(active, "split")}${completed ? ` · ${completed} completed` : ""}`
            : "Share bills with people"
        }
        kicker={shelf ? "Completed" : "Your balance"}
        stats={
          shelf
            ? [
                { value: String(completed), label: "completed" },
                { value: String(active), label: "in progress" },
              ]
            : [
                { value: figure(owing.owed), label: "owed to you" },
                { value: figure(owing.owe), label: "you owe" },
              ]
        }
      >
        <ListTools
          query={q}
          onQuery={setQ}
          searchLabel="Search splits"
          menu={
            <>
              <ShowFilter
                shelf={shelf}
                onShelf={setShelf}
                active={`In progress (${active})`}
                shelved={`Completed (${completed})`}
              />
              <GlassMenuSeparator />
              <SortFilter value={sort} options={NAME_SORTS} onPick={setSort} />
              <LayoutFilter value={layout} onPick={setLayout} />
              <ResetFilters
                changed={changed}
                onReset={() => {
                  setShelf(false);
                  setSort("name");
                }}
              />
            </>
          }
          menuChanged={changed}
          newLabel="New split"
          onNew={shelf ? null : () => ctx.go({ kind: "group-edit", id: null, fromView: false })}
        />
      </TabHero>
      {list.length === 0 ? (
        <EmptyPanel>
          {emptyText("splits", {
            query: q,
            filtered: false,
            shelf,
            shelfText: "Nothing completed.",
          })}
        </EmptyPanel>
      ) : (
        <GrowingList
          items={list}
          step={STEP}
          resetKey={`${q}|${shelf}|${sort}`}
          layout={layout}
          keyOf={(g) => g.id}
        >
          {(g) => <GroupRow g={g} ctx={ctx} />}
        </GrowingList>
      )}
    </>
  );
}
