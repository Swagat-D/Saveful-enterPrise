"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ModuleUpsellNotice } from "@/components/business/ModuleUpsellNotice";
import { MfcHeader } from "@/components/mfc/parts";
import { MfcEmpty, MfcPage } from "@/components/mfc/ui";
import { MFC } from "@/lib/mfc/constants";
import { useMfcBindings, useMfcGate, useMounted } from "@/lib/mfc/hooks";
import { asBusinessPath, bizPath } from "@/lib/businessPaths";

const TITLES: { prefix: string; title: string }[] = [
  { prefix: "/business/food-count/impact", title: "Food Tracking" },
  { prefix: "/business/food-count/records", title: "Recent records" },
];

/**
 * Frame for every Make Food Count page: farms never see it, a plan without it shows the upsell,
 * and the page waits for the first client render (the draft lives in localStorage).
 */
export function MfcGate({ children }: { children: React.ReactNode }) {
  // Paths are compared in their Business form, so /site/food-count reads the same.
  const pathname = asBusinessPath(usePathname() ?? "");
  const mounted = useMounted();
  const { locked, hidden, loading, canManage, user } = useMfcGate();
  useMfcBindings();

  const title = TITLES.find((entry) => pathname.startsWith(entry.prefix))?.title ?? "Make Food Count";
  const topLevel = pathname === "/business/food-count";

  let body: React.ReactNode;
  if (!mounted || !user || loading) {
    body = (
      <div className="flex flex-col gap-3" aria-busy>
        <div className="h-6 w-2/3 animate-pulse rounded-md bg-[#F1F0EB]" />
        <div className="h-24 animate-pulse rounded-2xl bg-[#F6F5F1]" />
        <div className="h-24 animate-pulse rounded-2xl bg-[#F6F5F1]" />
      </div>
    );
  } else if (hidden) {
    body = (
      <MfcEmpty
        icon="leaf-outline"
        title="Make Food Count isn't available"
        body="Make Food Count is for restaurant and hospitality businesses."
        action={
          <Link href={bizPath("/business/home")} className="font-saveful-semibold text-sm underline" style={{ color: MFC.purple }}>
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
    <div className="min-h-full bg-[#F7F6F2] px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <div className="mx-auto w-full max-w-[1200px]">
      <div className="flex w-full flex-col gap-5">
        <MfcHeader title={title} showSite={mounted && !hidden && !locked} showBack={!topLevel} />
        <div
          className="w-full overflow-clip rounded-2xl border shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
          style={{ backgroundColor: MFC.page, borderColor: MFC.panelBorder }}
        >
          <div className="px-4 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pt-7">
            <MfcPage>{body}</MfcPage>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
