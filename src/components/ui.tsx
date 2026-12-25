import type { ReactNode } from "react";

import {
  type Colour,
  BlockTitle,
  CloseIcon,
  ColourPicker,
  FIELD,
  FieldError,
  GlassButton,
  GlassSelect,
  GlassTabs,
  Row,
} from "@/ui";

/* The app's own plain blocks and field rows, over the shared ones in "@/ui". */

/** A solid fill of each colour: a chart's bar, the dot by an account's name. */
export const SWATCH: Record<Colour, string> = {
  gray: "bg-neutral-400",
  brown: "bg-amber-800 dark:bg-amber-700",
  orange: "bg-orange-500",
  yellow: "bg-yellow-500",
  lime: "bg-lime-500",
  green: "bg-green-500",
  cyan: "bg-cyan-500",
  blue: "bg-blue-500",
  indigo: "bg-indigo-500",
  purple: "bg-purple-500",
  pink: "bg-pink-500",
  red: "bg-red-500",
};

/** The colour of an account or asset beside its name. */
export const Dot = ({ colour }: { colour: Colour }) => (
  <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${SWATCH[colour]}`} />
);

/* White on a page, a soft fill in a dialog's glass, as the shared `Rows`. */
const SURFACE =
  "rounded-2xl bg-current/5 not-in-data-glass-skip:bg-white dark:not-in-data-glass-skip:bg-neutral-900";

export function Panel({ children }: { children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm dark:bg-neutral-900">{children}</section>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-2 px-1 text-xs font-semibold tracking-wide text-neutral-500 uppercase">
      {children}
    </h2>
  );
}

export function Hint({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  return (
    <p
      className={`px-1 text-sm ${warn ? "text-orange-600 dark:text-orange-400" : "text-neutral-500 dark:text-neutral-400"}`}
    >
      {children}
    </p>
  );
}

export function Banner({ children }: { children: ReactNode }) {
  return <div className={`${SURFACE} p-3 text-sm`}>{children}</div>;
}

/** A record's own frequent action, full width under its first panel. */
export function MainButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <GlassButton
      size="lg"
      material="tinted"
      className="w-full bg-[#0088ff] text-white"
      onClick={onClick}
    >
      {children}
    </GlassButton>
  );
}

/** A record's notes at the end of its page. */
export function NotesBlock({ text }: { text: string }) {
  if (!text) return null;
  return (
    <>
      <BlockTitle>Notes</BlockTitle>
      <p className="px-1 text-[15px] break-words whitespace-pre-line">{text}</p>
    </>
  );
}

/** The notes at the end of a form. */
export function NotesField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <>
      <BlockTitle>Notes</BlockTitle>
      <textarea
        aria-label="Notes"
        rows={3}
        placeholder="Add notes…"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${SURFACE} w-full p-4 outline-none placeholder:text-current/50 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[#3291FF]`}
      />
    </>
  );
}

/**
 * What stops Save and belongs to no single field. It is marked `aria-invalid`, so a Save that does
 * not go through moves to it.
 */
export function FormError({ text }: { text: string | undefined }) {
  if (!text) return null;
  return (
    <div role="group" tabIndex={-1} aria-invalid="true" className="px-1 outline-none">
      <FieldError>{text}</FieldError>
    </div>
  );
}

/** A labelled line of text in a form. */
export function TextRow({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  error?: string | undefined;
}) {
  return (
    <Row label={label} error={error}>
      <input
        type="text"
        aria-label={label}
        aria-invalid={error ? true : undefined}
        placeholder={placeholder}
        maxLength={maxLength}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`w-52 max-w-full text-right ${FIELD}`}
      />
    </Row>
  );
}

export function DateRow({
  label = "Date",
  value,
  onChange,
  min,
  error,
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  error?: string | undefined;
}) {
  return (
    <Row label={label} error={error}>
      <input
        type="date"
        aria-label={label}
        aria-invalid={error ? true : undefined}
        min={min}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`w-44 ${FIELD}`}
      />
    </Row>
  );
}

