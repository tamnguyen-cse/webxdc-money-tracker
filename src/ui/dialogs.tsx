/**
 * The two panes an app opens itself: a short form, and something to read or set at once. Alerts
 * come from `ask.tsx`. A form opened from a tab is a page (`EditorPage`), never one of these.
 */
import { type ReactNode, useRef } from "react";

import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { asking, confirmDiscard } from "@/ui/ask";
import { useBackScreen } from "@/ui/back";
import { focusFirstError } from "@/ui/form";
import { PANE_GLASS, PANE_PLACE } from "@/ui/glass";

/* Both take `initialFocus="content"`: the pane itself has focus, not its first control. iOS opens
   the calendar of a focused date field over the pane, and a focused pill showed a frame. */

/** The pane's own focus ring framed the whole dialog. */
const PANE = `${PANE_PLACE} focus-visible:outline-none!`;

/* The pane never scrolls (the glass is drawn past its edge); this part inside it does. */
const Body = ({ children }: { children: ReactNode }) => (
  <div className="-mx-[22px] flex min-h-0 flex-col gap-4 overflow-y-auto px-[22px] py-1 *:shrink-0">
    {children}
  </div>
);

/**
 * A short form opened from a page: about five fields. Cancel, Esc, a press outside and the
 * messenger's Back all ask first while `dirty`. `onSave` closes it by setting `open` to false; when
 * it does not, focus moves to the first field marked `aria-invalid`.
 */
export function FormDialog({
  open,
  title,
  dirty,
  onClose,
  onSave,
  saveLabel = "Save",
  children,
}: {
  open: boolean;
  title: string;
  dirty: boolean;
  onClose: () => void;
  onSave: () => void;
  saveLabel?: string;
  children: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const leave = async () => {
    if (asking()) return;
    if (!dirty || (await confirmDiscard())) onClose();
  };
  useBackScreen(open, () => void leave());
  return (
    <GlassDialog
      open={open}
      dismissible={!dirty}
      onDismissAttempt={() => void leave()}
      // `open` is the app's, so a close asked for here only happens once `leave` agrees.
      onOpenChange={(next) => {
        if (!next) void leave();
      }}
    >
      <GlassDialogContent {...PANE_GLASS} className={PANE} initialFocus="content">
        <GlassDialogTitle className="break-words">{title}</GlassDialogTitle>
        <form
          ref={form}
          noValidate
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            onSave();
            focusFirstError(() => form.current);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
            event.preventDefault();
            form.current?.requestSubmit();
          }}
        >
          <Body>{children}</Body>
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose type="submit" variant="solid">
              {saveLabel}
            </GlassDialogClose>
          </GlassDialogFooter>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}

/** A pane with only Done: About, Help, or choices that apply at once. */
export function InfoDialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useBackScreen(open, () => {
    if (!asking()) onClose();
  });
  return (
    <GlassDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !asking()) onClose();
      }}
    >
      <GlassDialogContent {...PANE_GLASS} className={PANE} initialFocus="content">
        <GlassDialogTitle className="break-words">{title}</GlassDialogTitle>
        <Body>{children}</Body>
        <GlassDialogFooter>
          <GlassDialogClose variant="solid">Done</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
