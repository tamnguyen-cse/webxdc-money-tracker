import { useState } from "react";

import { CrossField } from "@/components/cross-field";
import { DateRow, Hint } from "@/components/ui";
import { assetById } from "@/lib/assets";
import { type Errors, errorsOf, firstError } from "@/lib/errors";
import { type Account, type AppState, today } from "@/lib/model";
import { type Cur, calcInvalid, readCalc, roundCur } from "@/lib/money";
import { type Ctx, type Nav, accountUnder, fromPage, useLatest } from "@/lib/nav";
import { FormDialog, Rows } from "@/ui";

type PriceDraft = { text: string; date: string };

/* The date is today even over an older price: a price typed now is today's. */
const priceDraft = (a: Account | undefined): PriceDraft => ({
  text: a?.market ? String(a.market.price) : "",
  date: today(),
});

function textProblem(text: string, cur: Cur): string {
  if (calcInvalid(text)) return "The amount can't be worked out — fix the formula.";
  return roundCur(readCalc(text).n, cur) > 0 ? "" : "Enter a price above zero.";
}

function dateProblem(date: string, asOf: string): string {
  if (!date) return "Pick a date.";
  return date > asOf ? "Pick a date up to today." : "";
}

/** What stops Save, by field; an empty price removes it, so it needs no date. */
export function priceErrors(d: PriceDraft, cur: Cur, asOf: string): Errors<"text" | "date"> {
  if (!d.text.trim()) return {};
  return errorsOf({ text: textProblem(d.text, cur), date: dateProblem(d.date, asOf) });
}

export const priceProblem = (d: PriceDraft, cur: Cur, asOf: string): string =>
  firstError(priceErrors(d, cur, asOf));

/** Replaces the asset's market price with a draft that has no problem, or removes it. */
export function setMarket(s: AppState, id: string, d: PriceDraft): void {
  const a = assetById(s, id);
  if (!a) return;
  if (d.text.trim()) a.market = { price: roundCur(readCalc(d.text).n, a.currency), date: d.date };
  else delete a.market;
  a.updated = today();
}

/** The pane for an asset's latest market price. */
export function AssetPricePane({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "asset-price" ? n : null));
  const a = assetById(ctx.data, value?.id);
  const [forNav, setForNav] = useState(value);
  // the draft as opened: a price synced meanwhile must not make an untouched one dirty
  const [opened, setOpened] = useState(() => priceDraft(a));
  const [draft, setDraft] = useState(opened);
  const [tried, setTried] = useState(false);
  if (value !== forNav) {
    setForNav(value);
    const next = priceDraft(a);
    setOpened(next);
    setDraft(next);
    setTried(false);
  }
  const errors = a ? priceErrors(draft, a.currency, today()) : {};
  const shown = tried ? errors : {};
  const dirty = JSON.stringify(draft) !== JSON.stringify(opened);
  const leave = () => ctx.go(fromPage(a ? { kind: "asset", id: a.id } : null, accountUnder(value)));

  const save = () => {
    setTried(true);
    if (!a || firstError(errors)) return;
    const removes = !draft.text.trim();
    if (!removes || a.market) {
      ctx.change((s) => setMarket(s, a.id, draft));
      ctx.notify(removes ? "Price removed" : "Price saved");
    }
    leave();
  };

  return (
    <FormDialog open={open && !!a} title="Market price" dirty={dirty} onSave={save} onClose={leave}>
      {a && (
        <Rows>
          <CrossField
            label="Price"
            cur={a.currency}
            value={draft.text}
            error={shown.text}
            onChange={(text) => setDraft((d) => ({ ...d, text }))}
          />
          <DateRow
            value={draft.date}
            onChange={(date) => setDraft((d) => ({ ...d, date }))}
            error={shown.date}
          />
        </Rows>
      )}
      <Hint>Only used for an estimate. It never changes a balance or a total.</Hint>
      {a?.market && <Hint>Leave it empty to remove the price.</Hint>}
    </FormDialog>
  );
}
