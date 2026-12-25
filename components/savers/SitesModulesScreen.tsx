"use client";

/**
 * D07 Sites & modules (PF3, enterprise portal, CONTRACT B.8). Enterprise SUPER_ADMIN switches modules per site or for
 * the whole organisation; Enterprise Admin sees the same page read-only. Save sends only the switches that changed
 * (`PUT /savers/modules`) and shows the recalculated preview the API returns. Prices are read-only.
 */
import { useCallback, useState, type ReactNode } from "react";
import {
  DeskBreadcrumb,
  DeskButton,
  DeskHeader,
  DeskIcon,
  DeskSection,
  deskCard,
  deskSectionLink,
  type DeskIconName,
} from "@/components/savers/deskKit";
import { SaversError, SaversLoading, SaversNotice, useFlash, useLoadEffect } from "@/components/savers/ui";
import {
  feeText,
  ModulesBySiteTable,
  modulesExcelSheet,
  ModuleSwitch,
  MODULE_LABEL,
  OrgSwitchRow,
} from "@/components/savers/ModulesShared";
import { SellMoreSwitchNotice, sellMoreModuleText } from "@/components/sell-more/ModuleSwitchNotice";
import { useSession } from "@/lib/auth";
import { getSaversError } from "@/lib/savers/errors";
import {
  buildModulesUpdate,
  countOn,
  EMPTY_DRAFT,
  orgValue,
  saversSwitchedOff,
  setOrgSwitch,
  setSiteSwitch,
  type ModulesDraft,
} from "@/lib/savers/modules";
import { D07, D07_DRAFT, MODULES_TABLE, S16 } from "@/lib/savers/modulesCopy";
import { getModules, updateModules } from "@/lib/saversApi";
import { downloadSaversExcel } from "@/lib/saversExcel";
import { SAVERS_ENABLED } from "@/lib/saversFlag";
import { formatInZone, formatLocalDate, formatMoneyShort, percent } from "@/lib/saversFormat";
import type { ModulesSite, SaversModules } from "@/lib/saversTypes";
import { SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { cn } from "@/lib/utils";

type Access = "edit" | "view" | "none";

/** The page can be open for Sell More alone; Savers is then not mentioned on it. */
const SHOW_SAVERS = SAVERS_ENABLED || !SELL_MORE_ENABLED;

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
    <DeskBreadcrumb
      items={[
        { href: "/dashboard", label: D07.breadcrumbDashboard },
        { href: "/sites", label: D07.breadcrumbSites },
        { label: D07.breadcrumbModules },
      ]}
    />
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

      <DeskHeader
        title={D07.title}
        subtitle={D07.subtitle}
        actions={
          canEdit ? (
            <DeskButton icon="check" onClick={() => update && void send(update)} disabled={!update || saving}>
              {saving ? D07_DRAFT.saving : D07.save}
            </DeskButton>
          ) : null
        }
      />

      <div className="flex items-center gap-3 rounded-[12px] bg-saveful-green px-4 py-[13px]" role="note">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-white/15 text-white">
          <DeskIcon name="info" size={15} />
        </span>
        <div className="flex min-w-0 flex-col gap-[3px]">
          <p className="font-saveful-bold text-sm leading-[1.3] text-white">{D07.bannerTitle}</p>
          <p className="font-saveful text-xs leading-[1.3] text-[#DDEBE2]">{SHOW_SAVERS ? D07.bannerBody : sellMoreCopy.modules.bannerBody}</p>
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
          <SellMoreCard
            data={data}
            draft={draft}
            onToggle={
              SELL_MORE_ENABLED && canEdit
                ? (value) => setDraft((d) => setOrgSwitch(data, d, "SELL_MORE", value))
                : undefined
            }
          />
          {draft.org.SELL_MORE !== undefined ? <SellMoreSwitchNotice data={data} turningOn={draft.org.SELL_MORE} /> : null}
          <DeskSection
            title={MODULES_TABLE.title}
            action={
              <button
                type="button"
                onClick={() => downloadSaversExcel(D07_DRAFT.excelFile, [modulesExcelSheet(data, draft, SHOW_SAVERS)])}
                className={cn(deskSectionLink, "hover:underline")}
              >
                {D07.downloadExcel}
              </button>
            }
          >
            <div className="space-y-1.5 px-3.5 py-3">
              <OrgSwitchRow
                data={data}
                draft={draft}
                canEdit={canEdit}
                showSavers={SHOW_SAVERS}
                onOrg={(module, value) => setDraft((d) => setOrgSwitch(data, d, module, value))}
              />
              <ModulesBySiteTable
                data={data}
                draft={draft}
                canEdit={canEdit}
                showSavers={SHOW_SAVERS}
                onSite={(site, module, value) => setDraft((d) => setSiteSwitch(site, d, module, value))}
                siteNote={(site) => (
                  <OffFromNote site={site} data={data} canEdit={canEdit} busy={saving} onKeep={keepIt} />
                )}
              />
            </div>
          </DeskSection>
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
        <span key={module} className="flex flex-wrap items-center gap-2 font-saveful text-[11px] text-[#7A4B0C]">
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
  icon: DeskIconName;
  /** Tile background and icon colour. */
  tint: string;
}) {
  return (
    <div className={cn(deskCard, "min-w-0 px-[13px] py-3")}>
      <div className="flex items-start gap-1.5">
        <p className="flex-1 font-saveful-semibold text-[10.5px] uppercase leading-[1.3] tracking-[0.11em] text-[#77727A]">{label}</p>
        <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px]", tint)}>
          <DeskIcon name={icon} size={15} />
        </span>
      </div>
      <p className="mt-3 font-saveful-bold text-[22px] leading-[1.3] text-[#1D1B20]">{value}</p>
      {sub ? <p className="mt-1.5 font-saveful text-[11px] leading-[1.3] text-[#77727A]">{sub}</p> : null}
    </div>
  );
}

