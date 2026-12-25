/**
 * Full-screen pages over a tab: a record's read-only page and its editor. Every item opened from
 * a tab is one of these, however short its form is.
 */
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";

import { GlassButton } from "@/components/liquid-glass";
import {
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from "@/components/liquid-glass/glass-dropdown-menu";
import { asking, confirmDiscard } from "@/ui/ask";
import { useBackScreen, useGlassBar } from "@/ui/back";
import { BackDropdownMenu } from "@/ui/back-popups";
import { FieldError, focusFirstError } from "@/ui/form";
import { TINTED, TINTED_FILL } from "@/ui/glass";
import { BackIcon, DotsIcon } from "@/ui/icons";
import { isTyping, overPage } from "@/ui/overlay";
import { isPageOpen, usePageLock } from "@/ui/page";
import { TitleBar } from "@/ui/title-bar";
import { useSheetSwipe } from "@/ui/use-sheet-swipe";

/** The pages open now, the one on top last: pages can stack, and only the top one takes keys. */
const stack: symbol[] = [];

const FOCUSABLE =
  "a[href], button:not(:disabled), input:not(:disabled), select, textarea, [tabindex='0']";

/** Keeps Tab inside the page: the tab behind it is still there, and its dock could be pressed. */
function keepTab(event: KeyboardEvent, root: HTMLElement | null): void {
  const stops = [...(root?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter(
    (el) => el.offsetParent !== null,
  );
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (!first || !last) return event.preventDefault();
  const at = document.activeElement;
  const inside = !!root?.contains(at);
  if (inside && at !== (event.shiftKey ? first : last)) return;
  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}

/** Keys while this page is on top and nothing lies over it. */
function usePageKeys(
  body: RefObject<HTMLElement | null>,
  onKey: (event: KeyboardEvent) => void,
): void {
  const latest = useRef(onKey);
  useEffect(() => {
    latest.current = onKey;
  });
  useEffect(() => {
    const me = Symbol("page");
    stack.push(me);
    // The capture phase sees an open menu before its own Esc handler marks it closed.
    const listen = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (stack[stack.length - 1] !== me || overPage()) return;
      if (event.key === "Tab") {
        keepTab(event, body.current?.closest<HTMLElement>("[data-record-page]") ?? null);
        return;
      }
      // A key held down acts once: its repeats reached the next page, so one Enter opened a
      // record and then its editor.
      if (!event.repeat) latest.current(event);
    };
    addEventListener("keydown", listen, true);
    return () => {
      stack.splice(stack.indexOf(me), 1);
      removeEventListener("keydown", listen, true);
    };
  }, [body]);
}

/** Puts focus on the page, and back where it was (the row that opened it) once it closes. */
function useFocusReturn(body: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const before = document.activeElement;
    // A field that took focus itself keeps it.
    if (!body.current?.contains(before)) body.current?.focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement && before.isConnected) {
        before.focus({ preventScroll: true });
      }
    };
  }, [body]);
}

const mod = (event: KeyboardEvent) => event.metaKey || event.ctrlKey;

const ENTER =
  "motion-safe:transition-[opacity,translate] motion-safe:duration-200 motion-safe:ease-out " +
  "motion-safe:starting:translate-y-6 motion-safe:starting:opacity-0";

/* The bar's buttons are tinted: clear glass there bent the app's top bar under the page and
   mirrored page text in its rim. Under Snaptic's bar its own Back leaves the page. */
