/**
 * Every question the app asks before something is lost: one alert, asked from code. Never
 * `window.confirm`, which shows nothing in Delta Chat on iOS. Render `<AskHost />` once, near the
 * root.
 */
import { useSyncExternalStore } from "react";

import {
  createAlertDialogController,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { useBackScreen } from "@/ui/back";
import { PANE_GLASS } from "@/ui/glass";

/** An answer besides Cancel. The `main` one is solid; `destructive` words it in red. */
export type Answer = { value: string; label: string; main?: boolean; destructive?: boolean };

export type Question = {
  /** What will happen, as a question: "Erase everything?". */
  title: string;
  /** Only what the title cannot say. */
  message?: string;
  /** At most two, the main one last. */
  answers: readonly Answer[];
  /** News with one button to close it: no Cancel. */
  notice?: boolean;
};

type State = { question: Question; open: boolean };

const controller = createAlertDialogController();
const listeners = new Set<() => void>();
let state: State = { question: { title: "", answers: [] }, open: false };
let waiting = 0;
let queue: Promise<unknown> = Promise.resolve();

function setState(next: State): void {
  state = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

async function show(question: Question): Promise<string | null> {
  setState({ question, open: true });
  try {
    const { returnValue } = await controller.open();
    return question.answers.some((a) => a.value === returnValue) ? String(returnValue) : null;
  } finally {
    // The words stay on the pane while it closes, so it does not blank.
    setState({ question, open: false });
  }
}

/** Asks, after any question already open. Resolves the answer's `value`, or null for Cancel. */
export function choose(question: Question): Promise<string | null> {
  waiting += 1;
  const turn = queue.then(() => show(question));
  queue = turn.catch(() => undefined);
  return turn.finally(() => {
    waiting -= 1;
  });
}

/** One action or Cancel: true when it was confirmed. `confirm` is its verb ("Replace"). */
export async function ask(title: string, message: string, confirm: string): Promise<boolean> {
  const answers = [{ value: "yes", label: confirm, main: true }];
  return (await choose({ title, message, answers })) === "yes";
}

/** News the user must see, such as why something failed. */
export async function tell(title: string, message?: string): Promise<void> {
  await choose({
    title,
    message,
    answers: [{ value: "ok", label: "OK", main: true }],
    notice: true,
  });
}

/** Whether a question is open or waiting: a press on it is not a press outside a dialog. */
export const asking = (): boolean => waiting > 0;

/** Before a changed form is left. */
export const confirmDiscard = (): Promise<boolean> =>
  ask("Discard your changes?", "What you typed here will be lost.", "Discard");

const words = (...parts: (string | undefined)[]): string => parts.filter(Boolean).join(" ");

/**
 * Before a record is deleted (RULES.md §6). An active record can be archived instead; one that is
 * archived already, or of a kind that has no archive, is deleted or kept.
 */
export async function confirmDelete({
  name,
  canArchive,
  uses,
  detail,
}: {
  name: string;
  /** False for an archived record and for a kind with no archive. */
  canArchive: boolean;
  /** What uses it: "3 recipes". */
  uses?: string;
  /** What else goes with it, as a sentence. */
  detail?: string;
}): Promise<"delete" | "archive" | null> {
  const used = uses && `It is used by ${uses}.`;
  const picked = await choose(
    canArchive
      ? {
          title: `Delete “${name}”?`,
          message: words(
            used,
            "Archive it to hide it from lists and keep its history.",
            detail && `If you delete it: ${detail}`,
          ),
          answers: [
            { value: "delete", label: "Delete", destructive: true },
            { value: "archive", label: "Archive", main: true },
          ],
        }
      : {
          title: `Delete “${name}” forever?`,
          message: words(used, detail, "You can’t undo this."),
          answers: [{ value: "delete", label: "Delete", main: true }],
        },
  );
  return picked === "delete" || picked === "archive" ? picked : null;
}

const variantOf = (answer: Answer) =>
  answer.main ? "solid" : answer.destructive ? "destructive" : "quiet";

/** The alert all of the above open. */
export function AskHost() {
  const { question, open } = useSyncExternalStore(subscribe, () => state);
  useBackScreen(open, () => controller.close());
  return (
    <GlassDialog alert controller={controller}>
      <GlassDialogContent {...PANE_GLASS}>
        <GlassDialogTitle>{question.title}</GlassDialogTitle>
        {question.message && (
          <GlassDialogDescription className="whitespace-pre-line">
            {question.message}
          </GlassDialogDescription>
        )}
        <GlassDialogFooter>
          {!question.notice && <GlassDialogClose>Cancel</GlassDialogClose>}
          {question.answers.map((a) => (
            <GlassDialogClose key={a.value} value={a.value} variant={variantOf(a)}>
              {a.label}
            </GlassDialogClose>
          ))}
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
