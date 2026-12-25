"use client";

/**
 * The filter row of D08: Period, Site, Category and Buyer, then Group / Territory / Cluster for an enterprise, as in
 * Savers. The values live in the address; a site user has no Site field, because the server only answers for its site.
 */
import { useId, useMemo, type ReactNode } from "react";
import { DashIcon, INK, LINE, MUTED, card } from "@/components/savers/dashboard/kit";
import { useTaxonomy } from "@/components/savers/hooks";
import { focusRing } from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useLoad } from "@/components/sell-more/useLoad";
import { listActiveUnits, useOrgStructureVersion } from "@/lib/orgStructure";
import { DASHBOARD_PERIODS } from "@/lib/savers/dashboard";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import type { ReportFilters as Filters } from "@/lib/sell-more/reports";
import { getReport } from "@/lib/sellMoreApi";
import type { ReportQuery } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

const F = DASHBOARD_COPY.filters;
const T = sellMoreCopy.reports;
/** D08, verbatim. */
const D08 = { buyer: "Buyer", allBuyers: "All buyers" };

const field = cn(
  "h-7 w-full min-w-0 appearance-none rounded-[7px] border bg-white pl-[9px] font-saveful text-[11.5px] leading-[1.3] outline-none transition focus:border-sell-more focus:ring-2 focus:ring-sell-more/20",
  LINE,
  INK,
);
const caption = cn("truncate font-saveful-semibold text-[9.5px] uppercase leading-[1.3] tracking-[0.11em]", MUTED);

export type FilterOption = { value: string; label: string };

/** One field of a filter row (also D11). */
export function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-[5px]">
      <label htmlFor={id} className={caption}>
        {label}
      </label>
      <span className="relative block">
        <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={cn(field, "truncate pr-[26px]")}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <DashIcon name="chevronDown" size={13} className={cn("pointer-events-none absolute right-[9px] top-1/2 -translate-y-1/2", MUTED)} />
      </span>
    </div>
  );
}

export function FilterDate({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-[5px]">
      <label htmlFor={id} className={caption}>
        {label}
      </label>
      <input id={id} type="date" value={value} onChange={(event) => onChange(event.target.value)} className={cn(field, "pr-1")} />
    </div>
  );
}

/** The white card around the fields, with the reset button at the end. */
export function FilterRow({ label, onReset, children }: { label: string; onReset: () => void; children: ReactNode }) {
  return (
    <section aria-label={label} className={cn(card, "flex items-end gap-2.5 px-3 py-[11px]")}>
      <div className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fit,minmax(112px,1fr))] gap-2.5">{children}</div>
      <button
        type="button"
        onClick={onReset}
        aria-label={F.reset}
        title={F.reset}
        className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border bg-white hover:bg-[#FAF9F6]", LINE, MUTED, focusRing)}
      >
        <DashIcon name="reset" size={14} />
      </button>
    </section>
  );
}

/** Period, and the two dates for "Custom dates". */
export function PeriodFields({
  period,
  range,
  onChange,
}: {
  period: Filters["period"];
  range: { from: string; to: string };
  onChange: (patch: Pick<Filters, "period"> & Partial<Pick<Filters, "from" | "to">>) => void;
}) {
  return (
    <>
      <FilterSelect
        label={F.period}
        value={period}
        options={DASHBOARD_PERIODS.map((key) => ({ value: key, label: F.periods[key] }))}
        onChange={(value) => {
          const next = value as Filters["period"];
          onChange(next === "custom" ? { period: next, from: range.from, to: range.to } : { period: next });
        }}
      />
      {period === "custom" ? (
        <>
          <FilterDate label={F.from} value={range.from} onChange={(from) => from && from <= range.to && onChange({ period: "custom", from, to: range.to })} />
          <FilterDate label={F.to} value={range.to} onChange={(to) => to && to >= range.from && onChange({ period: "custom", from: range.from, to })} />
        </>
      ) : null}
    </>
  );
}

const toId = (value: string) => (value === "all" ? null : Number(value));

export function ReportFilters({
  filters,
  range,
  query,
  onChange,
  onReset,
}: {
  filters: Filters;
  range: { from: string; to: string };
  query: ReportQuery;
  onChange: (patch: Partial<Filters>) => void;
  onReset: () => void;
}) {
  const ws = useSellMore();
  const taxonomy = useTaxonomy(ws.siteOnly ? ws.currentSite?.siteId : null);
  useOrgStructureVersion();
  // Everyone who bought in this period, whichever buyer is chosen now. If it fails, the field still offers "All buyers".
  const others = useMemo<ReportQuery>(() => ({ ...query, buyer: undefined }), [query]);
  const buyers = useLoad(`buyers|${JSON.stringify(others)}`, () => getReport("buyers", { ...others, page: 1, pageSize: 100 }), { keepPrevious: true });
  const buyerOptions = (buyers.data?.rows ?? [])
    .map((row) => ({ value: row.id, label: row.name }))
    .sort((a, b) => a.label.localeCompare(b.label));
  if (filters.buyer && !buyerOptions.some((option) => option.value === filters.buyer)) {
    buyerOptions.unshift({ value: filters.buyer, label: T.chosenBuyer });
  }
  const units = (kind: "group" | "cluster" | "territory"): FilterOption[] => [
    { value: "all", label: F.all },
    ...listActiveUnits(kind)
      .filter((unit) => kind !== "cluster" || !filters.groupId || !unit.groupId || unit.groupId === String(filters.groupId))
      .filter((unit) => /^\d+$/.test(unit.id))
      .map((unit) => ({ value: unit.id, label: unit.name })),
  ];
  return (
    <FilterRow label={T.filters} onReset={onReset}>
      <PeriodFields period={filters.period} range={range} onChange={onChange} />
      {!ws.siteOnly && ws.sites.length > 1 ? (
        <FilterSelect
          label={F.site}
          value={String(filters.site)}
          options={[
            { value: "all", label: F.allSites(ws.sites.length) },
            ...ws.sites.map((site) => ({ value: String(site.siteId), label: site.name })),
          ]}
          onChange={(value) => onChange({ site: value === "all" ? "all" : Number(value) })}
        />
      ) : null}
      <FilterSelect
        label={F.category}
        value={filters.categoryKey ?? "all"}
        options={[
          { value: "all", label: F.all },
          ...(taxonomy?.categories ?? []).map((category) => ({ value: category.key, label: category.label })),
          { value: "NOT_HUMAN", label: T.notHuman },
        ]}
        onChange={(value) => onChange({ categoryKey: value === "all" ? null : value })}
      />
      <FilterSelect
        label={D08.buyer}
        value={filters.buyer ?? "all"}
        options={[{ value: "all", label: D08.allBuyers }, ...buyerOptions]}
        onChange={(value) => onChange({ buyer: value === "all" ? null : value })}
      />
      {ws.enterprise ? (
        <>
          <FilterSelect
            label={F.group}
            value={filters.groupId ? String(filters.groupId) : "all"}
            options={units("group")}
            onChange={(value) => onChange({ groupId: toId(value), clusterId: null })}
          />
          <FilterSelect
            label={F.territory}
            value={filters.territoryId ? String(filters.territoryId) : "all"}
            options={units("territory")}
            onChange={(value) => onChange({ territoryId: toId(value) })}
          />
          <FilterSelect
            label={F.cluster}
            value={filters.clusterId ? String(filters.clusterId) : "all"}
            options={units("cluster")}
            onChange={(value) => onChange({ clusterId: toId(value) })}
          />
        </>
      ) : null}
    </FilterRow>
  );
}
