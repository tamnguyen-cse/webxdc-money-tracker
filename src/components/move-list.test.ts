import { expect, it } from "vitest";

import { totalsLine } from "@/components/move-list";
import { account, move, state } from "@/lib/fixtures";
import { NO_FILTER } from "@/lib/ledger";

const s = state({
  accounts: [account({ id: "bank" }), account({ id: "usd", currency: "USD" })],
  moves: [
    move({ id: "out", from: "usd", amount: 5 }),
    move({ id: "in", kind: "income", to: "usd", amount: 20 }),
  ],
});

it("totals an account's list in its own currency, without a rate", () => {
  expect(totalsLine(s, { ...NO_FILTER, account: "usd" }, 2, "USD", null)).toBe(
    "2 transactions shown · in $20.00 · out $5.00",
  );
});

it("says what it left out in the main currency", () => {
  expect(totalsLine(s, NO_FILTER, 2, "EUR", null)).toContain("2 transactions left out");
});
