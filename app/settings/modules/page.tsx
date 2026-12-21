import { notFound } from "next/navigation";
import { PortalShell } from "@/components/layout/PortalShell";
import { SitesModulesScreen } from "@/components/savers/SitesModulesScreen";
import { PortalPageShell } from "@/components/ui/Portal";
import { SAVERS_ENABLED } from "@/lib/saversFlag";

/** D07 Sites & modules (PF3): enterprise module switches, linked from Sites. Absent while the Savers flag is off. */
export default function SitesModulesPage() {
  if (!SAVERS_ENABLED) notFound();
  return (
    <PortalShell>
      <PortalPageShell className="!space-y-3 sm:!space-y-3">
        <SitesModulesScreen />
      </PortalPageShell>
    </PortalShell>
  );
}
