/**
 * The kit's select, filled wherever it lies over something: on a full-screen page or in a dialog.
 */
import {
  GlassSelect as KitSelect,
  type GlassSelectProps,
} from "@/components/liquid-glass/glass-select";

/** What covers a tab: `RecordPage` and `EditorPage`, and a dialog's pane. */
const COVERS = "[data-record-page], [data-glass-skip]";

/* The kit's select has no prop for its trigger, so the attribute is set on the element. */
function fillTrigger(el: HTMLDivElement | null): void {
  if (!el?.closest(COVERS)) return;
  el.querySelector("[data-glass-host]")?.setAttribute("data-glass-fill", "");
}

/* `TINTED_FILL`'s backgrounds, written out for the trigger inside. */
const FILLED = "[&_[data-glass-fill]]:!bg-white dark:[&_[data-glass-fill]]:!bg-neutral-800";

/**
 * One value of a list. On a tab it is clear glass. On a page or in a dialog its trigger and list
 * are filled: clear, it kept a picture of what lies behind them, as the kit takes one while a page
 * is still fading in and never draws a dialog's pane into it.
 */
export function GlassSelect(props: GlassSelectProps) {
  return (
    <div ref={fillTrigger} className={`contents ${FILLED}`}>
      <KitSelect {...props} />
    </div>
  );
}
