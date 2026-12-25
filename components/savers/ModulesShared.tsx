"use client";

/**
 * Pieces shared by D07 Sites & modules (PF3) and D06 Plan & modules (PF5): the module switch and the "Modules by
 * site" table. Fees are the API's (`sites[].monthlyFeeMinor`, `monthlyFeeMinor`); switches show unsaved changes.
 */
import type { ReactNode } from "react";
import { deskTd, deskTh } from "@/components/savers/deskKit";
import type { ExcelSheet } from "@/lib/saversExcel";
import { formatMoneyShort } from "@/lib/saversFormat";
import type { ModuleKey, ModulesSite, SaversModules } from "@/lib/saversTypes";
import { countOn, orgValue, siteValue, SITE_MODULES, type ModulesDraft, type SiteModule } from "@/lib/savers/modules";
import { D07_DRAFT, MODULES_TABLE } from "@/lib/savers/modulesCopy";
import { cn } from "@/lib/utils";

export const MODULE_LABEL: Record<SiteModule, string> = {
  SAVERS: MODULES_TABLE.savers,
  CONNECT: MODULES_TABLE.connect,
  MFC: MODULES_TABLE.mfc,
};

/** Money from the API, or "Price not set" for a null line (never $0, api/PB3). */
export function feeText(minor: number | null | undefined, currency: string, notSet: string = D07_DRAFT.priceNotSet) {
  return minor == null ? notSet : formatMoneyShort(minor, currency);
}

/** The design's switch (34×20, green when on). Read-only switches are disabled, not hidden, where the design shows them. */
export function ModuleSwitch({
  checked,
  label,
  onChange,
  disabled,
}: {
  checked: boolean;
  label: string;
  onChange?: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled || !onChange}
      onClick={() => onChange?.(!checked)}
      className={cn(
        "relative inline-flex h-5 w-[34px] shrink-0 items-center rounded-full align-middle transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saveful-green/40 focus-visible:ring-offset-2",
        checked ? "bg-saveful-green" : "bg-[#D8D3CB]",
        disabled || !onChange ? "cursor-default" : "cursor-pointer",
      )}
    >
      <span
        aria-hidden
        className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all", checked ? "right-0.5" : "left-0.5")}
      />
    </button>
  );
}

/** Text for a switch a viewer can't change ("On" / "Off"). */
function OnOff({ on }: { on: boolean }) {
  return (
    <span className={cn("font-saveful-semibold text-xs", on ? "text-saveful-green" : "text-gray-500")}>
      {on ? MODULES_TABLE.onLabel : D07_DRAFT.off}
    </span>
  );
}

