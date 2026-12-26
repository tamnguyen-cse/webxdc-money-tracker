import type { ReactNode } from "react";

import { AssetRow } from "@/components/asset-row";
import { CostList } from "@/components/asset-view";
import { BY_NAME_SORT, STEP } from "@/components/list-filters";
import { askRemoval } from "@/components/remove";
import { Banner, Dot, Hint, MainButton } from "@/components/ui";
import { accountById, archiveAccount } from "@/lib/accounts";
import {
  type CollectionState,
  collectionArchiveProblem,
  collectionById,
  collectionState,
  membersOf,
  removeCollection,
} from "@/lib/collections";
import { type Account, plural, today } from "@/lib/model";
import { type Cur, moneyMinor } from "@/lib/money";
import { type Ctx, type Nav, carried, collectionPageId } from "@/lib/nav";
import { costsOf } from "@/lib/repeats";
import {
  BlockTitle,
  GrowingList,
  type PageAction,
  Pill,
  RecordPage,
  Row,
  RowCard,
  Rows,
} from "@/ui";

const signed = (c: number, cur: Cur): string => (c > 0 ? "+" : "") + moneyMinor(c, cur);

const endedWords = (st: CollectionState): string => (st.lost ? "on sold or lost" : "on sold");

/** "+€250.00 on sold" once something was sold or lost, until then what was spent. */
export const collectionFigure = (st: CollectionState, cur: Cur): string =>
  st.gain === null
    ? `${moneyMinor(st.spent, cur)} spent`
    : `${signed(st.gain, cur)} ${endedWords(st)}`;

/** "5 owned · 3 sold", and how many the figure beside it leaves out. */
export function collectionLine(st: CollectionState): string {
  const left = st.foreign + st.unarrived;
  const counts = [
    st.owned ? `${st.owned} owned` : "",
    st.sold ? `${st.sold} sold` : "",
    st.lost ? `${st.lost} lost` : "",
    left ? `${left} left out` : "",
  ];
  return counts.filter(Boolean).join(" · ") || "No assets yet";
}

/** Deletes or archives a group once confirmed, never its assets; `onDone` runs after it is gone. */
export async function runDeleteCollection(
  ctx: Ctx,
  c: Account,
  onDone?: () => void,
): Promise<void> {
  const picked = await askRemoval({
    name: c.name,
    archived: !!c.archived,
    archiveProblem: collectionArchiveProblem(ctx.data, c.id, today()),
    detail:
      "Its assets stay, in no group. Its shared costs stay as spending." +
      (costsOf(ctx.data, c.id).length ? " Repeating ones go on as plain spending." : ""),
  });
  if (!picked) return;
  onDone?.();
  ctx.change((s) =>
    picked === "archive" ? archiveAccount(s, c.id, today()) : removeCollection(s, c.id),
  );
  ctx.notify(picked === "archive" ? "Group archived" : "Group deleted");
}

/** A group's card in the Assets list; it opens the group's page. */
export function CollectionRow({ c, ctx, asOf }: { c: Account; ctx: Ctx; asOf: string }) {
  const st = collectionState(ctx.data, c, asOf);
  return (
    <RowCard
      name={c.name}
      onOpen={() => ctx.go({ kind: "collection", id: c.id })}
      onDelete={() => void runDeleteCollection(ctx, c)}
    >
      <span className="flex w-full items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-center gap-1.5 font-semibold">
          <Dot colour={c.color} />
          <span className="truncate">{c.name}</span>
        </span>
        <span className="shrink-0 font-semibold tabular-nums">
          {collectionFigure(st, c.currency)}
        </span>
      </span>
      <span className="flex">
        <Pill colour={c.color}>Group</Pill>
      </span>
      <span className="text-sm text-neutral-500">{collectionLine(st)}</span>
    </RowCard>
  );
}

const Money = ({ children }: { children: ReactNode }) => (
  <span className="tabular-nums">{children}</span>
);

/* What the group brings in the end: about, while something is owned, else for certain. */
function LastRow({ st, cur }: { st: CollectionState; cur: Cur }) {
  if (st.result !== null) {
    return (
      <Row label="Result">
        <b className="text-lg tabular-nums">{signed(st.result, cur)}</b>
      </Row>
    );
  }
  const about = st.ifAllSold === null ? "—" : `about ${signed(st.ifAllSold, cur)}`;
  return (
    <Row label="If all sold now">
      <Money>{about}</Money>
    </Row>
  );
}

