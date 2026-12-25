"use client";

import { ArrowRight } from "lucide-react";
import { HomeKpis, HomeListings, useHomeOverview } from "@/components/business/HomeOverview";
import { Card, Notice } from "@/components/business/kit";
import { PortalPageHeader, PortalPageShell } from "@/components/ui/Portal";
import { Button } from "@/components/ui/button";
import { ConsolidatedHomeCard, ConsolidatedInvitationsCard } from "@/components/consolidated/HomeCards";
import { MakeFoodCountCard } from "@/components/mfc/parts";
import { SellMoreHomeCard } from "@/components/sell-more/SellMoreHomeCard";
import { useBusinessSession } from "@/lib/businessAuth";
import { useEntitlements } from "@/lib/businessBilling";
import { statusLabel } from "@/lib/businessTypes";
import { bizPath } from "@/lib/businessPaths";

function greetingForNow() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function BusinessHomeSingle() {
  const user = useBusinessSession();
  const { entitlements } = useEntitlements();
  const overview = useHomeOverview();

  if (!user) return null;

  const firstName = user.firstName || user.name.split(" ")[0];
  const isFarm = user.role === "farm_business";
  const needsPlan = Boolean(entitlements?.billingRequired && !entitlements.entitled);
  const firstTime =
    overview.impact != null &&
    overview.listings != null &&
    overview.listings.length === 0 &&
    overview.impact.redistributedKg === 0 &&
    overview.impact.collectionsCompleted === 0;
  const surplusHref = needsPlan ? bizPath("/business/plans") : bizPath("/business/listings/new");
  const steps = [
    { title: "List what you have", body: "Add the items, quantities and a pickup window — it takes a minute." },
    {
      title: isFarm ? "Partners are notified" : "Charities are notified",
      body: isFarm ? "Nearby farms and recovery partners see it in the Saveful app." : "Nearby charities see it in the Saveful app and claim it.",
    },
    { title: "They collect it", body: "Confirm the pickup and your impact is counted in Insights." },
  ];

  return (
    <PortalPageShell>
      <PortalPageHeader
        title={firstTime ? `Welcome, ${firstName}` : `${greetingForNow()}, ${firstName}`}
        description={[user.organization, user.address].filter(Boolean).join(" · ")}
        actions={
          <Button href={surplusHref}>
            {needsPlan ? "Activate plan" : "List surplus"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        }
      />

      {entitlements && needsPlan ? (
        <Notice tone="warning" action={<Button size="sm" href={bizPath("/business/plans")}>Choose a plan</Button>}>
          <span className="font-saveful-semibold">{statusLabel(entitlements.status)}</span>
          {" — listings stay locked until you start a trial or choose a plan."}
        </Notice>
      ) : null}

      <ConsolidatedInvitationsCard />

      <HomeKpis overview={overview} isFarm={isFarm} />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          <HomeListings overview={overview} createHref={surplusHref} locked={needsPlan} />
          {firstTime ? (
            <Card title={isFarm ? "How listing surplus works" : "How listing surplus works"} caption="Three steps from surplus to pickup.">
              <ol className="grid gap-3 sm:grid-cols-3">
                {steps.map((step, index) => (
                  <li key={step.title} className="flex flex-col gap-2 rounded-xl bg-[#F6F5F1] p-4">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-saveful-green font-saveful-bold text-xs text-white">{index + 1}</span>
                    <p className="font-saveful-semibold text-sm text-[#1A1A1B]">{step.title}</p>
                    <p className="font-saveful text-[13px] text-[#6B6A65]">{step.body}</p>
                  </li>
                ))}
              </ol>
            </Card>
          ) : null}
        </div>
        <aside className="flex min-w-0 flex-col gap-5">
          <MakeFoodCountCard />
          <SellMoreHomeCard />
          <ConsolidatedHomeCard />
        </aside>
      </div>
    </PortalPageShell>
  );
}
