import { describe, expect, it } from "vitest";

import { NEVER, editErrors, repeatErrors, repeatHint } from "@/components/repeat-fields";
import { repeat } from "@/lib/fixtures";

const DAY = "2026-12-26";
const monthly = { every: "month", end: "", varies: false } as const;

describe("the end date", () => {
  it("may be left out, and cannot come before the next date", () => {
    expect(repeatErrors(NEVER, "2027-01-26")).toEqual({});
    expect(repeatErrors(monthly, "2027-01-26")).toEqual({});
    expect(repeatErrors({ ...monthly, end: "2027-01-26" }, "2027-01-26")).toEqual({});
    expect(repeatErrors({ ...monthly, end: "2027-01-25" }, "2027-01-26")).toEqual({
      end: "Pick a date from 2027-01-26 on, when it is next due.",
    });
  });
});

it("lets one that has ended be corrected, but not given another end before its next date", () => {
  const over = repeat({ id: "r", end: "2026-12-15" });
  const plan = { every: "month", end: "2026-12-15", varies: false } as const;
  expect(editErrors(over, plan, over.next)).toEqual({});
  expect(editErrors(over, { ...plan, end: "2026-12-20" }, over.next)).toHaveProperty("end");
  expect(editErrors(over, { ...plan, end: "" }, over.next)).toEqual({});
});

describe("what the form says will happen", () => {
  it("names the next date, and who adds it", () => {
    expect(repeatHint(monthly, DAY, DAY)).toBe(
      "Next on 26 Jan 2027. It is added when you open the app.",
    );
    expect(repeatHint({ ...monthly, varies: true }, DAY, DAY)).toBe(
      "Next on 26 Jan 2027. You are asked for the amount in Daily.",
    );
  });

  it("says that one dated ahead is not added yet", () => {
    expect(repeatHint(monthly, "2027-01-05", DAY)).toBe(
      "Not added yet: the first one is on 05 Jan 2027. It is added when you open the app.",
    );
  });

  it("says nothing without a date or a choice", () => {
    expect([repeatHint(NEVER, DAY, DAY), repeatHint(monthly, "", DAY)]).toEqual(["", ""]);
  });
});
