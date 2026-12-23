import { AccountRow } from "@/components/account-row";
import { WalletIcon } from "@/components/icons";
import type { Ctx } from "@/lib/nav";
import { TabHero } from "@/ui";

/** The Daily tab. Only its heading and the accounts strip so far. */
export function DailyView({ ctx }: { ctx: Ctx }) {
  return (
    <>
      <TabHero
        tone="indigo"
        icon={<WalletIcon />}
        title="Daily"
        summary="Currents and funds"
        kicker="This month"
        stats={[]}
      >
        {null}
      </TabHero>
      <AccountRow ctx={ctx} shelf={false} />
    </>
  );
}
