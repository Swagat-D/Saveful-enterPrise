import { notFound } from "next/navigation";
import { PortalShell } from "@/components/layout/PortalShell";
import { DeskFrame } from "@/components/savers/deskKit";
import { SitesModulesScreen } from "@/components/savers/SitesModulesScreen";
import { SAVERS_ENABLED } from "@/lib/saversFlag";

/** D07 Sites & modules (PF3): enterprise module switches, linked from Sites. Absent while the Savers flag is off. */
export default function SitesModulesPage() {
  if (!SAVERS_ENABLED) notFound();
  return (
    <PortalShell>
      <DeskFrame>
        <SitesModulesScreen />
      </DeskFrame>
    </PortalShell>
  );
}