export type Option = { value: string; label: string; group?: string };

/* The kit's select reads "" as nothing chosen, and here it is a choice ("None"). */
const EMPTY = "~";

/** One value of a list that is long or holds records; `search` names what the list holds. */
export function SelectRow({
  label,
  value,
  onChange,
  options,
  search,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly Option[];
  /** "Search accounts…": always for records, else from ten options. */
  search?: string;
  error?: string | undefined;
}) {
  return (
    <Row label={label} error={error}>
      <div
        role="group"
        aria-label={label}
        tabIndex={error ? -1 : undefined}
        aria-invalid={error ? true : undefined}
        className={`w-52 max-w-full rounded-full text-left outline-none aria-invalid:outline-2 aria-invalid:outline-solid aria-invalid:outline-red-500`}
      >
        <GlassSelect
          label={<span className="sr-only">{label}</span>}
          value={value || EMPTY}
          onValueChange={(v) => v !== null && onChange(v === EMPTY ? "" : v)}
          options={options.map((o) => ({ ...o, value: o.value || EMPTY }))}
          search={search}
          className="w-full !gap-0"
        />
      </div>
    </Row>
  );
}

/** One of two to four words, side by side; the label is over them, as they take the full width. */
export function TabsRow<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
}) {
  return (
    <div className="flex flex-col gap-2 border-b border-black/5 py-2.5 last:border-b-0 dark:border-white/10">
      <span className="text-sm text-neutral-500 dark:text-neutral-400">{label}</span>
      <GlassTabs
        aria-label={label}
        value={value}
        onValueChange={onChange}
        options={options}
        className="w-full [&>[role=radio]]:flex-1 [&>[role=radio]]:px-2"
      />
    </div>
  );
}

/** The colour of a record, in its editor. */
export function ColourField({
  value,
  onChange,
}: {
  value: Colour;
  onChange: (colour: Colour) => void;
}) {
  return (
    <>
      <BlockTitle>Color</BlockTitle>
      <div className={`${SURFACE} p-2`}>
        <ColourPicker value={value} onChange={onChange} />
      </div>
    </>
  );
}

/** One line of a record's history or expenses. */
export type EntryItem = {
  key: string;
  title: string;
  detail: string;
  amount: string;
  /** Left out where it can no longer be changed. */
  onOpen?: (() => void) | undefined;
  onDelete?: (() => void) | undefined;
};

/** A record's own entries, in one panel: a tap opens one's form, ✕ asks to delete it. */
export function EntryList({ items }: { items: readonly EntryItem[] }) {
  return (
    <ul className={`flex flex-col overflow-hidden ${SURFACE}`}>
      {items.map((e) => (
        <li
          key={e.key}
          className="flex items-center border-b border-black/5 last:border-b-0 dark:border-white/10"
        >
          <button
            type="button"
            disabled={!e.onOpen}
            onClick={e.onOpen}
            className={`flex min-h-11 min-w-0 flex-1 items-start justify-between gap-3 py-2.5 pl-4 text-left outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-[#3291FF] ${e.onDelete ? "pr-3" : "pr-4"}`}
          >
            <span className="min-w-0">
              <span className="block truncate font-medium">{e.title}</span>
              <span className="block text-sm text-neutral-500 dark:text-neutral-400">
                {e.detail}
              </span>
            </span>
            <span className="shrink-0 tabular-nums">{e.amount}</span>
          </button>
          {e.onDelete && <RemoveButton label={`Delete ${e.title}`} onClick={e.onDelete} />}
        </li>
      ))}
    </ul>
  );
}

/** The ✕ at the end of a line. */
export function RemoveButton({
  label,
  disabled = false,
  onClick,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-neutral-400 outline-none hover:bg-black/5 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[#3291FF] disabled:pointer-events-none disabled:opacity-30 dark:hover:bg-white/10 [&_svg]:size-4"
    >
      <CloseIcon />
    </button>
  );
}