function SummaryCards({ data, draft }: { data: SaversModules; draft: ModulesDraft }) {
  const total = data.sites.length;
  const sellMoreFee =
    data.sellMore.enabled && data.sellMore.monthlyFeeMinor ? formatMoneyShort(data.sellMore.monthlyFeeMinor, data.currency) : null;
  // "$882 sites + $99 Sell More" needs the API's sites-only subtotal; it is never worked out here.
  const split = sellMoreFee && data.sitesTotalMinor != null;
  const feeSub = split
    ? D07.feeSplit(formatMoneyShort(data.sitesTotalMinor ?? 0, data.currency), sellMoreFee)
    : [D07_DRAFT.feesFrom(formatLocalDate(data.monthlyFeeFrom)), sellMoreFee ? D07_DRAFT.inclSellMore(sellMoreFee) : null]
        .filter(Boolean)
        .join(" · ");
  const commission = data.saversCommission;
  const price = (minor: number | null) => feeText(minor, data.currency);
  return (
    <div className={cn("grid grid-cols-1 gap-2.5 sm:grid-cols-2", SHOW_SAVERS ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
      <SummaryCard
        label={D07.monthlyFee}
        value={<span data-testid="d07-monthly-fee">{feeText(data.monthlyFeeMinor, data.currency)}</span>}
        sub={feeSub}
        tint="bg-[#F1EAF8] text-[#4B2176]"
        icon="card"
      />
      {SHOW_SAVERS ? (
        <SummaryCard
          label={D07.saversCard}
          value={D07.sitesOf(countOn(data, draft, "SAVERS"), total)}
          sub={
            commission
              ? (commission.agreed ? D07.commissionAgreed : D07_DRAFT.commissionMarket)(percent(commission.rateBps / 100))
              : undefined
          }
          tint="bg-savers-blue-tint text-savers-blue"
          icon="bag"
        />
      ) : null}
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
        tint="bg-[#E7EFEA] text-saveful-green"
        icon="heart"
      />
      <SummaryCard
        label={D07.mfcCard}
        value={D07.sitesOf(countOn(data, draft, "MFC"), total)}
        sub={data.prices.MFC == null ? D07_DRAFT.priceNotSet : D07.perSite(price(data.prices.MFC))}
        tint="bg-[#F1EAF8] text-[#4B2176]"
        icon="chart"
      />
    </div>
  );
}

/**
 * Sell More, organisation-wide. The Super Admin switches it here once Sell More is on in this portal (`onToggle`);
 * otherwise, and for viewers, the switch shows the saved value and can't be changed.
 */
function SellMoreCard({
  data,
  draft,
  onToggle,
}: {
  data: SaversModules;
  draft: ModulesDraft;
  onToggle?: (value: boolean) => void;
}) {
  const fee = data.sellMore.enabled && data.sellMore.monthlyFeeMinor ? data.sellMore.monthlyFeeMinor : data.prices.SELL_MORE;
  const text = data.sellMore.terms
    ? sellMoreModuleText(data.sellMore.terms)
    : [D07.sellMoreLead, fee != null ? D07.sellMoreFee(formatMoneyShort(fee, data.currency)) : null, D07.sellMoreTail]
        .filter(Boolean)
        .join(" ");
  const on = onToggle ? orgValue(data, draft, "SELL_MORE") : data.sellMore.enabled;
  return (
    <div className="flex items-center gap-3 rounded-[12px] border border-sell-more-border bg-sell-more-tint px-3.5 py-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-sell-more">
        <DeskIcon name="box" size={15} className="text-white" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-saveful-bold text-sm text-gray-900">{D07.sellMoreTitle}</p>
        <p className="mt-0.5 font-saveful text-xs text-gray-500">{text}</p>
      </div>
      <span className="font-saveful-semibold text-xs text-gray-900" data-testid="sell-more-state">
        {on ? MODULES_TABLE.onLabel : D07_DRAFT.off}
      </span>
      {onToggle ? (
        <ModuleSwitch checked={on} label={D07_DRAFT.orgSwitchLabel(D07.sellMoreTitle)} onChange={onToggle} />
      ) : (
        <ModuleSwitch checked={on} label={`${D07.sellMoreTitle}: ${D07_DRAFT.sellMoreReadOnly}`} disabled />
      )}
    </div>
  );
}
