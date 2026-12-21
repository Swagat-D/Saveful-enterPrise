"use client";

/**
 * D07 Sites & modules (PF3, enterprise portal, CONTRACT B.8). Enterprise SUPER_ADMIN switches modules per site or for
 * the whole organisation; Enterprise Admin sees the same page read-only. Save sends only the switches that changed
 * (`PUT /savers/modules`) and shows the recalculated preview the API returns. Prices are read-only.
 */
import { useCallback, useState, type ReactNode } from "react";
import Link from "next/link";
import { Box, Check, CircleDollarSign, Download, Info, Link2, ShoppingBag, Utensils } from "lucide-react";
import { AdminSection } from "@/components/admin/AdminChrome";
import { SaversError, SaversLoading, SaversNotice, useFlash, useLoadEffect } from "@/components/savers/ui";
import {
  feeText,
  ModulesBySiteTable,
  modulesExcelSheet,
  ModuleSwitch,
  MODULE_LABEL,
  OrgSwitchRow,
} from "@/components/savers/ModulesShared";
import { useSession } from "@/lib/auth";
import { getSaversError } from "@/lib/savers/errors";
import {
  buildModulesUpdate,
  countOn,
  EMPTY_DRAFT,
  saversSwitchedOff,
  setOrgSwitch,
  setSiteSwitch,
  type ModulesDraft,
} from "@/lib/savers/modules";
import { D07, D07_DRAFT, MODULES_TABLE, S16 } from "@/lib/savers/modulesCopy";
import { getModules, updateModules } from "@/lib/saversApi";
import { downloadSaversExcel } from "@/lib/saversExcel";
import { formatInZone, formatLocalDate, formatMoneyShort } from "@/lib/saversFormat";
import type { ModulesSite, SaversModules } from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

type Access = "edit" | "view" | "none";

function accessFor(user: ReturnType<typeof useSession>): Access {
  if (!user) return "none";
  const role = user.enterpriseRole ?? (user.isHeadAdmin ? "enterprise_super_admin" : undefined);
  if (role === "enterprise_super_admin") return "edit";
  if (role === "enterprise_admin") return "view";
  return "none";
}

/** Who may open D07 (Enterprise Super Admin or Enterprise Admin); used for the link on Sites. */
export function canSeeModules(user: ReturnType<typeof useSession>): boolean {
  return accessFor(user) !== "none";
}

const card = "rounded-xl border border-[#E6E2DA] bg-white";