/** "Switch on for the whole organisation": Savers · Connect · Make Food Count (D06; reused on D07). */
export function OrgSwitchRow({
  data,
  draft,
  canEdit,
  onOrg,
  showSavers = true,
}: {
  data: SaversModules;
  draft: ModulesDraft;
  canEdit: boolean;
  onOrg: (module: ModuleKey, value: boolean) => void;
  /** False only while Savers is off in this portal and the page is open for Sell More. */
  showSavers?: boolean;
}) {
  const items: { module: ModuleKey; label: string }[] = [
    ...(showSavers ? [{ module: "SAVERS" as const, label: MODULES_TABLE.orgSavers }] : []),
    { module: "CONNECT", label: MODULES_TABLE.orgConnect },
    { module: "MFC", label: MODULES_TABLE.orgMfc },
  ];
  return (
    <div className="flex flex-col gap-3 rounded-[10px] border border-[#E6E2DA] bg-[#F7F5F0] px-3 py-[9px] sm:flex-row sm:items-center sm:justify-between">
      <p className="font-saveful-semibold text-[12.5px] leading-[1.3] text-[#1D1B20]">{MODULES_TABLE.wholeOrg}</p>
      <div className="flex flex-wrap items-center gap-2">
        {items.map((item) => {
          const on = orgValue(data, draft, item.module);
          return (
            <span key={item.module} className="inline-flex items-center gap-2 font-saveful text-[11.5px] leading-[1.3] text-[#77727A]">
              {item.label}
              {canEdit ? (
                <ModuleSwitch
                  checked={on}
                  label={D07_DRAFT.orgSwitchLabel(item.label)}
                  onChange={(next) => onOrg(item.module, next)}
                />
              ) : (
                <OnOff on={on} />
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The total under "Monthly fee": the API's sites-only `sitesTotalMinor` (SG1), as the design has it. An older server
 * sends only `monthlyFeeMinor`, so that is shown with a note when it includes Sell More.
 */
export function totalText(data: SaversModules, inclSellMore: (fee: string) => string = D07_DRAFT.inclSellMore) {
  if (data.sitesTotalMinor != null) return { total: feeText(data.sitesTotalMinor, data.currency), note: null };
  const total = feeText(data.monthlyFeeMinor, data.currency);
  const sellMore = data.sellMore.enabled && data.sellMore.monthlyFeeMinor ? data.sellMore.monthlyFeeMinor : null;
  return { total, note: sellMore != null ? inclSellMore(formatMoneyShort(sellMore, data.currency)) : null };
}

export type ExtraColumn = { header: string; render: (site: ModulesSite) => ReactNode };

export function ModulesBySiteTable({
  data,
  draft,
  canEdit,
  onSite,
  extraColumn,
  siteNote,
  showSavers = true,
}: {
  data: SaversModules;
  draft: ModulesDraft;
  canEdit: boolean;
  onSite: (site: ModulesSite, module: SiteModule, value: boolean) => void;
  extraColumn?: ExtraColumn;
  siteNote?: (site: ModulesSite) => ReactNode;
  /** False only while Savers is off in this portal and the page is open for Sell More. */
  showSavers?: boolean;
}) {
  const shown = showSavers ? SITE_MODULES : SITE_MODULES.filter((module) => module !== "SAVERS");
  // Design widths (30/17/17/18/18); the extra column takes its share from the site name.
  const all = extraColumn ? ["18%", "14%", "17%", "17%", "17%", "17%"] : ["30%", "17%", "17%", "18%", "18%"];
  const widths = showSavers ? all : all.filter((_, index) => index !== (extraColumn ? 2 : 1));
  const { total, note } = totalText(data);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] table-fixed border-collapse">
        <colgroup>
          {widths.map((width, index) => (
            <col key={index} style={{ width }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th className={deskTh("left")}>{MODULES_TABLE.site}</th>
            {extraColumn ? <th className={deskTh("left")}>{extraColumn.header}</th> : null}
            {shown.map((module) => (
              <th key={module} className={deskTh("center")}>
                {MODULE_LABEL[module]}
              </th>
            ))}
            <th className={deskTh("right")}>{MODULES_TABLE.monthly}</th>
          </tr>
        </thead>
        <tbody>
          {data.sites.map((site) => (
            <tr key={site.siteId} data-testid="modules-row">
              <td className={deskTd("left")}>
                <span className="font-saveful-semibold text-saveful-green">{site.name}</span>
                {siteNote ? siteNote(site) : null}
              </td>
              {extraColumn ? <td className={deskTd("left")}>{extraColumn.render(site)}</td> : null}
              {shown.map((module) => {
                const on = siteValue(site, draft, module);
                return (
                  <td key={module} className={deskTd("center")}>
                    {canEdit ? (
                      <ModuleSwitch
                        checked={on}
                        label={D07_DRAFT.switchLabel(MODULE_LABEL[module], site.name)}
                        onChange={(next) => onSite(site, module, next)}
                      />
                    ) : (
                      <OnOff on={on} />
                    )}
                  </td>
                );
              })}
              <td className={deskTd("right")}>{feeText(site.monthlyFeeMinor, data.currency)}</td>
            </tr>
          ))}
          <tr data-testid="modules-row">
            <td className={cn(deskTd(), "font-saveful-bold text-saveful-green")}>{MODULES_TABLE.allSites(data.sites.length)}</td>
            {extraColumn ? <td className={deskTd()} /> : null}
            {shown.map((module) => (
              <td key={module} className={cn(deskTd("center"), "font-saveful-bold")}>
                {MODULES_TABLE.on(countOn(data, draft, module))}
              </td>
            ))}
            <td className={cn(deskTd("right"), "font-saveful-bold")}>
              {total}
              {note ? <span className="block font-saveful text-[10.5px] font-normal text-[#77727A]">{note}</span> : null}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** The Excel sheet for the table as shown: one row per table row (sites, then "All sites"). */
export function modulesExcelSheet(data: SaversModules, draft: ModulesDraft, showSavers = true): ExcelSheet {
  const shown = showSavers ? SITE_MODULES : SITE_MODULES.filter((module) => module !== "SAVERS");
  const onOff = (on: boolean) => (on ? MODULES_TABLE.onLabel : D07_DRAFT.off);
  const { total, note } = totalText(data);
  return {
    name: D07_DRAFT.excelSheet,
    header: [MODULES_TABLE.site, ...shown.map((module) => MODULE_LABEL[module]), MODULES_TABLE.monthly],
    rows: [
      ...data.sites.map((site) => [
        site.name,
        ...shown.map((module) => onOff(siteValue(site, draft, module))),
        feeText(site.monthlyFeeMinor, data.currency),
      ]),
      [
        MODULES_TABLE.allSites(data.sites.length),
        ...shown.map((module) => MODULES_TABLE.on(countOn(data, draft, module))),
        note ? `${total} (${note})` : total,
      ],
    ],
  };
}
