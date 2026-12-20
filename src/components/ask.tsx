import { useState, useSyncExternalStore } from "react";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  createAlertDialogController,
  useBackScreen,
  PANE_GLASS,
} from "@/ui";

/* Every question the app asks before something that cannot be taken back: one alert, asked
   from code. Never window.confirm, which shows nothing in Delta Chat on iOS. Answers are
   written Cancel first, the main action last; the footer orders and stacks them. */

export type Answer = { value: string; label: string; main?: boolean };
type Question = { title: string; message: string; answers: Answer[]; notice?: boolean };

const controller = createAlertDialogController();
let waiting = 0;
let question: Question = { title: "", message: "", answers: [] };
let open = false;
const listeners = new Set<() => void>();
const tellListeners = () => {
  for (const l of listeners) l();
};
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
    open = true;
    tellListeners();
    try {
      const { returnValue } = await controller.open();
      return typeof returnValue === "string" ? returnValue : "";
    } finally {
      open = false;
      tellListeners();
    }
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

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function AskHost() {
  const q = useSyncExternalStore(subscribe, () => question);
  const isOpen = useSyncExternalStore(subscribe, () => open);
  const [ctl] = useState(() => controller);
  // The messenger's Back answers Cancel, as Escape would (a synthetic Escape does not reach it).
  useBackScreen(isOpen, () => controller.close());
  return (
    <GlassDialog alert controller={ctl}>
      <GlassDialogContent {...PANE_GLASS}>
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

/** Before archiving a record: it leaves the lists and waits in the archive. */
export async function confirmArchive(label: string): Promise<boolean> {
  return ask(
    `Archive “${label}”?`,
    "It leaves the list and waits in the archive, where you can restore it.",
    "Archive",
  );
}

/** Before deleting a record for good; `detail` says what else goes with it. */
export async function confirmDelete(label: string, detail = ""): Promise<boolean> {
  const more = detail ? `${detail} ` : "";
  return ask(`Delete “${label}”?`, `${more}You can’t undo this.`, "Delete");
}