function Page({
  crumb,
  actions,
  swipe,
  body,
  onLeave,
  children,
}: {
  crumb: string;
  actions: ReactNode;
  /** A swipe down closes it: a read-only page only, so a stray drag loses no edits. */
  swipe: boolean;
  body: RefObject<HTMLDivElement | null>;
  onLeave: () => void;
  children: ReactNode;
}) {
  const glassBar = useGlassBar();
  const root = useRef<HTMLDivElement>(null);
  // From a view to its editor and back, a page fading in showed the list through both.
  const [enters] = useState(() => !isPageOpen());
  useBackScreen(true, onLeave);
  usePageLock(true);
  useFocusReturn(body);
  useSheetSwipe(root, body, swipe, onLeave);
  const row = (
    <>
      <span className="min-w-0 flex-1 truncate text-sm text-neutral-500">{crumb}</span>
      <div className="flex shrink-0 items-center gap-2">{actions}</div>
    </>
  );
  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={crumb}
      data-record-page=""
      className={`fixed inset-0 z-30 flex flex-col bg-neutral-100 dark:bg-neutral-950 ${enters ? ENTER : ""}`}
    >
      {glassBar ? (
        <TitleBar>{row}</TitleBar>
      ) : (
        <header className="shrink-0 pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-4">
            <GlassButton
              aria-label="Back"
              title="Back (Esc)"
              material="tinted"
              icon={<BackIcon />}
              className={`w-10 shrink-0 !px-0 ${TINTED}`}
              onClick={onLeave}
            />
            {row}
          </div>
        </header>
      )}
      <div
        ref={body}
        tabIndex={-1}
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain outline-none"
      >
        <div
          // Clipped here too: glass draws about 16 px past each control, and the scroller alone
          // still let focus shift the page sideways when a picker opened.
          className={`mx-auto flex max-w-2xl flex-col gap-4 overflow-x-clip px-4 pb-[calc(32px+env(safe-area-inset-bottom))] ${
            glassBar ? "pt-[calc(env(safe-area-inset-top)+20px)]" : "pt-2"
          }`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

export type PageAction = { label: string; run: () => void };

type RecordPageProps = {
  /** Where the page sits: the tab's name, or "Recipes / Archive". */
  crumb: string;
  /** The record's name. */
  title: string;
  /** Edit; an archived record offers Restore in its place. */
  onEdit?: () => void;
  /** Label for the main bar button when `onEdit` is used (defaults to "Edit"). */
  editLabel?: string;
  onRestore?: () => void;
  /** The record's own actions, first in the ⋯ menu. */
  actions?: readonly PageAction[];
  onDuplicate?: () => void;
  /** Opens the delete alert (`confirmDelete`), which also offers Archive. */
  onDelete?: () => void;
  onClose: () => void;
  children: ReactNode;
};

const NO_ACTIONS: readonly PageAction[] = [];

function MoreMenu({
  actions = NO_ACTIONS,
  onDuplicate,
  onDelete,
  onRestore,
}: RecordPageProps) {
  const own = onDuplicate ? [...actions, { label: "Duplicate", run: onDuplicate }] : actions;
  if (!own.length && !onDelete) return null;
  return (
    <BackDropdownMenu over="edge">
      <GlassDropdownMenuTrigger
        aria-label="More actions"
        data-glass-fill=""
        className={`w-10 !px-0 ${TINTED_FILL}`}
      >
        <DotsIcon />
      </GlassDropdownMenuTrigger>
      <GlassDropdownMenuContent align="end">
        {own.map((a) => (
          <GlassDropdownMenuItem key={a.label} onSelect={a.run}>
            {a.label}
          </GlassDropdownMenuItem>
        ))}
        {own.length > 0 && onDelete && <GlassDropdownMenuSeparator />}
        {onDelete && (
          <GlassDropdownMenuItem destructive onSelect={onDelete}>
            {onRestore ? "Delete forever" : "Delete"}
          </GlassDropdownMenuItem>
        )}
      </GlassDropdownMenuContent>
    </BackDropdownMenu>
  );
}

/**
 * A record's read-only page. Render it only while it is open and its tab is on screen: mounting
 * it is opening it. Keys: E or Enter edit, D duplicate, ⌘⌫ delete, Esc back.
 */
export function RecordPage(props: RecordPageProps) {
  const {
    crumb,
    title,
    onEdit,
    editLabel = "Edit",
    onRestore,
    onDuplicate,
    onDelete,
    onClose,
    children,
  } = props;
  const body = useRef<HTMLDivElement>(null);
  usePageKeys(body, (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const press = (run: (() => void) | undefined) => {
      if (!run) return;
      event.preventDefault();
      run();
    };
    if (event.key === "Escape") return press(onClose);
    if (isTyping(target)) return;
    if (mod(event)) {
      if (event.key === "Backspace" || event.key === "Delete") press(onDelete);
      return;
    }
    if (event.altKey) return;
    if (event.key === "e" || event.key === "E") press(onEdit);
    else if (event.key === "Enter" && !target?.closest("button, a")) press(onEdit);
    else if (event.key === "d" || event.key === "D") press(onDuplicate);
  });
  const main = onRestore ?? onEdit;
  return (
    <Page
      crumb={crumb}
      swipe
      body={body}
      onLeave={onClose}
      actions={
        <>
          {main && (
            <GlassButton material="tinted" className={TINTED} onClick={main}>
              {onRestore ? "Restore" : editLabel}
            </GlassButton>
          )}
          <MoreMenu {...props} />
        </>
      }
    >
      <h1 className="text-[28px] leading-tight font-extrabold tracking-tight break-words">
        {title}
      </h1>
      {children}
    </Page>
  );
}

/**
 * A record's editor, new or not. Mounting it is opening it. Every way out asks first while
 * `dirty`. `onSave` closes it by unmounting it; when it does not, focus moves to the first field
 * marked `aria-invalid`. ⌘Enter saves.
 */
export function EditorPage({
  crumb,
  dirty,
  onSave,
  onClose,
  children,
}: {
  /** "Recipes / New", "Recipes / Edit". */
  crumb: string;
  dirty: boolean;
  onSave: () => void;
  onClose: () => void;
  /** `TitleField` first, then the fields. */
  children: ReactNode;
}) {
  const body = useRef<HTMLDivElement>(null);
  const leave = async () => {
    if (asking()) return;
    if (!dirty || (await confirmDiscard())) onClose();
  };
  const save = () => {
    onSave();
    focusFirstError(() => body.current);
  };
  usePageKeys(body, (event) => {
    const isSave = event.key === "Enter" && mod(event);
    if (!isSave && event.key !== "Escape") return;
    event.preventDefault();
    if (isSave) save();
    else void leave();
  });
  return (
    <Page
      crumb={crumb}
      swipe={false}
      body={body}
      onLeave={() => void leave()}
      actions={
        <GlassButton
          material="tinted"
          title="Save (⌘Enter)"
          className="bg-[#0088ff] text-white"
          onClick={save}
        >
          Save
        </GlassButton>
      }
    >
      {children}
    </Page>
  );
}

/** An editor's big title, which is the record's name field. */
export function TitleField({
  value,
  onChange,
  placeholder,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  /** "New recipe". */
  placeholder: string;
  error?: string;
}) {
  return (
    <div>
      <input
        aria-label="Name"
        aria-invalid={error ? true : undefined}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg bg-transparent text-[28px] leading-tight font-extrabold tracking-tight outline-none placeholder:text-neutral-400 aria-invalid:outline-2 aria-invalid:outline-solid aria-invalid:outline-offset-4 aria-invalid:outline-red-500"
      />
      {error && (
        <div className="mt-2">
          <FieldError>{error}</FieldError>
        </div>
      )}
    </div>
  );
}
