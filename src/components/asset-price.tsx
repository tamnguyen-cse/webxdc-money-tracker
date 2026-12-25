import { useState } from "react";

import { Problem, SaveFooter } from "@/components/asset-editor";
import { CrossField } from "@/components/cross-field";
import { Sheet } from "@/components/sheet";
import { Hint, Row, Rows, fieldClass } from "@/components/ui";
import { assetById } from "@/lib/assets";
import { type Account, type AppState, today } from "@/lib/model";
import { type Cur, calcInvalid, readCalc, roundCur } from "@/lib/money";
import { type Ctx, type Nav, fromPage, useLatest } from "@/lib/nav";

type PriceDraft = { text: string; date: string };

/* The date is today even over an older price: a price typed now is today's. */
const priceDraft = (a: Account | undefined): PriceDraft => ({
  text: a?.market ? String(a.market.price) : "",
  date: today(),
});

/** "" or why the price cannot be saved; an empty one removes it, so it needs no date. */
export function priceProblem(d: PriceDraft, cur: Cur, asOf: string): string {
  if (!d.text.trim()) return "";
  if (calcInvalid(d.text)) return "The amount can't be worked out — fix the formula.";
  if (!(roundCur(readCalc(d.text).n, cur) > 0)) return "Enter a price above zero.";
  if (!d.date) return "Pick a date.";
  return d.date > asOf ? "Pick a date up to today." : "";
}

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
  const problem = a ? priceProblem(draft, a.currency, today()) : "";
  const dirty = JSON.stringify(draft) !== JSON.stringify(opened);

  const save = () => {
    setTried(true);
    if (!a) return;
    if (problem) throw new Error(problem);
    const removes = !draft.text.trim();
    if (removes && !a.market) return;
    ctx.change((s) => setMarket(s, a.id, draft));
    ctx.notify(removes ? "Price removed" : "Price saved");
  };

  return (
    <Sheet
      open={open && !!a}
      title="Market Price"
      dirty={dirty}
      onClose={() =>
        ctx.go(fromPage(a ? { kind: "asset", id: a.id } : null, { account: value?.account }))
      }
      footer={<SaveFooter save={save} />}
    >
      {a && (
        <Rows>
          <CrossField
            label="Price"
            cur={a.currency}
            value={draft.text}
            onChange={(text) => setDraft((d) => ({ ...d, text }))}
          />
          <Row label="Date">
            <input
              type="date"
              aria-label="Date"
              value={draft.date}
              onChange={(event) => setDraft((d) => ({ ...d, date: event.target.value }))}
              className={fieldClass}
            />
          </Row>
        </Rows>
      )}
      <Hint>Only used for an estimate. It never changes a balance or a total.</Hint>
      {a?.market && <Hint>Leave it empty to remove the price.</Hint>}
      {tried && problem && <Problem text={problem} />}
    </Sheet>
  );
}
