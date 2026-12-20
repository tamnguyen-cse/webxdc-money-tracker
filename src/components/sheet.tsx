import type { ReactNode } from "react";

import { ask, asking } from "@/components/ask";
import { SheetBody } from "@/components/ui";
import {
  useBackScreen,
  GlassDialog,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
  PANE_GLASS,
  PANE_PLACE,
} from "@/ui";

export async function confirmDiscard(): Promise<boolean> {
  return ask("Discard your changes?", "What you typed here will be lost.", "Discard");
}

/**
 * A record's view or editor: a glass pane with its title, a body that scrolls inside it and the
 * answers in its footer (GlassDialogClose parts, each with a `value`). Every way out reports to
 * `onClose` with the value of the part that closed it ("" for Escape or a press outside). While
 * `dirty`, Escape, a press outside and the messenger's Back ask before the draft is dropped.
 */
export function Sheet({
  open,
  title,
  dirty = false,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: ReactNode;
  dirty?: boolean;
  onClose: (value: string) => void;
  footer: ReactNode;
  children: ReactNode;
}) {
  const leave = async () => {
    if (asking()) return;
    if (!dirty || (await confirmDiscard())) onClose("");
  };
  useBackScreen(open, () => void leave());
  return (
    <GlassDialog
      open={open}
      dismissible={!dirty}
      onDismissAttempt={leave}
      onOpenChange={(next, details) => {
        if (!next) onClose(typeof details.returnValue === "string" ? details.returnValue : "");
      }}
    >
      <GlassDialogContent {...PANE_GLASS} className={PANE_PLACE}>
        <GlassDialogTitle className="break-words">{title}</GlassDialogTitle>
        <SheetBody>{children}</SheetBody>
        <GlassDialogFooter>{footer}</GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
