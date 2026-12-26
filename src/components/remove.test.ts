import { describe, expect, it } from "vitest";

import { blockedText, removalChoices, removalDetail } from "@/components/remove";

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

  it("says why one that can be deleted cannot be archived", () => {
    const own = { archived: false, detail: "Its assets stay." };
    expect(removalDetail({ ...own, archiveProblem: "It holds 1 thing." })).toBe(
      "Its assets stay. It can’t be archived yet: it holds 1 thing.",
    );
    expect(removalDetail(own)).toBe("Its assets stay.");
    expect(removalDetail({ archived: true, archiveProblem: "It holds 1 thing." })).toBe("");
  });

  it("gives each reason once when neither can be done", () => {
    const both = { archived: false, deleteProblem: "Used.", archiveProblem: "Not empty." };
    expect(removalChoices(both)).toEqual({ canDelete: false, canArchive: false });
    expect(blockedText(both)).toBe("Used. Not empty.");
    expect(blockedText({ ...both, archiveProblem: "Used." })).toBe("Used.");
  });
});
