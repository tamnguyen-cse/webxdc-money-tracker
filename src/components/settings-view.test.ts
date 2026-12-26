import { describe, expect, it } from "vitest";

import { usedBy } from "@/components/settings-view";
import { expense, group, move, repeat, state } from "@/lib/fixtures";

describe("usedBy", () => {
  it("counts a move by its category or its parts, once", () => {
    const s = state({
      moves: [
        move({ id: "plain", category: "Fun" }),
        move({
          id: "parts",
          parts: [
            { category: "Fun", amount: 1 },
            { category: "Fun", amount: 2 },
          ],
        }),
        move({ id: "both", category: "Fun", parts: [{ category: "Fun", amount: 1 }] }),
        move({ id: "other", parts: [{ category: "Transport", amount: 1 }] }),
      ],
    });
    expect(usedBy(s, "Fun")).toBe(3);
  });

  it("adds split expenses in the category", () => {
    const s = state({ groups: [group({ expenses: [expense({ id: "e", category: "Fun" })] })] });
    expect(usedBy(s, "Fun")).toBe(1);
  });

  it("adds repeating items in the category", () => {
    expect(usedBy(state({ repeats: [repeat({ id: "r", category: "Fun" })] }), "Fun")).toBe(1);
  });
});
