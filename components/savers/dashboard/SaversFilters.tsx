"use client";

/**
 * Filters shared by the six dashboard tabs (PF1, D01 filter row): Period, Site, State / territory, Group / Cluster /
 * Territory (enterprise only, R-RPT-14, labels as components/network/FilterBar.tsx), Category, Listing type, plus
 * Status on Sales & payouts and Sort by on Sites. The parent keeps them in the URL.
 */
import { useId } from "react";
import { RotateCcw } from "lucide-react";
import type { DashboardFilters, DashboardTab } from "@/lib/savers/dashboard";
import { DASHBOARD_PERIODS, MARKET_STATES, PAYMENT_STATUSES, SITES_SORTS } from "@/lib/savers/dashboard";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { listActiveUnits, useOrgStructureVersion } from "@/lib/orgStructure";
import type { ActivationSelectedSite, InsightsKind, TaxonomyOption } from "@/lib/saversTypes";
import { surface } from "@/components/business/kit";
import { cn } from "@/lib/utils";

const selectClass =
  "h-10 w-full min-w-0 rounded-xl border border-black/[0.06] bg-[#F7F6F2] px-3 font-saveful text-sm text-gray-900 outline-none transition focus:border-savers-blue/40 focus:bg-white focus:ring-2 focus:ring-savers-blue/15";

type Option = { value: string; label: string };

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="font-saveful-semibold text-[11px] uppercase tracking-[0.12em] text-[#8A877F]">
        {label}
      </label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={selectClass}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="font-saveful-semibold text-[11px] uppercase tracking-[0.12em] text-[#8A877F]">
        {label}
      </label>
      <input id={id} type="date" value={value} onChange={(event) => onChange(event.target.value)} className={selectClass} />
    </div>
  );
}

const toId = (value: string) => (value === "all" ? null : Number(value));

export function SaversFilters({
  tab,
  filters,
  range,
  onChange,
  onReset,
  sites,
  siteLocked,
  enterprise,
  marketCode,
  categories,
}: {
  tab: DashboardTab;
  filters: DashboardFilters;
  /** The dates the period stands for (pre-fills Custom). */
  range: { from: string; to: string };
  onChange: (patch: Partial<DashboardFilters>) => void;
  onReset: () => void;
  sites: ActivationSelectedSite[];
  /** Site workspace: own site only, no Site filter. */
  siteLocked: boolean;
  enterprise: boolean;
  marketCode: string | null;
  categories: TaxonomyOption[];
}) {
  const copy = DASHBOARD_COPY.filters;
  // Re-read the structure units when the enterprise workspace refreshes them.
  useOrgStructureVersion();
  const units = (kind: "group" | "cluster" | "territory"): Option[] => [
    { value: "all", label: copy.all },
    ...listActiveUnits(kind)
      .filter((unit) => kind !== "cluster" || !filters.groupId || !unit.groupId || unit.groupId === String(filters.groupId))
      .filter((unit) => /^\d+$/.test(unit.id))
      .map((unit) => ({ value: unit.id, label: unit.name })),
  ];
  const states = marketCode ? MARKET_STATES[marketCode] ?? [] : [];

  return (
    <section aria-label={copy.label} className={cn(surface, "p-4")}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
        <Select
          label={copy.period}
          value={filters.period}
          options={DASHBOARD_PERIODS.map((p) => ({ value: p, label: copy.periods[p] }))}
          onChange={(value) => {
            const period = value as DashboardFilters["period"];
            onChange(period === "custom" ? { period, from: range.from, to: range.to } : { period });
          }}
        />
        {filters.period === "custom" ? (
          <>
            <DateInput
              label={copy.from}
              value={range.from}
              onChange={(from) => from && from <= range.to && onChange({ period: "custom", from, to: range.to })}
            />
            <DateInput
              label={copy.to}
              value={range.to}
              onChange={(to) => to && to >= range.from && onChange({ period: "custom", from: range.from, to })}
            />
          </>
        ) : null}
        {!siteLocked && sites.length > 1 ? (
          <Select
            label={copy.site}
            value={String(filters.site)}
            options={[
              { value: "all", label: copy.allSites(sites.length) },
              ...sites.map((site) => ({ value: String(site.siteId), label: site.name })),
            ]}
            onChange={(value) => onChange({ site: value === "all" ? "all" : Number(value) })}
          />
        ) : null}
        {!siteLocked && states.length ? (
          <Select
            label={copy.stateTerritory}
            value={filters.state ?? "all"}
            options={[{ value: "all", label: copy.all }, ...states.map((s) => ({ value: s, label: s }))]}
            onChange={(value) => onChange({ state: value === "all" ? null : value })}
          />
        ) : null}
        {enterprise && !siteLocked ? (
          <>
            <Select
              label={copy.group}
              value={filters.groupId ? String(filters.groupId) : "all"}
              options={units("group")}
              onChange={(value) => onChange({ groupId: toId(value), clusterId: null })}
            />
            <Select
              label={copy.territory}
              value={filters.territoryId ? String(filters.territoryId) : "all"}
              options={units("territory")}
              onChange={(value) => onChange({ territoryId: toId(value) })}
            />
            <Select
              label={copy.cluster}
              value={filters.clusterId ? String(filters.clusterId) : "all"}
              options={units("cluster")}
              onChange={(value) => onChange({ clusterId: toId(value) })}
            />
          </>
        ) : null}
        {tab === "payments" ? (
          <Select
            label={copy.status}
            value={filters.status ?? "all"}
            options={[
              { value: "all", label: copy.allStatuses },
              ...PAYMENT_STATUSES.map((s) => ({ value: s, label: DASHBOARD_COPY.payments.status[s] })),
            ]}
            onChange={(value) => onChange({ status: value === "all" ? null : (value as DashboardFilters["status"]) })}
          />
        ) : null}
        <Select
          label={copy.category}
          value={filters.categoryKey ?? "all"}
          options={[{ value: "all", label: copy.all }, ...categories.map((c) => ({ value: c.key, label: c.label }))]}
          onChange={(value) => onChange({ categoryKey: value === "all" ? null : value })}
        />
        {tab !== "payments" ? (
          <Select
            label={copy.listingType}
            value={filters.kind}
            options={[
              { value: "ALL", label: copy.bagsAndItems },
              { value: "BAG", label: copy.bags },
              { value: "ITEM", label: copy.items },
            ]}
            onChange={(value) => onChange({ kind: value as InsightsKind })}
          />
        ) : null}
        {tab === "sites" ? (
          <Select
            label={copy.sortBy}
            value={filters.sort}
            options={SITES_SORTS.map((s) => ({ value: s, label: DASHBOARD_COPY.sites.sort[s] }))}
            onChange={(value) => onChange({ sort: value as DashboardFilters["sort"] })}
          />
        ) : null}
      </div>
      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-saveful text-xs text-[#6B6A65] hover:bg-black/[0.04] hover:text-[#1A1A1B]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
          {copy.reset}
        </button>
      </div>
    </section>
  );
}
