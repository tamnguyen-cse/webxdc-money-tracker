import { expect, it } from "vitest";

import { errorsOf, firstError } from "@/lib/errors";

it("keeps only the fields with a problem, in order", () => {
  const errors = errorsOf({ name: "", amount: "Too low.", date: "Pick a date." });
  expect(errors).toEqual({ amount: "Too low.", date: "Pick a date." });
  expect(firstError(errors)).toBe("Too low.");
  expect(firstError(errorsOf({ name: "" }))).toBe("");
});
