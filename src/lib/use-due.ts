import { useCallback, useEffect, useState } from "react";

import { type AppState, today } from "@/lib/model";
import { addToNotice, clearNotice, readNotice } from "@/lib/notice";
import { addDue, hasDue } from "@/lib/repeats";

/** Today, read again each time the app comes back to the screen. */
function useDay(): string {
  const [day, setDay] = useState(() => today());
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "visible") setDay(today());
    };
    document.addEventListener("visibilitychange", look);
    addEventListener("focus", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      removeEventListener("focus", look);
    };
  }, []);
  return day;
}

type AppData = {
  data: AppState;
  /** Why the stored data could not be read: what is in memory is not the user's then. */
  error: string | null;
  change: (edit: (draft: AppState) => void) => void;
};

/**
 * Adds the repeating transactions that are due, when the app opens, on a later day, and whenever a
 * change makes one due. Gives the ids to tell the user about, and what OK does.
 */
export function useDue({ data, error, change }: AppData) {
  const day = useDay();
  const [added, setAdded] = useState(readNotice);
  useEffect(() => {
    if (error || !hasDue(data, day)) return;
    const ids = addDue(structuredClone(data), day);
    change((s) => {
      addDue(s, day);
    });
    // oxlint-disable-next-line react/set-state-in-effect -- follows the clock, and once added nothing is due, so it runs once
    if (ids.length) setAdded(addToNotice(ids));
  }, [data, error, change, day]);
  const dismissAdded = useCallback(() => {
    clearNotice();
    setAdded([]);
  }, []);
  return { added, dismissAdded };
}
