"use client";

/**
 * Filters shared by the six dashboard tabs (PF1, D01 filter row): the design's five fields first
 * (Period, Site, State / territory, Category and Listing type; Status on Sales & payouts and Sort by on Sites in place of
 * Listing type), then Group / Territory / Cluster (enterprise only, R-RPT-14, labels as components/network/FilterBar.tsx). The parent keeps them in the URL.
 */
import { useId } from "react";
import type { DashboardFilters, DashboardTab } from "@/lib/savers/dashboard";
import { DASHBOARD_PERIODS, MARKET_STATES, PAYMENT_STATUSES, SITES_SORTS } from "@/lib/savers/dashboard";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { listActiveUnits, useOrgStructureVersion } from "@/lib/orgStructure";
import type { ActivationSelectedSite, InsightsKind, TaxonomyOption } from "@/lib/saversTypes";
import { DashIcon, INK, LINE, MUTED, card } from "@/components/savers/dashboard/kit";
import { cn } from "@/lib/utils";

const fieldClass = cn(
  "h-7 w-full min-w-0 appearance-none rounded-[7px] border bg-white pl-[9px] font-saveful text-[11.5px] leading-[1.3] outline-none transition focus:border-savers-blue focus:ring-2 focus:ring-savers-blue/20",
  LINE,
  INK,
);
const labelClass = cn("truncate font-saveful-semibold text-[9.5px] uppercase leading-[1.3] tracking-[0.11em]", MUTED);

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
    <div className="flex min-w-0 flex-col gap-[5px]">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <span className="relative block">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={cn(fieldClass, "truncate pr-[26px]")}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <DashIcon
          name="chevronDown"
          size={13}
          className={cn("pointer-events-none absolute right-[9px] top-1/2 -translate-y-1/2", MUTED)}
        />
      </span>
    </div>
  );
}

function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-[5px]">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input id={id} type="date" value={value} onChange={(event) => onChange(event.target.value)} className={cn(fieldClass, "pr-1")} />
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
    <section aria-label={copy.label} className={cn(card, "flex items-end gap-2.5 px-3 py-[11px]")}>
      <div className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fit,minmax(112px,1fr))] gap-2.5">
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
        {tab !== "payments" && tab !== "sites" ? (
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
      </div>
      <button
        type="button"
        onClick={onReset}
        aria-label={copy.reset}
        title={copy.reset}
        className={cn(
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border bg-white outline-none hover:bg-[#FAF9F6] focus-visible:ring-2 focus-visible:ring-savers-blue/40",
          LINE,
          MUTED,
        )}
      >
        <DashIcon name="reset" size={14} />
      </button>
    </section>
  );
}
