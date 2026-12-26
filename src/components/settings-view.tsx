import { type ReactNode, useState } from "react";

import { BackupIcon, BoxIcon, HelpIcon, RestoreIcon } from "@/components/icons";
import { SEARCH_CURRENCIES, curOptions } from "@/components/money-fields";
import { APP_VERSION } from "@/components/info-sheets";
import { Hint, Panel, SectionTitle } from "@/components/ui";
import { fxLine, refreshFx, useFx } from "@/lib/fx";
import {
  type AppState,
  SYSTEM_CATEGORIES,
  countsLine,
  plural,
  readBackup,
  today,
} from "@/lib/model";
import { CUR_CODES, type Cur } from "@/lib/money";
import type { Ctx } from "@/lib/nav";
import { THEME_KEY, eraseAll, storageLine } from "@/lib/storage";
import { pickJsonFile, shareFile } from "@/lib/webxdc";
import {
  COLOURS,
  ChevronIcon,
  type Colour,
  ColourPicker,
  FIELD,
  FieldError,
  GlassActionButton,
  GlassButton,
  GlassSelect,
  GlassSlideToConfirm,
  GlassTabs,
  InfoDialog,
  Pill,
  THEMES,
  type Theme,
  ValueDialog,
  ask,
  chooseTheme,
  currentTheme,
  tell,
} from "@/ui";

/** How many records use a category: each move once, each split expense and repeating item. */
export function usedBy(s: AppState, name: string): number {
  return (
    s.moves.filter((m) => m.category === name || m.parts?.some((p) => p.category === name)).length +
    s.repeats.filter((r) => r.category === name).length +
    s.groups.reduce((n, g) => n + g.expenses.filter((e) => e.category === name).length, 0)
  );
}

const isSystem = (name: string) => (SYSTEM_CATEGORIES as readonly string[]).includes(name);

const usedLine = (n: number) => `${plural(n, "record")} ${n === 1 ? "uses" : "use"} it`;

/** One category's pane: its colour and Remove. Changes apply at once. */
function CategoryPane({
  ctx,
  target,
  onClose,
}: {
  ctx: Ctx;
  target: string | null;
  onClose: () => void;
}) {
  const v = ctx.data.settings.categories.find((x) => x.name === target);
  // one the app books under has no Remove, so it takes a pane of its own while it closes too
  const [system, setSystem] = useState("");
  if (v && isSystem(v.name) && system !== v.name) setSystem(v.name);
  const used = v ? usedBy(ctx.data, v.name) : 0;
  const paint = (color: Colour) =>
    ctx.change((s) => {
      const x = s.settings.categories.find((y) => y.name === target);
      if (x) x.color = color;
    });
  const remove = async () => {
    if (!v) return;
    const note = `${usedLine(used)} and ${used === 1 ? "keeps" : "keep"} it.`;
    if (used && !(await ask(`Remove “${v.name}”?`, note, "Remove"))) return;
    ctx.change((s) => {
      s.settings.categories = s.settings.categories.filter((y) => y.name !== v.name);
    });
    onClose();
    ctx.notify("Category removed");
  };
  const fixed = !!v && isSystem(v.name);
  return (
    <>
      <InfoDialog open={fixed} title={system} onClose={onClose}>
        <ColourPicker value={v?.color ?? "gray"} onChange={paint} />
        <Hint>The app records under it, so it stays in the list.</Hint>
      </InfoDialog>
      <ValueDialog
        value={v && !fixed ? { name: v.name, colour: v.color } : null}
        noun="category"
        note={used ? `${usedLine(used)}. Removing it keeps it on them.` : "No record uses it."}
        onColour={paint}
        onRemove={() => void remove()}
        onClose={onClose}
      />
    </>
  );
}

