import { notFound } from "next/navigation";
import { PortalShell } from "@/components/layout/PortalShell";
import { DeskFrame } from "@/components/savers/deskKit";
import { SitesModulesScreen } from "@/components/savers/SitesModulesScreen";
import { SAVERS_ENABLED } from "@/lib/saversFlag";
import { SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";

/** D07 Sites & modules (PF3): enterprise module switches, linked from Sites. Absent while both Savers and Sell More are off. */
export default function SitesModulesPage() {
  if (!SAVERS_ENABLED && !SELL_MORE_ENABLED) notFound();
  return (
    <PortalShell>
      <DeskFrame>
        <SitesModulesScreen />
      </DeskFrame>
    </PortalShell>
  );
}
