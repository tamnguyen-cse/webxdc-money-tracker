import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { NOTICE_KEY, addToNotice, clearNotice, readNotice } from "@/lib/notice";
import { APP_KEYS } from "@/lib/storage";

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => kept.set(k, v),
    removeItem: (k: string) => kept.delete(k),
  });
});
afterEach(() => void vi.unstubAllGlobals());

it("keeps what was added until it is cleared, each once", () => {
  expect(readNotice()).toEqual([]);
  expect(addToNotice(["a", "b"])).toEqual(["a", "b"]);
  expect(addToNotice(["b", "c"])).toEqual(["a", "b", "c"]);
  expect(readNotice()).toEqual(["a", "b", "c"]);
  clearNotice();
  expect(readNotice()).toEqual([]);
});

it("reads a damaged notice as none", () => {
  for (const bad of ["{", "5", '{"a":1}']) {
    kept.set(NOTICE_KEY, bad);
    expect(readNotice()).toEqual([]);
  }
  kept.set(NOTICE_KEY, '["a",5]');
  expect(readNotice()).toEqual(["a"]);
});

it("goes with everything else on Erase", () => {
  expect(APP_KEYS).toContain(NOTICE_KEY);
});
