/**
 * The plain parts of a page or a form: rows, headings and the field look. Glass goes on the
 * controls; these are ordinary elements with their own background.
 */
import type { ReactNode } from "react";

/** A form field: `<input className={`w-28 text-right ${FIELD}`} />`. `aria-invalid` rings it red. */
export const FIELD =
  "h-10 min-w-0 rounded-xl bg-current/8 px-3 outline-none placeholder:text-current/50 " +
  "focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-1 focus-visible:outline-[#3291FF] " +
  "aria-invalid:outline-2 aria-invalid:outline-solid aria-invalid:outline-red-500 disabled:opacity-50";

/** The red line under a field that keeps the form from saving. */
export const FieldError = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
    {children}
  </p>
);

/** A panel of `Row`s: a white card on a page, a soft fill in a dialog's glass (`data-glass-skip`). */
export const Rows = ({ children }: { children: ReactNode }) => (
  <div className="rounded-2xl bg-current/5 px-4 not-in-data-glass-skip:bg-white dark:not-in-data-glass-skip:bg-neutral-900">
    {children}
  </div>
);

const isBlank = (value: ReactNode) =>
  value === undefined || value === null || value === false || value === "";

/** Grey label on the left, value or control on the right; "Empty" for a blank value. */
export function Row({
  label,
  error,
  children,
}: {
  label: string;
  /** What is wrong with the field; the control takes `aria-invalid` too. */
  error?: string;
  children?: ReactNode;
}) {
  return (
    <div className="border-b border-black/5 py-1.5 last:border-b-0 dark:border-white/10">
      <div className="flex min-h-10 items-center justify-between gap-3">
        <span className="shrink-0 text-sm text-neutral-500 dark:text-neutral-400">{label}</span>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5 text-right text-[15px]">
          {isBlank(children) ? <span className="text-neutral-400">Empty</span> : children}
        </div>
      </div>
      {error && (
        <div className="pb-1 text-right">
          <FieldError>{error}</FieldError>
        </div>
      )}
    </div>
  );
}

/** The small uppercase heading over a block. */
export const BlockTitle = ({ children }: { children: ReactNode }) => (
  <h2 className="-mb-2 px-1 text-xs font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
    {children}
  </h2>
);

/**
 * After a Save that did not go through: moves to the first field marked `aria-invalid`, once the
 * errors have been drawn.
 */
export function focusFirstError(root: () => HTMLElement | null): void {
  requestAnimationFrame(() => {
    const field = root()?.querySelector<HTMLElement>('[aria-invalid="true"]');
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
  });
}