export function SitesModulesScreen() {
  const user = useSession();
  const access = accessFor(user);
  const [data, setData] = useState<SaversModules | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<ModulesDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const [chargedNow, setChargedNow] = useState<number | null>(null);
  const [flash, setFlash] = useFlash(6000);

  const load = useCallback(async () => {
    if (access === "none") return;
    try {
      const next = await getModules();
      setData(next);
      setLoadError(null);
    } catch (err) {
      const e = getSaversError(err);
      setLoadError(e.status === 403 && e.code === null ? D07_DRAFT.enterpriseOnly : D07_DRAFT.loadError);
    }
  }, [access]);
  useLoadEffect(load);

  const canEdit = access === "edit" && !refused;
  const update = data ? buildModulesUpdate(data, draft) : null;
  const off = data ? saversSwitchedOff(data, draft) : { sites: 0, org: false };

  const send = async (body: NonNullable<typeof update>) => {
    setSaving(true);
    setSaveError(null);
    try {
      const next = await updateModules(body);
      setData(next);
      setDraft(EMPTY_DRAFT);
      setChargedNow(next.chargedNowMinor && next.chargedNowMinor > 0 ? next.chargedNowMinor : null);
      setFlash(D07_DRAFT.saved);
    } catch (err) {
      const e = getSaversError(err);
      if (e.status === 403) {
        setRefused(true);
        setDraft(EMPTY_DRAFT);
        setSaveError(D07_DRAFT.viewOnly);
      } else if (e.code === "SAVERS_FORBIDDEN_SITE") {
        setDraft(EMPTY_DRAFT);
        setSaveError(D07_DRAFT.siteGone);
        void load();
      } else if (e.status === 402) {
        setSaveError(D07_DRAFT.billingIssue);
      } else {
        setSaveError(D07_DRAFT.saveError);
      }
    } finally {
      setSaving(false);
    }
  };

  const keepIt = (site: ModulesSite, module: "MFC" | "CONNECT") =>
    void send({ sites: [{ siteId: site.siteId, module, enabled: true }] });

  const breadcrumb = (
    <nav className="flex items-center gap-1.5 font-saveful text-xs text-gray-500">
      <Link href="/dashboard" className="hover:text-saveful-green">
        {D07.breadcrumbDashboard}
      </Link>
      <span className="text-gray-300">/</span>
      <Link href="/sites" className="hover:text-saveful-green">
        {D07.breadcrumbSites}
      </Link>
      <span className="text-gray-300">/</span>
      <span className="text-gray-700">{D07.breadcrumbModules}</span>
    </nav>
  );

  if (access === "none") {
    return (
      <div className="space-y-3">
        {breadcrumb}
        <SaversNotice tone="info" title={D07_DRAFT.noAccess} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {breadcrumb}

      <header className={cn(card, "flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center")}>
        <div className="min-w-0 flex-1">
          <h1 className="font-saveful-bold text-xl text-gray-900">{D07.title}</h1>
          <p className="mt-1 font-saveful text-xs text-gray-500">{D07.subtitle}</p>
        </div>
        {canEdit ? (
          <button
            type="button"
            onClick={() => update && void send(update)}
            disabled={!update || saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-saveful-green px-3.5 font-saveful-semibold text-sm text-white disabled:opacity-50"
          >
            <Check className="h-4 w-4" aria-hidden />
            {saving ? D07_DRAFT.saving : D07.save}
          </button>
        ) : null}
      </header>

      <div className="flex items-center gap-3 rounded-xl bg-saveful-green px-4 py-3.5" role="note">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15">
          <Info className="h-4 w-4 text-white" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-saveful-bold text-sm text-white">{D07.bannerTitle}</p>
          <p className="mt-0.5 font-saveful text-xs text-[#DDEBE2]">{D07.bannerBody}</p>
        </div>
      </div>

      {access === "view" || refused ? <SaversNotice tone="info" title={D07_DRAFT.viewOnly} /> : null}
      {flash ? <SaversNotice tone="success" title={flash} /> : null}
      {chargedNow != null && data ? (
        <SaversNotice tone="info" title={S16.chargedNow(formatMoneyShort(chargedNow, data.currency))} />
      ) : null}
      {saveError ? <SaversNotice tone="danger" title={saveError} /> : null}
      {off.sites > 0 || off.org ? (
        <SaversNotice
          tone="warning"
          title={off.org ? D07_DRAFT.saversOffOrgTitle : D07_DRAFT.saversOffTitle(off.sites)}
          body={D07_DRAFT.saversOffBody}
        />
      ) : null}
      {update ? <SaversNotice tone="info" title={D07_DRAFT.unsaved} /> : null}

      {loadError ? <SaversError message={loadError} onRetry={() => void load()} /> : null}
      {!data && !loadError ? <SaversLoading rows={4} /> : null}

      {data ? (
        <>
          <SummaryCards data={data} draft={draft} />
          <SellMoreCard data={data} />
          <AdminSection
            title={MODULES_TABLE.title}
            action={
              <button
                type="button"
                onClick={() => downloadSaversExcel(D07_DRAFT.excelFile, [modulesExcelSheet(data, draft)])}
                className="inline-flex items-center gap-1 font-saveful-semibold text-xs text-saveful-green hover:underline"
              >
                <Download className="h-3.5 w-3.5" aria-hidden />
                {D07.downloadExcel}
              </button>
            }
          >
            <div className="space-y-3 p-3.5">
              <OrgSwitchRow
                data={data}
                draft={draft}
                canEdit={canEdit}
                onOrg={(module, value) => setDraft((d) => setOrgSwitch(data, d, module, value))}
              />
              <ModulesBySiteTable
                data={data}
                draft={draft}
                canEdit={canEdit}
                onSite={(site, module, value) => setDraft((d) => setSiteSwitch(site, d, module, value))}
                siteNote={(site) => (
                  <OffFromNote site={site} data={data} canEdit={canEdit} busy={saving} onKeep={keepIt} />
                )}
              />
            </div>
          </AdminSection>
        </>
      ) : null}
    </div>
  );
}

function OffFromNote({
  site,
  data,
  canEdit,
  busy,
  onKeep,
}: {
  site: ModulesSite;
  data: SaversModules;
  canEdit: boolean;
  busy: boolean;
  onKeep: (site: ModulesSite, module: "MFC" | "CONNECT") => void;
}) {
  const entries = (Object.entries(site.offFrom ?? {}) as ["MFC" | "CONNECT", string | undefined][]).filter(
    (entry): entry is ["MFC" | "CONNECT", string] => Boolean(entry[1]),
  );
  if (!entries.length) return null;
  return (
    <span className="mt-1 flex flex-col gap-1">
      {entries.map(([module, at]) => (
        <span key={module} className="flex flex-wrap items-center gap-2 font-saveful text-xs text-[#7A4B0C]">
          {S16.offOn(MODULE_LABEL[module], formatInZone(at, data.timezone, "date"))}
          {canEdit ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onKeep(site, module)}
              className="font-saveful-semibold text-saveful-green hover:underline disabled:opacity-50"
            >
              {D07_DRAFT.keepIt}
            </button>
          ) : null}
        </span>
      ))}
    </span>
  );
}

