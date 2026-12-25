/**
 * Values that carry a colour: the pill, choosing one among a few, and choosing a value's colour.
 * The pill itself is the button: no glass capsule, ring or fill around it. A tick marks the
 * chosen one.
 */
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover";
import { type ReactNode, useState } from "react";

import { useBackScreen } from "@/ui/back";
import { type Colour, COLOURS, PILL } from "@/ui/colours";
import { InfoDialog } from "@/ui/dialogs";
import { CheckIcon } from "@/ui/icons";

/** A soft tinted pill: a level, a status, a category. */
export const Pill = ({ colour, children }: { colour: Colour; children: ReactNode }) => (
  <span
    className={`inline-flex h-6 max-w-full items-center gap-1 rounded-full px-2.5 text-xs font-semibold [&_svg]:size-3.5 ${PILL[colour]}`}
  >
    <span className="truncate">{children}</span>
  </span>
);

const Tick = ({ on }: { on: boolean }) => (
  <span className="grid size-4 shrink-0 place-items-center [&_svg]:size-4">
    {on && <CheckIcon />}
  </span>
);

const BARE =
  "flex min-h-11 cursor-pointer items-center rounded-xl outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-[#3291FF]";

export type Choice = { value: string; label: string; colour: Colour };

/**
 * One of up to about ten coloured values. The current pill opens the list of all of them over
 * itself. It is a plain panel, not the kit's popover: that one draws its button as a glass
 * capsule, the frame the pills do without. More values than that take `GlassSelect` with `search`.
 */
export function ChoicePopover({
  title,
  value,
  options,
  onChange,
}: {
  /** Names the choice: "Level". */
  title: string;
  value: string;
  options: readonly Choice[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  useBackScreen(open, () => setOpen(false));
  const current = options.find((o) => o.value === value);
  return (
    <Popover open={open} onOpenChange={(next) => setOpen(next)}>
      <PopoverTrigger
        aria-label={`${title}: ${current?.label ?? "none"}. Change`}
        className={`max-w-full ${BARE}`}
      >
        <Pill colour={current?.colour ?? "gray"}>{current?.label ?? "Choose"}</Pill>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={4}
        initialFocus="content"
        className="w-60 max-w-[calc(100vw-2rem)] rounded-3xl bg-white p-4 text-left text-neutral-900 shadow-xl ring-1 ring-black/5 outline-none transition-[opacity,scale] duration-150 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 motion-reduce:scale-100! dark:bg-neutral-800 dark:text-white dark:ring-white/10"
      >
        <PopoverTitle className="mb-1 text-base font-semibold tracking-tight">{title}</PopoverTitle>
        <div role="group" aria-label={title} className="flex max-h-72 flex-col overflow-y-auto">
          {options.map((o) => (
            <PopoverClose
              key={o.value}
              aria-pressed={o.value === value}
              onClick={() => onChange(o.value)}
              className={`shrink-0 justify-between gap-2 text-left ${BARE}`}
            >
              <Pill colour={o.colour}>{o.label}</Pill>
              <Tick on={o.value === value} />
            </PopoverClose>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * The colour of a value: whole rows of four pills, each reading "Color". The word is fixed, so the
 * picker looks the same whatever the value is called.
 */
export function ColourPicker({
  value,
  onChange,
}: {
  value: Colour;
  onChange: (colour: Colour) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Color" className="grid grid-cols-4">
      {COLOURS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={c === value}
          aria-label={c}
          title={c}
          onClick={() => onChange(c)}
          className={`justify-center gap-0.5 pl-4 ${BARE}`}
        >
          <Pill colour={c}>Color</Pill>
          <Tick on={c === value} />
        </button>
      ))}
    </div>
  );
}

/**
 * The pane of one value of an editable list in Settings: its colour, then Remove. Both apply at
 * once. `onRemove` asks first when records use the value (`ask`).
 */
export function ValueDialog({
  value,
  noun,
  note,
  onColour,
  onRemove,
  onClose,
}: {
  /** The value being edited; null while closed. */
  value: { name: string; colour: Colour } | null;
  /** What it is: "category". */
  noun: string;
  /** What Remove does to the records that use it. */
  note?: string;
  onColour: (colour: Colour) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  // The last value stays on the pane while it closes, so it does not blank.
  const [last, setLast] = useState(value);
  if (value && value !== last) setLast(value);
  const shown = value ?? last;
  return (
    <InfoDialog open={value !== null} title={shown?.name ?? ""} onClose={onClose}>
      {shown && <ColourPicker value={shown.colour} onChange={onColour} />}
      <button
        type="button"
        onClick={onRemove}
        className="h-11 rounded-2xl bg-current/5 text-[15px] font-medium text-red-600 dark:text-red-400"
      >
        Remove {noun}
      </button>
      {note && <p className="text-sm opacity-60">{note}</p>}
    </InfoDialog>
  );
}
