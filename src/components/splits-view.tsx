import { useState } from "react";

import { Hero, Stat } from "@/components/hero";
import { GlassCard } from "@/components/liquid-glass";
import {
  GlassMenuGroup,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
} from "@/components/liquid-glass/glass-menu";
import { ListTools, PAGE, ShowMore } from "@/components/list-tools";
import { Hint, Pill } from "@/components/ui";
import { splitsNet } from "@/lib/ledger";
import { type Group, live, plural } from "@/lib/model";
import { moneyMinor } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import { groupMeta, myBalance, peopleCount } from "@/lib/splits";

function GroupRow({ g, ctx }: { g: Group; ctx: Ctx }) {
  const c = myBalance(g);
  return (
    <li>
      <button
        type="button"
        onClick={() => ctx.go({ kind: "group", id: g.id })}
        className="flex w-full flex-col gap-1.5 rounded-2xl bg-white px-4 py-3 text-left shadow-sm dark:bg-neutral-900"
      >
        <span className="truncate font-medium">{g.name}</span>
        <span className="flex flex-wrap gap-1.5">
          <Pill text={peopleCount(g.people.length)} colour="gray" />
          {c ? (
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
    </li>
  );
}

export function SplitsView({ ctx }: { ctx: Ctx }) {
  const [q, setQ] = useState("");
  const [shelf, setShelf] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const { data, rates } = ctx;
  const cur = data.settings.currency;
  const active = live(data.groups);
  const net = splitsNet(data, rates);
  const needle = q.trim().toLowerCase();
  const list = data.groups
    .filter((g) => !!g.archived === shelf)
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
        value={shelf ? "archive" : "active"}
        onValueChange={(v: string) => {
          setShelf(v === "archive");
          setShown(PAGE);
        }}
      >
        <GlassMenuRadioItem value="active">Active ({active.length})</GlassMenuRadioItem>
        <GlassMenuRadioItem value="archive">
          Archive ({data.groups.length - active.length})
        </GlassMenuRadioItem>
      </GlassMenuRadioGroup>
    </GlassMenuGroup>
  );

  return (
    <>
      <Hero tone="orange">
        <GlassCard className="mx-auto w-full max-w-sm p-4">
          <p className="mb-2 text-xs font-semibold tracking-wide uppercase opacity-70">
            {active.length ? plural(active.length, "split") : "Share bills with people"}
          </p>
          <Stat
            value={net ? moneyMinor(Math.abs(net), cur) : "All settled"}
            label={net > 0 ? "owed to you" : net < 0 ? "you owe" : "nobody owes anything"}
          />
        </GlassCard>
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
      </Hero>
      {shelf && <p className="mb-2 px-1 text-sm font-semibold">Archive</p>}
      {list.length === 0 ? (
        <div className="py-10 text-center">
          <Hint>
            {needle
              ? `Nothing matches “${q}”.`
              : shelf
                ? "Nothing archived."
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
