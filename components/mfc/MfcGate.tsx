"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ModuleUpsellNotice } from "@/components/business/ModuleUpsellNotice";
import { MfcHeader } from "@/components/mfc/parts";
import { MfcEmpty, MfcPage } from "@/components/mfc/ui";
import { MFC } from "@/lib/mfc/constants";
import { useMfcBindings, useMfcGate, useMounted } from "@/lib/mfc/hooks";

const TITLES: { prefix: string; title: string }[] = [
  { prefix: "/business/food-count/impact", title: "Food Tracking" },
  { prefix: "/business/food-count/records", title: "Recent records" },
];

/**
 * Frame for every Make Food Count page: farms never see it, a plan without it shows the upsell,
 * and the page waits for the first client render (the draft lives in localStorage).
 */
export function MfcGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const mounted = useMounted();
  const { locked, hidden, loading, canManage, user } = useMfcGate();
  useMfcBindings();

  const title = TITLES.find((entry) => pathname.startsWith(entry.prefix))?.title ?? "Make Food Count";
  const backHref = pathname === "/business/food-count" ? "/business/home" : undefined;

  let body: React.ReactNode;
  if (!mounted || !user || loading) {
    body = (
      <div className="flex flex-col gap-3" aria-busy>
        <div className="h-6 w-2/3 animate-pulse rounded-md" style={{ backgroundColor: "#EEE9F3" }} />
        <div className="h-24 animate-pulse rounded-[14px]" style={{ backgroundColor: "#F3EEF7" }} />
        <div className="h-24 animate-pulse rounded-[14px]" style={{ backgroundColor: "#F3EEF7" }} />
      </div>
    );
  } else if (hidden) {
    body = (
      <MfcEmpty
        icon="leaf-outline"
        title="Make Food Count isn't available"
        body="Make Food Count is for restaurant and hospitality businesses."
        action={
          <Link href="/business/home" className="font-saveful-semibold text-sm underline" style={{ color: MFC.purple }}>
            Back to Home
          </Link>
        }
      />
    );
  } else if (locked) {
    body = <ModuleUpsellNotice module="MFC" canManage={canManage} />;
  } else {
    body = children;
  }

  return (
    <div className="overflow-hidden rounded-2xl border shadow-[0_1px_2px_rgba(16,24,40,0.04)]" style={{ backgroundColor: MFC.page, borderColor: MFC.panelBorder }}>
      <MfcHeader title={title} showSite={mounted && !hidden && !locked} backHref={backHref} />
      <div className="px-4 pt-4 sm:px-6 sm:pt-6">
        <MfcPage wide={pathname.startsWith("/business/food-count/impact")}>{body}</MfcPage>
      </div>
    </div>
  );
}
