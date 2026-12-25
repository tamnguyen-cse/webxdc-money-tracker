import { describe, expect, it } from "vitest";

import { blockedText, removalChoices } from "@/components/remove";

describe("what the delete alert offers", () => {
  it("offers both while nothing stands in the way", () => {
    expect(removalChoices({ archived: false })).toEqual({ canDelete: true, canArchive: true });
  });

  it("offers an archived record only Delete", () => {
    expect(removalChoices({ archived: true })).toEqual({ canDelete: true, canArchive: false });
  });

  it("offers one that has transactions only Archive", () => {
    expect(removalChoices({ archived: false, deleteProblem: "Used." })).toEqual({
      canDelete: false,
      canArchive: true,
    });
  });

  it("gives each reason once when neither can be done", () => {
    const both = { archived: false, deleteProblem: "Used.", archiveProblem: "Not empty." };
    expect(removalChoices(both)).toEqual({ canDelete: false, canArchive: false });
    expect(blockedText(both)).toBe("Used. Not empty.");
    expect(blockedText({ ...both, archiveProblem: "Used." })).toBe("Used.");
  });
});
