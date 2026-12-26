import { MoveList } from "@/components/move-list";
import { Hint } from "@/components/ui";
import { type Ctx, type Nav, carried, ledgerOpen } from "@/lib/nav";
import { RecordPage } from "@/ui";

/** All transactions: every wallet and fund's, opened from Summary. */
export function LedgerView({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  if (!ledgerOpen(nav)) return null;
  return (
    <RecordPage crumb="Summary" title="All transactions" onClose={() => ctx.go(null)}>
      <MoveList ctx={carried(ctx, { ledger: true })} />
      <Hint>
        Only money that moved through a wallet or fund is listed. Loan entries not from an account,
        assets already owned, charges and losses are on their own pages.
      </Hint>
    </RecordPage>
  );
}