function SummaryCard({
  label,
  value,
  sub,
  icon,
  tint,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon: ReactNode;
  tint: string;
}) {
  return (
    <div className={cn(card, "min-w-0 flex-1 px-3.5 py-3")}>
      <div className="flex items-start gap-1.5">
        <p className="flex-1 font-saveful-semibold text-[11px] uppercase tracking-[0.11em] text-gray-500">{label}</p>
        <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", tint)}>{icon}</span>
      </div>
      <p className="mt-3 font-saveful-bold text-2xl text-gray-900">{value}</p>
      {sub ? <p className="mt-1.5 font-saveful text-xs text-gray-500">{sub}</p> : null}
    </div>
  );
}

function SummaryCards({ data, draft }: { data: SaversModules; draft: ModulesDraft }) {
  const total = data.sites.length;
  const sellMoreFee =
    data.sellMore.enabled && data.sellMore.monthlyFeeMinor ? formatMoneyShort(data.sellMore.monthlyFeeMinor, data.currency) : null;
  const feeSub = [D07_DRAFT.feesFrom(formatLocalDate(data.monthlyFeeFrom)), sellMoreFee ? D07_DRAFT.inclSellMore(sellMoreFee) : null]
    .filter(Boolean)
    .join(" · ");
  const price = (minor: number | null) => feeText(minor, data.currency);
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
      <SummaryCard
        label={D07.monthlyFee}
        value={<span data-testid="d07-monthly-fee">{feeText(data.monthlyFeeMinor, data.currency)}</span>}
        sub={feeSub}
        tint="bg-[#F1EAF8]"
        icon={<CircleDollarSign className="h-4 w-4 text-[#4B2176]" aria-hidden />}
      />
      <SummaryCard
        label={D07.saversCard}
        value={D07.sitesOf(countOn(data, draft, "SAVERS"), total)}
        tint="bg-savers-blue-tint"
        icon={<ShoppingBag className="h-4 w-4 text-savers-blue" aria-hidden />}
      />
      <SummaryCard
        label={D07.connectCard}
        value={D07.sitesOf(countOn(data, draft, "CONNECT"), total)}
        sub={
          data.prices.CONNECT == null
            ? D07_DRAFT.priceNotSet
            : data.prices.MFC_CONNECT == null
              ? D07.perSite(price(data.prices.CONNECT))
              : D07.perSiteWithMfc(price(data.prices.CONNECT), price(data.prices.MFC_CONNECT))
        }
        tint="bg-[#E7EFEA]"
        icon={<Link2 className="h-4 w-4 text-saveful-green" aria-hidden />}
      />
      <SummaryCard
        label={D07.mfcCard}
        value={D07.sitesOf(countOn(data, draft, "MFC"), total)}
        sub={data.prices.MFC == null ? D07_DRAFT.priceNotSet : D07.perSite(price(data.prices.MFC))}
        tint="bg-[#F1EAF8]"
        icon={<Utensils className="h-4 w-4 text-[#4B2176]" aria-hidden />}
      />
    </div>
  );
}

/** Sell More: read-only here (organisation-wide, agreed with Saveful); "On"/"Off" as returned. */
function SellMoreCard({ data }: { data: SaversModules }) {
  const fee = data.sellMore.enabled && data.sellMore.monthlyFeeMinor ? data.sellMore.monthlyFeeMinor : data.prices.SELL_MORE;
  const text = [D07.sellMoreLead, fee != null ? D07.sellMoreFee(formatMoneyShort(fee, data.currency)) : null, D07.sellMoreTail]
    .filter(Boolean)
    .join(" ");
  const on = data.sellMore.enabled;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[#D9C8FF] bg-[#F1EAFF] px-3.5 py-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#7E42FF]">
        <Box className="h-4 w-4 text-white" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-saveful-bold text-sm text-gray-900">{D07.sellMoreTitle}</p>
        <p className="mt-0.5 font-saveful text-xs text-gray-500">{text}</p>
      </div>
      <span className="font-saveful-semibold text-xs text-gray-900" data-testid="sell-more-state">
        {on ? MODULES_TABLE.onLabel : D07_DRAFT.off}
      </span>
      <ModuleSwitch checked={on} label={`${D07.sellMoreTitle}: ${D07_DRAFT.sellMoreReadOnly}`} disabled />
    </div>
  );
}
