import type { ReactNode } from "react";

import { ask, asking } from "@/components/ask";
import { SheetBody } from "@/components/ui";
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";

export async function confirmDiscard(): Promise<boolean> {
  return ask("Discard your changes?", "What you typed here will be lost.", "Discard");
}

/**
 * A record's view or editor: a glass pane with its title, a body that scrolls inside it and the
 * answers in its footer (GlassDialogClose parts, each with a `value`). Every way out reports to
 * `onClose` with the value of the part that closed it ("" for Escape or a press outside). While
 * `dirty`, Escape and a press outside ask before the draft is dropped.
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
  return (
    <GlassDialog
      open={open}
      dismissible={!dirty}
      onDismissAttempt={async () => {
        if (asking()) return;
        if (await confirmDiscard()) onClose("");
      }}
      onOpenChange={(next, details) => {
        if (!next) onClose(typeof details.returnValue === "string" ? details.returnValue : "");
      }}
    >
      <GlassDialogContent>
        <GlassDialogTitle className="break-words">{title}</GlassDialogTitle>
        <SheetBody>{children}</SheetBody>
        <GlassDialogFooter>{footer}</GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
