import { useCallback, useState } from "react";

import { type AppState, loadState, parseState, saveState } from "@/lib/model";

declare global {
  interface Window {
    /** data/seed.js: the starting data of a fresh install, loaded before the app. */
    MT_SEED?: unknown;
  }
}

type Loaded = { data: AppState; error: string | null };

function readStored(): Loaded {
  try {
    return { data: loadState(localStorage, window.MT_SEED), error: null };
  } catch (error) {
    // Show what went wrong and never overwrite data this version cannot read.
    console.error(error);
    return {
      data: parseState({ accounts: [], moves: [] }),
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * The app's data and one way to change it: `change` hands a copy to edit in place, and every
 * change is saved at once. While the stored data could not be read, changes stay in memory
 * only, so the stored copy is never lost.
 */
export function useAppData() {
  const [{ data, error }, setLoaded] = useState(readStored);

  const change = useCallback((edit: (draft: AppState) => void) => {
    setLoaded((current) => {
      const draft = structuredClone(current.data);
      edit(draft);
      if (!current.error) saveState(localStorage, draft);
      return { data: draft, error: current.error };
    });
  }, []);

  return { data, error, change };
}
