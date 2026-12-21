import { type ReactNode, useState } from "react";

import { ask, tell } from "@/components/ask";
import { BackupIcon, BoxIcon, HelpIcon, RestoreIcon } from "@/components/icons";
import { curOptions } from "@/components/money-fields";
import { APP_VERSION } from "@/components/info-sheets";
import { Hint, Panel, Pill, SectionTitle, Select, SheetBody, fieldClass } from "@/components/ui";
import { fxLine, refreshFx, useFx } from "@/lib/fx";
import {
  COLOURS,
  type ListKey,
  type ListValue,
  plural,
  today,
  upgrade,
  looksLikeData,
} from "@/lib/model";
import { CUR_CODES, type Cur } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import { THEME_KEY, eraseAll, storageLine } from "@/lib/storage";
import { pickJsonFile, shareFile } from "@/lib/webxdc";
import {
  ChevronIcon,
  GlassActionButton,
  GlassSlideToConfirm,
  GlassTabs,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
  useBackScreen,
  type Theme,
  THEMES,
  chooseTheme,
  currentTheme,
  PANE_GLASS,
  PANE_PLACE,
} from "@/ui";

const LISTS: Record<ListKey, { title: string; one: string; hint: string }> = {
  categories: {
    title: "Categories",
    one: "category",
    hint: "The Category pill on transactions and split expenses, and the Summary breakdown.",
  },
  accounts: {
    title: "Accounts",
    one: "account",
    hint:
      "Where money sits: names only — never an account number here. Each keeps its money in one " +
      "currency; a transaction in another is converted into it. Changing it applies to new " +
      "transactions only. The first account is the default for new transactions and for what a " +
      "split writes.",
  },
};

function usedBy(ctx: Ctx, key: ListKey, name: string): number {
  const s = ctx.data;
  if (key === "accounts") return s.transactions.filter((t) => t.account === name).length;
  return (
    s.transactions.filter((t) => t.category === name).length +
    s.groups.reduce((n, g) => n + g.expenses.filter((e) => e.category === name).length, 0)
  );
}

/** One value's pane: its colour, an account's currency, and Remove. Changes apply at once. */
function ValueSheet({
  ctx,
  target,
  onClose,
}: {
  ctx: Ctx;
  target: { key: ListKey; name: string } | null;
  onClose: () => void;
}) {
  const [last, setLast] = useState(target);
  if (target && target !== last) setLast(target);
  const shown = target ?? last;
  const v = shown && ctx.data.settings[shown.key].find((x) => x.name === shown.name);
  useBackScreen(!!target && !!v, onClose);
  const edit = (patch: Partial<ListValue>) =>
    ctx.change((s) => {
      const x = shown && s.settings[shown.key].find((y) => y.name === shown.name);
      if (x) Object.assign(x, patch);
    });
  const remove = async () => {
    if (!shown || !v) return;
    const used = usedBy(ctx, shown.key, v.name);
    if (
      used &&
      !(await ask(`Remove “${v.name}”?`, `${plural(used, "record")} use it and keep it.`, "Remove"))
    ) {
      return;
    }
    ctx.change((s) => {
      s.settings[shown.key] = s.settings[shown.key].filter((y) => y.name !== shown.name);
    });
    onClose();
  };
  return (
    <GlassDialog open={!!target && !!v} onOpenChange={(open) => !open && onClose()}>
      <GlassDialogContent {...PANE_GLASS} className={PANE_PLACE}>
        <GlassDialogTitle>{v?.name ?? ""}</GlassDialogTitle>
        {shown && v && (
          <SheetBody>
            {/* Each choice is the value's own pill in that colour, the current one ringed. */}
            <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2">
              {COLOURS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={v.color === c}
                  aria-label={c}
                  onClick={() => edit({ color: c })}
                  className="grid h-11 max-w-full place-items-center rounded-full px-1.5 ring-current/60 aria-checked:ring-2"
                >
                  <Pill text={v.name} colour={c} />
                </button>
              ))}
            </div>
            {shown.key === "accounts" && (
              <label className="flex items-center justify-between gap-3">
                <span className="text-sm opacity-70">Currency</span>
                <Select
                  label={`Currency of ${v.name}`}
                  value={v.currency ?? ctx.data.settings.currency}
                  onChange={(c) => edit({ currency: c as Cur })}
                  options={curOptions}
                  className="w-48"
                />
              </label>
            )}
            <button
              type="button"
              onClick={() => void remove()}
              className="h-11 rounded-2xl bg-current/5 text-[15px] font-medium text-red-600 dark:text-red-400"
            >
              Remove {LISTS[shown.key].one}
            </button>
            <Hint>Removing it keeps it on records that already use it.</Hint>
          </SheetBody>
        )}
        <GlassDialogFooter>
          <GlassDialogClose variant="solid">Done</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}

