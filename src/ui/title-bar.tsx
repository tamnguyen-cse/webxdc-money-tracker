import type { ReactNode } from "react";

/**
 * The row of Snaptic's minimal bar, for the app's own title and actions. The messenger floats
 * Close (or Back) on the left and its ⋯ menu on the right of that row, so 64 px stay clear at
 * each end: room for a crumb and two buttons, never a third control such as a timer. Content
 * under the bar starts at `env(safe-area-inset-top) + 20px`. Use it only while `useGlassBar()`
 * is true.
 *
 * Two backs, by what lies under the row:
 * - `soft` (the main tabs, as money-tracker's): the page fades and blurs out softly behind the
 *   row, with no band or edge.
 * - solid (default; full-screen pages and editors): the page's own colour is solid behind the
 *   row and 16 px below it, then fades. Glass in the row pictures what lies behind and around
 *   it, and a page's Save and Edit must never show the page scrolling under them: through a
 *   see-through fade, or just below the row where a button's glass still reaches, page text was
 *   bent into their rims.
 */
export function TitleBar({ soft = false, children }: { soft?: boolean; children: ReactNode }) {
  return (
    <header
      className={`pointer-events-none fixed inset-x-0 top-0 z-20 ${
        soft ? "h-[calc(env(safe-area-inset-top)+20px)]" : "h-[calc(env(safe-area-inset-top)+36px)]"
      }`}
    >
      {soft ? (
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-b from-neutral-100 via-neutral-100/75 to-transparent backdrop-blur-md [mask-image:linear-gradient(to_bottom,black_60%,transparent)] dark:from-neutral-950 dark:via-neutral-950/75"
        />
      ) : (
        <>
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 h-[calc(env(safe-area-inset-top)+16px)] bg-neutral-100 dark:bg-neutral-950"
          />
          <div
            aria-hidden
            className="absolute inset-x-0 top-[calc(env(safe-area-inset-top)+16px)] h-5 bg-gradient-to-b from-neutral-100 to-transparent backdrop-blur-md [mask-image:linear-gradient(to_bottom,black,transparent)] dark:from-neutral-950"
          />
        </>
      )}
      <div className="pointer-events-auto absolute inset-x-0 top-[calc(env(safe-area-inset-top)-44px)] flex h-11 items-center gap-2 px-16">
        {children}
      </div>
    </header>
  );
}
