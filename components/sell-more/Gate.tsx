"use client";

/**
 * What stands in for a page a business can't use yet, always with the reason and the next step (R-SM-VER-03: "Nothing
 * is locked without saying why"). Only the setup status and the module are read here; every action is still decided by
 * the server.
 */
import type { ReactNode } from "react";
import { Clock3, Lock, PauseCircle, Settings2 } from "lucide-react";
import { AskForSellMoreButton } from "@/components/sell-more/AskForSellMore";
import { SmEmpty, SmError, SmLink, SmLoading, SmNotice } from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { sellMoreCopy } from "@/lib/sell-more/copy";

const T = sellMoreCopy.gate;

/**
 * - `trade`: orders, messages, recalls and fees. Open to everyone who has set up Sell More, because confirmed orders
 *   carry on while a business waits or is suspended (R-SM-VER-06, -08).
 * - `buy`: browsing, buying and offers need approval.
 * - `sell`: inventory and listings; `sellNew`: adding stock for sale, which also needs the module.
 */
export type GateNeed = "trade" | "buy" | "sell" | "sellNew";

export function SellMoreGate({ need, children }: { need: GateNeed; children: ReactNode }) {
  const ws = useSellMore();
  const { setup } = ws;
  if (!setup) {
    if (ws.loading) return <SmLoading rows={4} />;
    const e = ws.error;
    if (e && (e.kind === "unavailable" || e.kind === "disabled" || e.code === "SELL_MORE_NOT_FOUND")) {
      return <SmEmpty title={T.unavailableTitle}>{T.unavailableBody}</SmEmpty>;
    }
    return e ? <SmError error={e} onRetry={() => void ws.refresh()} /> : <SmLoading rows={4} />;
  }

  const setupLink = ws.headOffice ? <SmLink href={ws.href("/setup")}>{T.openSetup}</SmLink> : null;
  if (setup.status === "NONE") {
    return (
      <SmEmpty icon={<Settings2 className="h-5 w-5" />} title={T.noneTitle} action={setupLink}>
        {ws.headOffice ? T.noneBody : T.noneStaffBody}
      </SmEmpty>
    );
  }
  const selling = need === "sell" || need === "sellNew";
  if (need !== "trade") {
    if (setup.status === "PENDING") {
      return (
        <SmEmpty icon={<Clock3 className="h-5 w-5" />} title={T.pendingTitle} action={setupLink}>
          {T.pendingBody}
        </SmEmpty>
      );
    }
    if (setup.status === "REJECTED") {
      return (
        <SmEmpty icon={<Settings2 className="h-5 w-5" />} title={T.rejectedTitle} action={setupLink}>
          {setup.reason ? <p className="mb-1 font-saveful-semibold text-[#1D1B20]">{setup.reason}</p> : null}
          {ws.headOffice ? T.rejectedBody : T.noneStaffBody}
        </SmEmpty>
      );
    }
    if (setup.status === "SUSPENDED" && need !== "sell") {
      return (
        <SmEmpty icon={<PauseCircle className="h-5 w-5" />} title={T.suspendedTitle}>
          {setup.reason ? <p className="mb-1 font-saveful-semibold text-[#1D1B20]">{setup.reason}</p> : null}
          {T.suspendedBody}
        </SmEmpty>
      );
    }
    if (ws.sites.length === 0) {
      return <SmEmpty title={T.noSiteTitle}>{T.noSiteBody}</SmEmpty>;
    }
  }
  if (selling && setup.status === "APPROVED" && !setup.canSell && !ws.viewOnly) {
    if (!setup.roles.seller) {
      return (
        <SmEmpty icon={<Settings2 className="h-5 w-5" />} title={T.notSellerTitle} action={setupLink}>
          {ws.headOffice ? T.notSellerBody : T.notSellerStaffBody}
        </SmEmpty>
      );
    }
    // An approved buyer that added selling: Saveful is still checking that part (svforb SM2).
    if (setup.blockers.includes("SELL_MORE_NOT_APPROVED")) {
      return (
        <SmEmpty icon={<Clock3 className="h-5 w-5" />} title={T.pendingTitle} action={setupLink}>
          {sellMoreCopy.setup.sellingPending}
        </SmEmpty>
      );
    }
    if (!setup.moduleOn && need === "sellNew") {
      return (
        <SmEmpty
          icon={<Lock className="h-5 w-5" />}
          title={T.moduleOffTitle}
          action={
            ws.enterprise ? (
              ws.headOffice ? <SmLink href="/settings/modules">{T.openModules}</SmLink> : null
            ) : (
              <AskForSellMoreButton sites={ws.sites.length || null} />
            )
          }
        >
          {T.moduleOffBody}
        </SmEmpty>
      );
    }
    // Head office can always sell, so for them a refusal here has another cause and the page explains it itself.
    if (setup.moduleOn && !ws.headOffice) {
      return (
        <SmEmpty icon={<Lock className="h-5 w-5" />} title={T.noSellTitle}>
          {T.noSellBody}
        </SmEmpty>
      );
    }
  }
  return (
    <>
      <StatusNotice selling={selling} />
      {children}
    </>
  );
}

function StatusNotice({ selling }: { selling: boolean }) {
  const ws = useSellMore();
  const setup = ws.setup;
  if (!setup) return null;
  if (setup.status === "SUSPENDED") {
    return (
      <SmNotice tone="warning" title={T.suspendedTitle}>
        {[setup.reason, T.suspendedBody].filter(Boolean).join(" ")}
      </SmNotice>
    );
  }
  if (ws.viewOnly) return <SmNotice title={T.viewOnly} />;
  if (selling && setup.status === "APPROVED" && setup.roles.seller && !setup.moduleOn) {
    return (
      <SmNotice
        tone="warning"
        title={T.moduleOffTitle}
        action={
          ws.enterprise ? (
            ws.headOffice ? (
              <SmLink small variant="outline" href="/settings/modules">
                {T.openModules}
              </SmLink>
            ) : null
          ) : (
            <AskForSellMoreButton sites={ws.sites.length || null} variant="outlined" />
          )
        }
      >
        {T.moduleOffKeep}
      </SmNotice>
    );
  }
  return null;
}
