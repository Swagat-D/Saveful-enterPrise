"use client";

/**
 * Pieces shared by D07 Sites & modules (PF3) and D06 Plan & modules (PF5): the module switch and the "Modules by
 * site" table. Fees are the API's (`sites[].monthlyFeeMinor`, `monthlyFeeMinor`); switches show unsaved changes.
 */
import type { ReactNode } from "react";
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
}: {
  data: SaversModules;
  draft: ModulesDraft;
  canEdit: boolean;
  onOrg: (module: ModuleKey, value: boolean) => void;
}) {
  const items: { module: ModuleKey; label: string }[] = [
    { module: "SAVERS", label: MODULES_TABLE.orgSavers },
    { module: "CONNECT", label: MODULES_TABLE.orgConnect },
    { module: "MFC", label: MODULES_TABLE.orgMfc },
  ];
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-[#F7F6F2] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="font-saveful-semibold text-sm text-gray-900">{MODULES_TABLE.wholeOrg}</p>
      <div className="flex flex-wrap items-center gap-4">
        {items.map((item) => {
          const on = orgValue(data, draft, item.module);
          return (
            <span key={item.module} className="inline-flex items-center gap-2 font-saveful text-sm text-gray-600">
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

/** The total under "Monthly fee": the API's `monthlyFeeMinor`, noting when it includes Sell More. */
export function totalText(data: SaversModules, inclSellMore: (fee: string) => string = D07_DRAFT.inclSellMore) {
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
}: {
  data: SaversModules;
  draft: ModulesDraft;
  canEdit: boolean;
  onSite: (site: ModulesSite, module: SiteModule, value: boolean) => void;
  extraColumn?: ExtraColumn;
  siteNote?: (site: ModulesSite) => ReactNode;
}) {
  const th = "px-2 py-2 font-saveful-semibold text-[10px] uppercase tracking-[0.1em] text-gray-500";
  const td = "border-t border-gray-100 px-2 py-2 font-saveful text-sm text-gray-900";
  const { total, note } = totalText(data);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse">
        <thead>
          <tr>
            <th className={cn(th, "text-left")}>{MODULES_TABLE.site}</th>
            {extraColumn ? <th className={cn(th, "text-left")}>{extraColumn.header}</th> : null}
            {SITE_MODULES.map((module) => (
              <th key={module} className={cn(th, "text-center")}>
                {MODULE_LABEL[module]}
              </th>
            ))}
            <th className={cn(th, "text-right")}>{MODULES_TABLE.monthly}</th>
          </tr>
        </thead>
        <tbody>
          {data.sites.map((site) => (
            <tr key={site.siteId} data-testid="modules-row">
              <td className={cn(td, "text-left")}>
                <span className="font-saveful-semibold text-saveful-green">{site.name}</span>
                {siteNote ? siteNote(site) : null}
              </td>
              {extraColumn ? <td className={cn(td, "text-left")}>{extraColumn.render(site)}</td> : null}
              {SITE_MODULES.map((module) => {
                const on = siteValue(site, draft, module);
                return (
                  <td key={module} className={cn(td, "text-center")}>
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
              <td className={cn(td, "text-right")}>{feeText(site.monthlyFeeMinor, data.currency)}</td>
            </tr>
          ))}
          <tr data-testid="modules-row">
            <td className={cn(td, "font-saveful-bold text-saveful-green")}>{MODULES_TABLE.allSites(data.sites.length)}</td>
            {extraColumn ? <td className={td} /> : null}
            {SITE_MODULES.map((module) => (
              <td key={module} className={cn(td, "text-center font-saveful-bold")}>
                {MODULES_TABLE.on(countOn(data, draft, module))}
              </td>
            ))}
            <td className={cn(td, "text-right font-saveful-bold")}>
              {total}
              {note ? <span className="block font-saveful text-[11px] font-normal text-gray-500">{note}</span> : null}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** The Excel sheet for the table as shown: one row per table row (sites, then "All sites"). */
export function modulesExcelSheet(data: SaversModules, draft: ModulesDraft): ExcelSheet {
  const onOff = (on: boolean) => (on ? MODULES_TABLE.onLabel : D07_DRAFT.off);
  const { total, note } = totalText(data);
  return {
    name: D07_DRAFT.excelSheet,
    header: [MODULES_TABLE.site, MODULES_TABLE.savers, MODULES_TABLE.connect, MODULES_TABLE.mfc, MODULES_TABLE.monthly],
    rows: [
      ...data.sites.map((site) => [
        site.name,
        ...SITE_MODULES.map((module) => onOff(siteValue(site, draft, module))),
        feeText(site.monthlyFeeMinor, data.currency),
      ]),
      [
        MODULES_TABLE.allSites(data.sites.length),
        ...SITE_MODULES.map((module) => MODULES_TABLE.on(countOn(data, draft, module))),
        note ? `${total} (${note})` : total,
      ],
    ],
  };
}