function ListPanel({
  ctx,
  listKey,
  onPick,
}: {
  ctx: Ctx;
  listKey: ListKey;
  onPick: (name: string) => void;
}) {
  const meta = LISTS[listKey];
  const list = ctx.data.settings[listKey];
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const add = () => {
    const n = name.trim();
    if (!n) return;
    if (list.some((t) => t.name.toLowerCase() === n.toLowerCase())) {
      setNote(`“${n}” is already in the list.`);
      return;
    }
    ctx.change((s) => {
      const l = s.settings[listKey];
      // the first colour no value uses yet, so a new one stands apart
      const color = COLOURS.find((c) => c !== "gray" && !l.some((t) => t.color === c)) ?? "gray";
      l.push(
        listKey === "accounts"
          ? { name: n, color, currency: s.settings.currency }
          : { name: n, color },
      );
    });
    setName("");
    setNote("");
  };
  return (
    <Panel>
      <SectionTitle>
        {meta.title} · {list.length}
      </SectionTitle>
      <Hint>{meta.hint}</Hint>
      <ul className="my-3 flex flex-col">
        {list.map((t) => (
          <li key={t.name}>
            <button
              type="button"
              onClick={() => onPick(t.name)}
              className="flex min-h-11 w-full items-center justify-between gap-2 border-b border-black/5 py-1.5 text-left last:border-b-0 dark:border-white/10"
            >
              <Pill text={t.name} colour={t.color} />
              <span className="flex items-center gap-2 text-sm text-neutral-500 [&>svg]:size-4">
                {listKey === "accounts" && (t.currency ?? ctx.data.settings.currency)}
                <ChevronIcon />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <input
          aria-label={`New ${meta.one}`}
          placeholder={`New ${meta.one}`}
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={`${fieldClass} flex-1`}
        />
        <button type="submit" className="h-10 rounded-xl bg-current/8 px-4 font-medium">
          Add
        </button>
      </form>
      {note && <Hint warn>{note}</Hint>}
    </Panel>
  );
}

function SetRow({
  icon,
  title,
  sub,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  sub: ReactNode;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-current/5 [&>svg]:size-5 [&>img]:size-9 [&>img]:rounded-xl">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-neutral-500">{sub}</span>
      </span>
      {onClick && (
        <span className="text-neutral-400 [&>svg]:size-4">
          <ChevronIcon />
        </span>
      )}
    </>
  );
  const cls =
    "flex w-full items-center gap-3 border-b border-black/5 py-2.5 text-left last:border-b-0 dark:border-white/10";
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function SettingsView({ ctx }: { ctx: Ctx }) {
  const { fx, note } = useFx();
  const [theme, setTheme] = useState<Theme>(currentTheme);
  const [editing, setEditing] = useState<{ key: ListKey; name: string } | null>(null);
  const storage = storageLine(ctx.data);

  const backup = async () => {
    try {
      await shareFile(
        `money-tracker-backup-${today()}.json`,
        JSON.stringify(ctx.data, null, 2),
        `Money Tracker backup · ${today()}`,
      );
    } catch (error) {
      await tell("The backup failed.", error instanceof Error ? error.message : String(error));
    }
  };

  const restore = async () => {
    let p: unknown;
    try {
      const text = await pickJsonFile();
      if (text === null) return;
      p = JSON.parse(text);
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      await tell("The file is not a backup.", `It could not be read as JSON (${why}).`);
      return;
    }
    if (!looksLikeData(p)) {
      await tell("The file is not a Money Tracker backup.", "It has no list of transactions.");
      return;
    }
    const next = upgrade(p);
    const counts = [
      plural(next.transactions.length, "transaction"),
      plural(next.groups.length, "split"),
      plural(next.loans.length, "loan"),
    ].join(" · ");
    const yes = await ask(
      "Replace everything on this device with this backup?",
      `${counts} in the file. You can’t undo this.`,
      "Replace",
    );
    if (!yes) return;
    ctx.change((s) => {
      for (const k of Object.keys(s)) delete (s as Record<string, unknown>)[k];
      Object.assign(s, next);
    });
    ctx.notify("Backup restored");
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Settings has no band: a plain heading, as every page without figures to glance at. */}
      <h1 className="mt-1 px-1 text-[28px] leading-tight font-extrabold tracking-tight">
        Settings
      </h1>
      <Panel>
        <SectionTitle>Appearance</SectionTitle>
        <div className="flex items-center justify-between gap-3">
          <span>Theme</span>
          <GlassTabs
            aria-label="Theme"
            value={theme}
            onValueChange={(v) => {
              chooseTheme(v as Theme, THEME_KEY);
              setTheme(v as Theme);
            }}
            options={THEMES}
          />
        </div>
      </Panel>

      <Panel>
        <SectionTitle>Currency</SectionTitle>
        <Hint>
          The main currency is what Summary and list totals are shown in, and the default for new
          accounts and splits.
        </Hint>
        <div className="my-3">
          <Select
            label="Main currency"
            value={ctx.data.settings.currency}
            onChange={(c) =>
              ctx.change((s) => {
                if (CUR_CODES.includes(c as Cur)) s.settings.currency = c as Cur;
              })
            }
            options={curOptions}
            className="w-full"
          />
        </div>
        <Hint>
          {fxLine(fx)}
          {note ? ` · ${note}` : ""}
        </Hint>
        <Hint>
          Rates come from open.er-api.com (jsDelivr currency-api as fallback), at most every 12 h,
          cached on this device. Inside Delta Chat there is no internet: type the rate.
        </Hint>
        <div className="mt-3">
          <GlassActionButton
            material="tinted"
            className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
            pendingLabel="Refreshing"
            successLabel="Rates updated"
            resetAfter={2500}
            onAction={() => refreshFx(true)}
          >
            Refresh Rates
          </GlassActionButton>
        </div>
      </Panel>

      <ListPanel
        ctx={ctx}
        listKey="categories"
        onPick={(name) => setEditing({ key: "categories", name })}
      />
      <ListPanel
        ctx={ctx}
        listKey="accounts"
        onPick={(name) => setEditing({ key: "accounts", name })}
      />
      <ValueSheet ctx={ctx} target={editing} onClose={() => setEditing(null)} />

      <Panel>
        <SectionTitle>Data</SectionTitle>
        <SetRow
          icon={<BoxIcon />}
          title="Safely saved on this device"
          sub={
            <>
              {storage.text}
              {storage.full && (
                <span className="block text-orange-600 dark:text-orange-400">
                  Almost full: back up, then erase old records.
                </span>
              )}
            </>
          }
        />
        <SetRow
          icon={<BackupIcon />}
          title="Make a backup"
          sub="All your transactions, splits and settings in one file."
          onClick={() => void backup()}
        />
        <SetRow
          icon={<RestoreIcon />}
          title="Restore a backup"
          sub="Bring back transactions and splits from a backup file."
          onClick={() => void restore()}
        />
        <div className="mt-4 flex flex-col gap-2">
          <GlassSlideToConfirm
            size="md"
            fillClassName="bg-red-600 text-white"
            pendingLabel="Confirm to erase"
            successLabel="Erased"
            onConfirm={async () => {
              // The slide alone is one gesture from losing everything: ask once more. A throw
              // springs the thumb back.
              const yes = await ask(
                "Erase everything?",
                "Every transaction, split, loan and setting on this device goes. " +
                  "You can’t undo this.",
                "Erase",
              );
              if (!yes) throw new Error("Erase cancelled");
              eraseAll();
              location.reload();
            }}
          >
            Slide to erase everything
          </GlassSlideToConfirm>
          <Hint>
            Deletes every transaction, split, loan and setting on this device, then starts fresh.
            Make a backup first if you may want them back.
          </Hint>
        </div>
      </Panel>

      <Panel>
        <SectionTitle>About</SectionTitle>
        <SetRow
          icon={<img src="./icon.png" alt="" />}
          title="Money Tracker"
          sub={`Version ${APP_VERSION} · what it does, your data, what’s new`}
          onClick={() => ctx.go({ kind: "about" })}
        />
        <SetRow
          icon={<HelpIcon />}
          title="Help"
          sub="A quick guide to using the app."
          onClick={() => ctx.go({ kind: "help" })}
        />
      </Panel>
    </div>
  );
}
