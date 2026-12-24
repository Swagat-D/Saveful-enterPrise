import { notFound } from "next/navigation";
import { SaversBusinessLayout } from "@/components/savers/SaversBusinessLayout";
import { SAVERS_ENABLED } from "@/lib/saversFlag";

/**
 * Every /business/savers page (and /site/savers, which re-exports this layout). With NEXT_PUBLIC_SAVERS_ENABLED off
 * the server answers 404 before any Savers code runs, so a portal deployed without Savers has no Savers pages at all.
 */
export default function BusinessSaversLayout({ children }: { children: React.ReactNode }) {
  if (!SAVERS_ENABLED) notFound();
  return <SaversBusinessLayout>{children}</SaversBusinessLayout>;
}
