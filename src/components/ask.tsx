import { useState, useSyncExternalStore } from "react";

import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  createAlertDialogController,
} from "@/components/liquid-glass/glass-dialog";

/* Every question the app asks before something that cannot be taken back: one alert, asked
   from code. Never window.confirm, which shows nothing in Delta Chat on iOS. Answers are
   written Cancel first, the main action last; the footer orders and stacks them. */

export type Answer = { value: string; label: string; main?: boolean };
type Question = { title: string; message: string; answers: Answer[]; notice?: boolean };

const controller = createAlertDialogController();
let waiting = 0;
let question: Question = { title: "", message: "", answers: [] };
const listeners = new Set<() => void>();
let queue: Promise<unknown> = Promise.resolve();

/** Asks a question with up to two answers besides Cancel; resolves with the answer's value, or "". */
export function choose(
  title: string,
  message: string,
  answers: Answer[],
  notice = false,
): Promise<string> {
  waiting++;
  const turn = queue.then(async () => {
    question = { title, message, answers, notice };
    for (const l of listeners) l();
    const { returnValue } = await controller.open();
    return typeof returnValue === "string" ? returnValue : "";
  });
  queue = turn.catch(() => undefined);
  return turn.finally(() => waiting--);
}

/** Asks before one action; resolves true when it was confirmed. */
export async function ask(title: string, message: string, confirm: string): Promise<boolean> {
  return (await choose(title, message, [{ value: "yes", label: confirm, main: true }])) === "yes";
}

/** Says something that asks nothing back, with one OK: a failure the user has to know about. */
export async function tell(title: string, message = ""): Promise<void> {
  await choose(title, message, [{ value: "ok", label: "OK", main: true }], true);
}

/**
 * True while a question is open or waiting. A press on the alert counts as a press outside the
 * pane under it, which must not ask that pane's question again.
 */
export const asking = (): boolean => waiting > 0;

/** Closes an open question as Cancel would (the messenger's Back). */
export const cancelQuestion = (): boolean => {
  if (!controller.isOpen()) return false;
  controller.close();
  return true;
};

export function AskHost() {
  const q = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => question,
  );
  const [ctl] = useState(() => controller);
  return (
    <GlassDialog alert controller={ctl}>
      <GlassDialogContent>
        <GlassDialogTitle>{q.title}</GlassDialogTitle>
        {q.message && (
          <GlassDialogDescription className="whitespace-pre-line">
            {q.message}
          </GlassDialogDescription>
        )}
        <GlassDialogFooter>
          {!q.notice && <GlassDialogClose>Cancel</GlassDialogClose>}
          {q.answers.map((a) => (
            <GlassDialogClose key={a.value} value={a.value} variant={a.main ? "solid" : "quiet"}>
              {a.label}
            </GlassDialogClose>
          ))}
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}

/**
 * Before deleting a record: an active one may be archived instead (hidden, kept), an archived
 * one is deleted forever. Resolves "delete", "archive" or "" (cancelled).
 */
export async function confirmDelete(
  label: string,
  archived: boolean,
  detail = "",
): Promise<"delete" | "archive" | ""> {
  const more = detail ? `${detail} ` : "";
  if (archived) {
    const yes = await ask(`Delete “${label}” forever?`, `${more}You can’t undo this.`, "Delete");
    return yes ? "delete" : "";
  }
  const pick = await choose(
    `Delete “${label}”?`,
    `${more}Archive it instead to hide it from the list and keep it. Deleting can’t be undone.`,
    [
      { value: "archive", label: "Archive" },
      { value: "delete", label: "Delete", main: true },
    ],
  );
  return pick === "delete" || pick === "archive" ? pick : "";
}