function CategoriesPanel({ ctx, onPick }: { ctx: Ctx; onPick: (name: string) => void }) {
  const list = ctx.data.settings.categories;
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
      const l = s.settings.categories;
      // the first colour no category uses yet, so a new one stands apart
      const color = COLOURS.find((c) => c !== "gray" && !l.some((t) => t.color === c)) ?? "gray";
      l.push({ name: n, color });
    });
    setName("");
    setNote("");
    ctx.notify("Category added");
  };
  return (
    <Panel>
      <SectionTitle>Categories · {list.length}</SectionTitle>
      <Hint>The Category pill on transactions and split expenses, and the Summary breakdown.</Hint>
      <ul className="my-3 flex flex-col">
        {list.map((t) => (
          <li key={t.name}>
            <button
              type="button"
              onClick={() => onPick(t.name)}
              className="flex min-h-11 w-full items-center justify-between gap-2 border-b border-black/5 py-1.5 text-left last:border-b-0 dark:border-white/10"
            >
              <Pill colour={t.color}>{t.name}</Pill>
              <span className="flex items-center gap-2 text-sm text-neutral-500 tabular-nums [&>svg]:size-4">
                {usedBy(ctx.data, t.name)}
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
          aria-label="New category"
          aria-invalid={note ? true : undefined}
          placeholder="New category"
          maxLength={40}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setNote("");
          }}
          className={`${FIELD} flex-1`}
        />
        <GlassButton type="submit" material="tinted" className="bg-[#0088ff] text-white">
          Add
        </GlassButton>
      </form>
      {note && (
        <div className="mt-2">
          <FieldError>{note}</FieldError>
        </div>
      )}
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
  const [editing, setEditing] = useState<string | null>(null);
  const storage = storageLine(ctx.data);

  const backup = async () => {
    try {
      await shareFile(
        `money-tracker-backup-${today()}.json`,
        JSON.stringify(ctx.data, null, 2),
        `Money Tracker backup · ${today()}`,
      );
    } catch (error) {
      await tell("The backup failed", error instanceof Error ? error.message : String(error));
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
      await tell("The file is not a backup", `It could not be read as JSON (${why}).`);
      return;
    }
    const next = readBackup(p);
    if (Array.isArray(next)) {
      await tell(...next);
      return;
    }
    const yes = await ask(
      "Replace everything on this device with this backup?",
      `${countsLine(next)} in the file. You can’t undo this.`,
      "Replace",
    );
    if (!yes) return;
    ctx.change((s) => {
      for (const k of Object.keys(s)) delete (s as Record<string, unknown>)[k];
      Object.assign(s, next);
    });
    ctx.dismissAdded();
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
          <GlassSelect
            label={<span className="sr-only">Main currency</span>}
            search={SEARCH_CURRENCIES}
            value={ctx.data.settings.currency}
            onValueChange={(c) =>
              ctx.change((s) => {
                if (CUR_CODES.includes(c as Cur)) s.settings.currency = c as Cur;
              })
            }
            options={curOptions(ctx.data.settings.currency)}
            className="w-full !gap-0"
          />
        </div>
        <Hint>
          {fxLine(fx)}
          {note ? ` · ${note}` : ""}
        </Hint>
        <Hint>
          Rates come from open.er-api.com (jsDelivr currency-api as fallback), at most every 12 h,
          cached on this device. Inside Delta Chat there is no internet, so you type both amounts,
          or the rate of a split’s expense.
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
            Refresh rates
          </GlassActionButton>
        </div>
      </Panel>

      <CategoriesPanel ctx={ctx} onPick={setEditing} />
      <CategoryPane ctx={ctx} target={editing} onClose={() => setEditing(null)} />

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
          sub="All your accounts, transactions, splits and settings in one file."
          onClick={() => void backup()}
        />
        <SetRow
          icon={<RestoreIcon />}
          title="Restore a backup"
          sub="Bring back accounts, transactions and splits from a backup file."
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
                "Every account, transaction, repeating item, split and setting on this device goes. " +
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
            Deletes every account, transaction, repeating item, split and setting on this device,
            then starts fresh. Make a backup first if you may want them back.
          </Hint>
        </div>
      </Panel>

      <Panel>
        <SectionTitle>About</SectionTitle>
        <SetRow
          icon={<img src="icon.png" alt="" />}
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