function Figures({ c, st }: { c: Account; st: CollectionState }) {
  const m = (v: number) => moneyMinor(v, c.currency);
  return (
    <Rows>
      <Row label="Spent">
        <Money>{m(st.spent)}</Money>
      </Row>
      <Row label="Shared costs">
        <Money>{m(st.shared)}</Money>
      </Row>
      <Row label="Got back">
        <Money>{m(st.gotBack)}</Money>
      </Row>
      {st.gain !== null && (
        <Row label={`Gain ${endedWords(st)}`}>
          <span className="flex flex-col items-end">
            <Money>{signed(st.gain, c.currency)}</Money>
            <span className="text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
              they cost {m(st.endedCost)}
            </span>
          </span>
        </Row>
      )}
      <Row label="Still owned">
        <Money>{m(st.stillOwned)}</Money>
      </Row>
      <LastRow st={st} cur={c.currency} />
      <Row label="Purpose">
        {c.purpose && <span className="min-w-0 break-words">{c.purpose}</span>}
      </Row>
    </Rows>
  );
}

const leftOut = (n: number): string =>
  `${plural(n, "asset")} ${n === 1 ? "is" : "are"} left out of these figures`;

/** What the figures leave out, and why. */
export function leftOutLines(st: CollectionState, cur: Cur): string[] {
  const one = st.unarrived === 1;
  return [
    st.unpriced && st.ifAllSold !== null
      ? `The estimate leaves out ${plural(st.unpriced, "asset")} with no market price.`
      : "",
    st.foreign
      ? `${leftOut(st.foreign)}: ${st.foreign === 1 ? "it is" : "they are"} not in ${cur}.`
      : "",
    st.unarrived
      ? `${leftOut(st.unarrived)}: ${one ? "its buy has" : "their buys have"} not arrived yet.`
      : "",
  ].filter(Boolean);
}

function Members({ ctx, c, asOf }: { ctx: Ctx; c: Account; asOf: string }) {
  const list = membersOf(ctx.data, c.id).sort(BY_NAME_SORT.name);
  if (!list.length) return <Hint>No assets yet.</Hint>;
  return (
    <div>
      <GrowingList items={list} step={STEP} resetKey={c.id} keyOf={(a) => a.id}>
        {(a) => <AssetRow asset={a} ctx={ctx} asOf={asOf} />}
      </GrowingList>
    </div>
  );
}

/* Nothing new goes into an archived group. `ctx` keeps this page under what it opens. */
function ownActions(ctx: Ctx, c: Account): PageAction[] {
  if (c.archived) return [];
  return [
    {
      label: "Add shared cost",
      run: () =>
        ctx.go({
          kind: "move-edit",
          id: null,
          fromView: false,
          preset: { kind: "spend", asset: c.id },
        }),
    },
    { label: "Choose assets", run: () => ctx.go({ kind: "collection-assets", id: c.id }) },
  ];
}

function CollectionPage({ ctx, c }: { ctx: Ctx; c: Account }) {
  const asOf = today();
  const at = carried(ctx, { collection: c.id });
  const st = collectionState(ctx.data, c, asOf);
  const leave = () => ctx.go(null);
  const restore = () => {
    ctx.change((s) => {
      delete accountById(s, c.id)?.archived;
    });
    ctx.notify("Group restored");
  };
  return (
    <RecordPage
      crumb={c.archived ? "Assets / Archive" : "Assets"}
      title={c.name}
      {...(c.archived
        ? { onRestore: restore }
        : { onEdit: () => ctx.go({ kind: "collection-edit", id: c.id }) })}
      actions={ownActions(at, c)}
      onDelete={() => void runDeleteCollection(ctx, c, leave)}
      onClose={leave}
    >
      {c.archived && (
        <Banner>
          <Pill colour="gray">Archived {c.archived}</Pill> Hidden from the list. Restore it to use
          it again.
        </Banner>
      )}
      <Figures c={c} st={st} />
      {leftOutLines(st, c.currency).map((line) => (
        <Hint key={line}>{line}</Hint>
      ))}
      {!c.archived && (
        <MainButton onClick={() => at.go({ kind: "asset-edit", id: null })}>Add asset</MainButton>
      )}
      <BlockTitle>Assets</BlockTitle>
      <Members ctx={at} c={c} asOf={asOf} />
      <BlockTitle>Shared costs</BlockTitle>
      <CostList ctx={at} a={c} none="No shared costs yet." />
    </RecordPage>
  );
}

/** A group's own page: what it cost and made, its assets and the costs they share. */
export function CollectionView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const c = collectionById(ctx.data, collectionPageId(nav) ?? undefined);
  return c ? <CollectionPage key={c.id} ctx={ctx} c={c} /> : null;
}
