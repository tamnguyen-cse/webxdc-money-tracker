import { describe, expect, it } from "vitest";

import { NEVER, repeatErrors, repeatHint } from "@/components/repeat-fields";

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
