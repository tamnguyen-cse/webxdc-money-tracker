import { PeopleIcon } from "@/components/icons";
import { useState } from "react";

import { runDeleteGroup } from "@/components/group-sheets";
import { ListTools, PAGE, ShowMore } from "@/components/list-tools";
import { Hint, Pill } from "@/components/ui";
import { splitsOwing } from "@/lib/ledger";
import { type Group, plural } from "@/lib/model";
import { moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import { groupMeta, myBalance, openSplits, peopleCount } from "@/lib/splits";
import {
  CloseIcon,
  GlassMenuGroup,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  TabHero,
} from "@/ui";

function GroupRow({ g, ctx }: { g: Group; ctx: Ctx }) {
  const c = myBalance(g);
  return (
    <li className="group relative">
      <button
        type="button"
        onClick={() => ctx.go({ kind: "group", id: g.id })}
        className="flex w-full flex-col gap-1.5 rounded-2xl bg-white px-4 py-3 pr-12 text-left shadow-sm focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:bg-neutral-900"
      >
        <span className="truncate font-medium">{g.name}</span>
        <span className="flex flex-wrap gap-1.5">
          <Pill text={peopleCount(g.people.length)} colour="gray" />
          {g.completed ? (
            <Pill text="completed" colour="gray" />
          ) : c ? (
            <Pill text={c > 0 ? "owed to you" : "you owe"} colour={c > 0 ? "green" : "orange"} />
          ) : (
            <Pill text="settled" colour="blue" />
          )}
        </span>
        <span className="text-sm text-neutral-500">{groupMeta(g)}</span>
        {g.notes && (
          <span className="line-clamp-2 text-sm whitespace-pre-line text-neutral-500">
            {g.notes}
          </span>
        )}
      </button>
      <button
        type="button"
        aria-label={`Delete ${g.name}`}
        title="Delete"
        onClick={() => void runDeleteGroup(ctx, g)}
        className="absolute top-2 right-2 grid size-8 place-items-center rounded-full text-neutral-400 opacity-100 hover:bg-black/5 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 dark:hover:bg-white/10 [@media(hover:none)]:opacity-100 [&_svg]:size-4"
      >
        <CloseIcon />
      </button>
    </li>
  );
}

export function SplitsView({ ctx }: { ctx: Ctx }) {
  const [q, setQ] = useState("");
  const [shelf, setShelf] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const { data, rates } = ctx;
  const cur = data.settings.currency;
  const active = openSplits(data);
  const owing = splitsOwing(data, rates);
  const completed = data.groups.length - active.length;
  const needle = q.trim().toLowerCase();
  const list = data.groups
    .filter((g) => !!g.completed === shelf)
    .filter(
      (g) =>
        !needle ||
        `${g.name} ${g.notes || ""} ${g.people.map((p) => p.name).join(" ")}`
          .toLowerCase()
          .includes(needle),
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  const filters = (
    <GlassMenuGroup>
      <GlassMenuLabel>Show</GlassMenuLabel>
      <GlassMenuRadioGroup
        value={shelf ? "completed" : "active"}
        onValueChange={(v: string) => {
          setShelf(v === "completed");
          setShown(PAGE);
        }}
      >
        <GlassMenuRadioItem value="active">In progress ({active.length})</GlassMenuRadioItem>
        <GlassMenuRadioItem value="completed">Completed ({completed})</GlassMenuRadioItem>
      </GlassMenuRadioGroup>
    </GlassMenuGroup>
  );

  return (
    <>
      <TabHero
        tone="orange"
        icon={<PeopleIcon />}
        title="Splits"
        summary={
          data.groups.length
            ? `${plural(data.groups.length, "split")}${completed ? ` · ${completed} completed` : ""}`
            : "Share bills with people"
        }
        kicker={shelf ? "Completed" : "Your balance"}
        stats={[
          shelf
            ? { value: String(completed), label: "completed" }
            : { value: owing.owed ? moneyMinor(owing.owed, cur) : "—", label: "owed to you" },
          { value: owing.owe ? moneyMinor(owing.owe, cur) : "—", label: "you owe" },
        ]}
      >
        <ListTools
          query={q}
          onQuery={(v) => {
            setQ(v);
            setShown(PAGE);
          }}
          filters={filters}
          filtered={shelf}
          newLabel="New split"
          onNew={shelf ? null : () => ctx.go({ kind: "group-edit", id: null, fromView: false })}
        />
      </TabHero>
      {list.length === 0 ? (
        <div className="py-10 text-center">
          <Hint>
            {needle
              ? `Nothing matches “${q}”.`
              : shelf
                ? "Nothing completed yet."
                : data.groups.length
                  ? "No splits in progress."
                  : "No splits yet — start one with + for a trip, a flat or a dinner."}
          </Hint>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.slice(0, shown).map((g) => (
            <GroupRow key={g.id} g={g} ctx={ctx} />
          ))}
        </ul>
      )}
      <ShowMore shown={shown} total={list.length} onMore={() => setShown((n) => n + PAGE)} />
    </>
  );
}
