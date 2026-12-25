import { describe, expect, it } from "vitest";

import { summaryLine } from "@/components/finances-view";

describe("summaryLine", () => {
  const none = { count: 0, archived: 0, missing: 0 };

  it("says what the tab is for while it is empty", () => {
    expect(summaryLine("assets", true, none)).toBe("What you lend, owe, invest in and own");
  });

  it("counts the section, with what had no rate", () => {
    expect(summaryLine("loans", false, { count: 1, archived: 2, missing: 1 })).toBe(
      "1 loan · 2 archived · 1 left out (no exchange rate yet)",
    );
    expect(summaryLine("assets", false, { count: 3, archived: 1, missing: 2 })).toBe(
      "3 assets · 2 prices have no rate · 1 archived",
    );
    expect(summaryLine("assets", false, { count: 1, archived: 0, missing: 1 })).toBe(
      "1 asset · 1 price has no rate",
    );
  });
});
