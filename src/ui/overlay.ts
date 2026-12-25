/**
 * What lies over the page now. A closed select, menu or dialog can stay mounted while its exit
 * plays, so a plain query finds surfaces that are no longer on screen, and Esc, the page keys and
 * the swipes would stop working with nothing open.
 */

/** Surfaces over a tab: they turn the tab swipe and the tab keys off. */
const OVER_TAB = "[role=dialog], [role=alertdialog], [role=menu], [role=listbox]";

/** Surfaces over a record's page: they take Esc and the page keys themselves. */
const OVER_PAGE =
  "[role=alertdialog], [role=dialog]:not([data-record-page]), [role=menu], [role=listbox]";

const CLOSED = "[hidden], [data-closed], [data-ending-style], [inert]";

/** The part of an element this check reads, so it runs without a DOM in tests. */
export type Surface = {
  closest(selector: string): unknown;
  checkVisibility?: () => boolean;
};

/** Whether a mounted surface is open. `checkVisibility` is missing before Safari 17.4. */
export function isOpen(surface: Surface): boolean {
  if (surface.closest(CLOSED)) return false;
  return surface.checkVisibility?.() ?? true;
}

const anyOpen = (selector: string): boolean =>
  [...document.querySelectorAll(selector)].some((el) => isOpen(el));

/** A page, dialog, menu or list is over the tab. */
export const overTab = (): boolean => anyOpen(OVER_TAB);

/** A dialog, alert, menu or list is over the record's page. */
export const overPage = (): boolean => anyOpen(OVER_PAGE);

/** Inputs that take no text: a `GlassTabs` choice is a radio, and it keeps focus once chosen. */
const NO_TEXT = "[type=radio], [type=checkbox], [type=range], [type=button], [type=submit]";

/** Whether keys typed now go into a field. */
export function isTyping(el: Element | null): boolean {
  if (!el || el.matches(NO_TEXT)) return false;
  return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || (el as HTMLElement).isContentEditable;
}
