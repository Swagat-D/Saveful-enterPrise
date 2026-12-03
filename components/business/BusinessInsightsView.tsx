"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowRight,
  BarChart3,
  ChevronDown,
  ClipboardList,
  Download,
  Heart,
  MapPin,
  PawPrint,
  Star,
  Store,
} from "lucide-react";
import { LISTING_ICONS } from "@/components/business/ListingIcon";
import { Fact, Kpi, KpiPanel, ListSkeleton, Segmented, UnderlineTabs, surface as card } from "@/components/business/kit";
import { ModuleUpsellNotice } from "@/components/business/ModuleUpsellNotice";
import { InsightsModuleLinks } from "@/components/consolidated/InsightsLinks";
import { FoodImpactView } from "@/components/mfc/FoodImpactView";
import { PortalPageHeader, PortalPageShell } from "@/components/ui/Portal";
import { Button } from "@/components/ui/button";
import { useBusinessSession } from "@/lib/businessAuth";
import { useEntitlements } from "@/lib/businessBilling";
import { getBusinessOrganisation } from "@/lib/businessApi";
import {
  EMPTY_IMPACT_STATS,
  buildChartSeries,
  canDownloadImpactReports,
  fetchAggregatedSiteImpact,
  fetchAggregatedSiteImpactByRange,
  fetchRecipientRows,
  filterLabel,
  foodKey,
  foodLabel,
  formatCollectionDate,
  getOrgTopFoods,
  getSiteTopFoods,
  hasAdvancedImpactAccess,
  isPresetActive,
  mapImpactToDisplayStats,
  parseSiteId,
  presetRange,
  rangeParamsFromFilter,
  resolveFoodSplit,
  siteIdsFromOrganisation,
  unwrapTopFoods,
  type ChartMetricKey,
  type ChartPeriod,
  type ImpactDisplayStats,
  type ImpactFilter,
  type RecipientRow,
  type SiteImpactResponse,
  type TopFoodItem,
} from "@/lib/businessImpact";
import { isModuleLocked } from "@/lib/businessPlanCopy";
import { downloadImpactExcel, downloadImpactPdf } from "@/lib/businessImpactReport";
import { IMPACT } from "@/lib/impact";
import { useMfcGate } from "@/lib/mfc/hooks";
import { cn } from "@/lib/utils";
import { bizPath } from "@/lib/businessPaths";

// ─── Tokens ──────────────────────────────────────────────────────────────────

/**
 * Data colours, validated as a pair (dataviz validator, light surface): both clear the chroma and
 * lightness checks; their colour-blind separation is in the 6–8 band, so the split always carries
 * text labels and a legend as well (never colour alone).
 */
const DATA = { people: "#2E8B57", animals: "#D9751A", grid: "#EFEDE6", axis: "#8A877F" } as const;

type Tab = "connect" | "food-count";
type PeriodKey = "7" | "30" | "90" | "all" | "custom";

const PERIODS: { key: PeriodKey; label: string; short: string }[] = [
  { key: "7", label: "Last 7 days", short: "7 days" },
  { key: "30", label: "Last 30 days", short: "30 days" },
  { key: "90", label: "Last 90 days", short: "90 days" },
  { key: "all", label: "All time", short: "All time" },
  { key: "custom", label: "Custom range", short: "Custom" },
];
const TIME_RANGES: { key: ChartPeriod; label: string }[] = [
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "year", label: "Year" },
];
const IMPACT_METRICS: { key: ChartMetricKey; label: string; suffix?: string }[] = [
  { key: "food", label: "Food", suffix: "kg" },
  { key: "meals", label: "Meals" },
  { key: "co2", label: "CO₂", suffix: "kg" },
  { key: "collections", label: "Collections" },
];

function formatNumber(value: number, digits?: number) {
  return value.toLocaleString("en-US", digits != null ? { maximumFractionDigits: digits } : undefined);
}

function periodKeyFor(filter: ImpactFilter): PeriodKey {
  if (filter.mode === "all_time") return "all";
  for (const days of [7, 30, 90] as const) if (isPresetActive(filter, days)) return String(days) as PeriodKey;
  return "custom";
}

function toToday() {
  return presetRange(1).endDate;
}

// ─── Page ────────────────────────────────────────────────────────────────────

/** Insights: Saveful Connect (redistribution impact) and Make Food Count (food tracking), one page, two tabs. */
export function BusinessInsightsView() {
  const user = useBusinessSession();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { entitlements } = useEntitlements();
  const mfc = useMfcGate();
  const connectLocked = isModuleLocked(entitlements, "CONNECT");
  const mfcOffered = !mfc.hidden;

  const requested = params.get("tab");
  const tab: Tab =
    mfcOffered && (requested === "food-count" || (requested == null && connectLocked && !mfc.locked)) ? "food-count" : "connect";
  const setTab = (next: Tab) => {
    const query = new URLSearchParams(params.toString());
    if (next === "connect") query.delete("tab");
    else query.set("tab", next);
    query.delete("view");
    const qs = query.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const connect = useConnectInsights(tab === "connect" && !connectLocked);

  if (!user) return null;

  const showReport = tab === "connect" && !connectLocked && canDownloadImpactReports(entitlements);
  const isFarm = user.role === "farm_business";

  return (
    <PortalPageShell>
      <PortalPageHeader
        title={isFarm ? "Impact" : "Insights"}
        description={
          tab === "connect"
            ? "The difference your surplus makes — food redistributed, meals created and emissions avoided."
            : "What your sites recorded, what was recovered and where it went."
        }
        actions={
          tab === "connect" ? (
            showReport ? (
              <ImpactReportDownload
                stats={connect.stats}
                filter={connect.filter}
                filterLabel={connect.periodLabel}
                siteId={connect.siteId}
                siteLabel={connect.selectedSiteLabel}
                organisationName={user.organization}
                orgId={user.organisationId}
                isFarm={isFarm}
              />
            ) : null
          ) : !mfc.locked ? (
            <Button href={bizPath("/business/food-count")}>
              <ClipboardList className="h-4 w-4" />
              Record food waste
            </Button>
          ) : null
        }
      />

      {mfcOffered ? (
        <UnderlineTabs
          label="Insights"
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "connect", label: "Saveful Connect", icon: <Store className="h-4 w-4" /> },
            { key: "food-count", label: "Make Food Count", icon: <ClipboardList className="h-4 w-4" />, locked: mfc.locked },
          ]}
        />
      ) : null}

      {tab === "connect" ? (
        connectLocked ? (
          <ModuleUpsellNotice module="CONNECT" canManage={Boolean(user.isSuperAdmin)} />
        ) : (
          <ConnectPanel state={connect} orgId={user.organisationId} />
        )
      ) : mfc.locked ? (
        <ModuleUpsellNotice module="MFC" canManage={Boolean(user.isSuperAdmin)} />
      ) : (
        <div className="flex flex-col gap-4">
          <FoodImpactView embedded initialView={params.get("view")} />
        </div>
      )}
    </PortalPageShell>
  );
}

// ─── Saveful Connect data ────────────────────────────────────────────────────

function useConnectInsights(enabled: boolean) {
  const user = useBusinessSession();
  const { entitlements } = useEntitlements();
  const [sites, setSites] = useState<Array<{ id: number; name: string }>>([]);
  const [pickedSiteId, setSiteId] = useState<number | null>(null);
  // The Enterprise site workspace reports on the site chosen in its top bar.
  const workspaceSite = user?.workspace === "site" ? user.siteId ?? null : null;
  const siteId = workspaceSite ?? pickedSiteId;
  const [filter, setFilter] = useState<ImpactFilter>({ mode: "all_time" });
  const [periodKey, setPeriodKey] = useState<PeriodKey>("all");
  const [stats, setStats] = useState<ImpactDisplayStats>(EMPTY_IMPACT_STATS);
  const [chartImpact, setChartImpact] = useState<SiteImpactResponse | null>(null);
  const [range, setRange] = useState<ChartPeriod>("month");
  const [metric, setMetric] = useState<ChartMetricKey>("food");
  const [statsFor, setStatsFor] = useState<string | null>(null);
  const [chartFor, setChartFor] = useState<string | null>(null);
  const [sitesReady, setSitesReady] = useState(false);

  const preferOrgScope = user?.orgType === "BUSINESS_MULTI" || user?.orgType === "FARMER_PRODUCER";
  // Each load records the request it answered; loading is "the latest answer is not for this request".
  const statsKey = JSON.stringify([siteId, filter]);
  const chartKey = JSON.stringify([siteId, range, sites.length]);
  const loading = statsFor !== statsKey;
  const chartLoading = !sitesReady || chartFor !== chartKey;
  const periodLabel = filterLabel(filter);
  const selectedSiteLabel =
    siteId == null
      ? sites.length > 1
        ? "All sites"
        : sites[0]?.name ?? null
      : sites.find((site) => site.id === siteId)?.name ?? `Site ${siteId}`;

  useEffect(() => {
    if (!user || !enabled) return;
    let cancelled = false;
    if (workspaceSite != null) {
      void Promise.resolve().then(() => {
        if (cancelled) return;
        setSites([{ id: workspaceSite, name: user.organization }]);
        setSitesReady(true);
      });
      return () => {
        cancelled = true;
      };
    }
    void getBusinessOrganisation()
      .then((payload) => {
        if (cancelled) return;
        setSites(
          (payload.sites ?? [])
            .map((site) => {
              const id = parseSiteId(site.id);
              return id ? { id, name: site.siteName || `Site ${id}` } : null;
            })
            .filter((row): row is { id: number; name: string } => row != null),
        );
      })
      .catch(() => {
        if (!cancelled) setSites([]);
      })
      .finally(() => {
        if (!cancelled) setSitesReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user, enabled, workspaceSite]);

  useEffect(() => {
    if (!user || !enabled) return;
    if (filter.mode === "custom" && (!filter.startDate || !filter.endDate)) return;
    let cancelled = false;
    const load = async () => {
      const orgSites = await getBusinessOrganisation().catch(() => ({ sites: [] as Array<{ id: number }> }));
      const ids = siteId != null ? [siteId] : siteIdsFromOrganisation(orgSites.sites, user);
      const options = { orgId: user.organisationId, preferOrgScope };
      const impact =
        filter.mode === "all_time"
          ? await fetchAggregatedSiteImpact(ids, "lifetime", options)
          : await fetchAggregatedSiteImpactByRange(ids, { startDate: filter.startDate!, endDate: filter.endDate! }, options);
      if (!cancelled) setStats(mapImpactToDisplayStats(impact));
    };
    void load()
      .catch(() => {
        if (!cancelled) setStats(EMPTY_IMPACT_STATS);
      })
      .finally(() => {
        if (!cancelled) setStatsFor(statsKey);
      });
    return () => {
      cancelled = true;
    };
  }, [user, siteId, filter, preferOrgScope, enabled, statsKey]);

  useEffect(() => {
    if (!user || !sitesReady || !enabled) return;
    let cancelled = false;
    const ids = siteId != null ? [siteId] : sites.map((site) => site.id);
    void fetchAggregatedSiteImpact(ids, range, { orgId: user.organisationId, preferOrgScope })
      .then((chart) => {
        if (!cancelled) setChartImpact(chart);
      })
      .catch(() => {
        if (!cancelled) setChartImpact(null);
      })
      .finally(() => {
        if (!cancelled) setChartFor(chartKey);
      });
    return () => {
      cancelled = true;
    };
  }, [user, siteId, range, preferOrgScope, sites, sitesReady, enabled, chartKey]);

  const choosePeriod = (key: PeriodKey) => {
    setPeriodKey(key);
    if (key === "all") setFilter({ mode: "all_time" });
    else if (key === "custom") setFilter((current) => (current.mode === "custom" ? current : { mode: "custom", ...presetRange(30) }));
    else setFilter({ mode: "custom", ...presetRange(Number(key)) });
  };

  return {
    sites,
    siteId,
    setSiteId,
    filter,
    setFilter,
    periodKey: periodKey === "custom" ? "custom" : periodKeyFor(filter),
    choosePeriod,
    periodLabel,
    selectedSiteLabel,
    stats,
    loading,
    chartImpact,
    chartLoading,
    range,
    setRange,
    metric,
    setMetric,
    advanced: hasAdvancedImpactAccess(entitlements),
  };
}

type ConnectState = ReturnType<typeof useConnectInsights>;

// ─── Saveful Connect panel ───────────────────────────────────────────────────

function ConnectPanel({ state, orgId }: { state: ConnectState; orgId: number }) {
  const { stats, loading } = state;
  const partnersLabel = stats.mode === "RECEIVER" ? "Donors" : "Charities";
  const series = useMemo(() => buildChartSeries(state.chartImpact, state.metric), [state.chartImpact, state.metric]);

  return (
    <div className="flex flex-col gap-5">
      <FilterBar state={state} />

      <KpiPanel
        label="Impact summary"
        facts={
          <>
            <Fact label="Collections" value={formatNumber(stats.collectionsCompleted)} loading={loading} />
            <Fact label={partnersLabel} value={formatNumber(stats.partnersSupported)} loading={loading} />
            <Fact
              label="Rating"
              value={stats.rating != null ? `${stats.rating}` : "—"}
              suffix={stats.rating != null ? <Star className="h-3.5 w-3.5 fill-[#E8A317] text-[#E8A317]" /> : null}
              loading={loading}
            />
          </>
        }
      >
        <Kpi icon={LISTING_ICONS.items} label="Food redistributed" value={formatNumber(stats.redistributedKg, 1)} unit="kg" loading={loading} />
        <Kpi icon={LISTING_ICONS.meals} label="Meals created" value={formatNumber(stats.mealsCreated)} loading={loading} />
        <Kpi icon={LISTING_ICONS.impact} label="CO₂ avoided" value={formatNumber(stats.co2AvoidedKg, 1)} unit="kg" loading={loading} />
        <Kpi icon={LISTING_ICONS.money} label="Food value saved" value={`$${formatNumber(stats.foodSavedMoney, 0)}`} loading={loading} />
      </KpiPanel>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <ImpactChart state={state} series={series} />
        <div className="flex flex-col gap-5">
          <SplitPanel stats={stats} loading={loading} />
          <PerCollection stats={stats} loading={loading} />
        </div>
      </div>

      {state.advanced ? (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <TopFoods key={`foods:${JSON.stringify([state.filter, state.siteId])}`} filter={state.filter} siteId={state.siteId} orgId={orgId} peoplePercent={stats.peoplePercent} animalPercent={stats.animalPercent} />
          <Recipients key={`partners:${JSON.stringify([state.filter, state.siteId])}`} filter={state.filter} filterLabel={state.periodLabel} siteId={state.siteId} orgId={orgId} mode={stats.mode} />
        </div>
      ) : (
        <div className={cn(card, "flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center sm:justify-between")}>
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-saveful-green/10 text-saveful-green">
              <BarChart3 className="h-5 w-5" />
            </span>
            <div>
              <p className="font-saveful-semibold text-[15px] text-[#1A1A1B]">See which foods and partners make the difference</p>
              <p className="mt-0.5 font-saveful text-sm text-[#6B6A65]">
                Top foods, the charities you donated to and downloadable reports are on Plus, Multi-site and Enterprise plans.
              </p>
            </div>
          </div>
          <Button variant="secondary" href={bizPath("/business/plans")} className="shrink-0">
            Compare plans
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      <InsightsModuleLinks />

      <p className="font-saveful text-xs leading-relaxed text-[#8A877F]">
        How we calculate: 1 meal = {IMPACT.MEAL_WEIGHT_KG} kg · CO₂ avoided = {IMPACT.CO2_PER_KG} kg per kg recovered · food value = $
        {IMPACT.FOOD_VALUE_PER_KG} per kg.
      </p>
    </div>
  );
}

function FilterBar({ state }: { state: ConnectState }) {
  const { filter, setFilter } = state;
  const custom = state.periodKey === "custom";
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {state.sites.length > 1 ? (
          <label className="relative inline-flex h-9 min-w-0 items-center">
            <MapPin className="pointer-events-none absolute left-3 h-4 w-4 text-saveful-green" />
            <select
              aria-label="Site"
              value={state.siteId ?? ""}
              onChange={(event) => state.setSiteId(event.target.value ? Number(event.target.value) : null)}
              className="h-9 w-full appearance-none rounded-lg border border-[#D6D2C8] bg-white pl-9 pr-9 font-saveful-semibold text-sm text-[#1A1A1B] shadow-sm outline-none transition focus:border-saveful-green focus:ring-2 focus:ring-saveful-green/15 sm:w-auto"
            >
              <option value="">All sites</option>
              {state.sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-[#8A877F]" />
          </label>
        ) : state.sites[0] ? (
          <span className="inline-flex h-9 items-center gap-1.5 font-saveful-semibold text-sm text-[#1A1A1B]">
            <MapPin className="h-4 w-4 text-saveful-green" />
            {state.sites[0].name}
          </span>
        ) : null}

        <Segmented
          label="Period"
          className="self-start"
          value={state.periodKey}
          onChange={state.choosePeriod}
          options={PERIODS.map((period) => ({ key: period.key, label: period.short }))}
        />

        {custom ? (
          <div className="flex items-center gap-2">
            <DateInput
              label="From"
              value={filter.startDate ?? ""}
              onChange={(startDate) => {
                const endDate = filter.endDate && filter.endDate < startDate ? startDate : filter.endDate || toToday();
                setFilter({ mode: "custom", startDate, endDate });
              }}
            />
            <span className="text-sm text-[#8A877F]">–</span>
            <DateInput
              label="To"
              value={filter.endDate ?? ""}
              onChange={(endDate) => {
                const startDate = !filter.startDate || filter.startDate > endDate ? endDate : filter.startDate;
                setFilter({ mode: "custom", startDate, endDate });
              }}
            />
          </div>
        ) : null}
      </div>
      <p className="font-saveful text-[13px] text-[#6B6A65] lg:text-right">
        {state.selectedSiteLabel ? `${state.selectedSiteLabel} · ` : ""}
        {state.periodLabel.replace("→", "–")}
      </p>
    </div>
  );
}

function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <input
      type="date"
      aria-label={label}
      value={value}
      max={toToday()}
      onChange={(event) => event.target.value && onChange(event.target.value)}
      className="h-9 min-w-0 rounded-lg border border-[#D6D2C8] bg-white px-2.5 font-saveful text-sm text-[#1A1A1B] shadow-sm outline-none focus:border-saveful-green focus:ring-2 focus:ring-saveful-green/15"
    />
  );
}

function ImpactChart({ state, series }: { state: ConnectState; series: Array<{ label: string; value: number }> }) {
  const active = IMPACT_METRICS.find((item) => item.key === state.metric);
  const total = series.reduce((sum, point) => sum + (Number(point.value) || 0), 0);
  return (
    <section className={cn(card, "flex min-w-0 flex-col gap-4 p-4 sm:p-5")}>
      <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <h2 className="font-saveful-bold text-base text-[#1A1A1B]">Impact over time</h2>
          <p className="mt-0.5 font-saveful text-[13px] text-[#6B6A65]">
            {state.chartLoading
              ? "Loading…"
              : `${formatNumber(total, 1)}${active?.suffix ? ` ${active.suffix}` : ""} ${active?.label === "Food" ? "of food" : active?.label?.toLowerCase() ?? ""} by ${state.range}`}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap xl:justify-end">
          <Segmented size="sm" label="Measure" options={IMPACT_METRICS} value={state.metric} onChange={state.setMetric} />
          <Segmented size="sm" label="Group by" options={TIME_RANGES} value={state.range} onChange={state.setRange} />
        </div>
      </div>
      <div className="relative h-64">
        {state.chartLoading ? <div className="absolute inset-0 animate-pulse rounded-xl bg-[#F6F5F1]" /> : null}
        {!state.chartLoading && series.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#E2DFD6] text-center">
            <p className="font-saveful-semibold text-sm text-[#1A1A1B]">No collections in this period yet</p>
            <p className="max-w-xs font-saveful text-[13px] text-[#6B6A65]">Your impact appears here as partners collect what you list.</p>
          </div>
        ) : null}
        {!state.chartLoading && series.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="insightsArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={DATA.people} stopOpacity={0.16} />
                  <stop offset="100%" stopColor={DATA.people} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={DATA.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: DATA.axis }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
              <YAxis
                tick={{ fontSize: 11, fill: DATA.axis }}
                axisLine={false}
                tickLine={false}
                width={52}
                allowDecimals={false}
                tickFormatter={(value: number) => (value >= 10000 ? `${Math.round(value / 1000)}K` : formatNumber(value))}
              />
              <Tooltip
                cursor={{ stroke: "#C9C5BB", strokeWidth: 1 }}
                content={({ active: on, payload, label }) =>
                  on && payload?.length ? (
                    <div className="rounded-lg border border-[#E7E4DC] bg-white px-3 py-2 shadow-[0_8px_24px_rgba(16,24,40,0.12)]">
                      <p className="font-saveful text-xs text-[#6B6A65]">{label}</p>
                      <p className="mt-0.5 font-saveful-bold text-sm tabular-nums text-[#1A1A1B]">
                        {formatNumber(Number(payload[0].value ?? 0), 1)}
                        {active?.suffix ? ` ${active.suffix}` : ""} <span className="font-saveful text-[#6B6A65]">{active?.label.toLowerCase()}</span>
                      </p>
                    </div>
                  ) : null
                }
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={DATA.people}
                strokeWidth={2}
                fill="url(#insightsArea)"
                activeDot={{ r: 4.5, fill: DATA.people, stroke: "#fff", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : null}
      </div>
    </section>
  );
}

function SplitPanel({ stats, loading }: { stats: ImpactDisplayStats; loading: boolean }) {
  const total = stats.peopleKg + stats.animalKg;
  const rows = [
    { key: "people", label: "For people", sub: "Food donated to charities", kg: stats.peopleKg, pct: stats.peoplePercent, color: DATA.people, icon: <Heart className="h-4 w-4" /> },
    { key: "animals", label: "For animals", sub: "Feed provided to farms", kg: stats.animalKg, pct: stats.animalPercent, color: DATA.animals, icon: <PawPrint className="h-4 w-4" /> },
  ];
  return (
    <section className={cn(card, "flex flex-col gap-4 p-4 sm:p-5")}>
      <div>
        <h2 className="font-saveful-bold text-base text-[#1A1A1B]">Where it went</h2>
        <p className="mt-0.5 font-saveful text-[13px] text-[#6B6A65]">
          {loading ? "Loading…" : total > 0 ? `${formatNumber(total, 1)} kg redistributed` : "Nothing collected in this period yet"}
        </p>
      </div>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full bg-[#F1F0EB]" role="img" aria-label={`For people ${stats.peoplePercent}%, for animals ${stats.animalPercent}%`}>
        {!loading && total > 0
          ? rows
              .filter((row) => row.kg > 0)
              .map((row) => <div key={row.key} style={{ flexGrow: row.kg, backgroundColor: row.color }} className="h-full first:rounded-l-full last:rounded-r-full" />)
          : null}
      </div>
      <ul className="flex flex-col divide-y divide-[#ECE9E1]">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${row.color}14`, color: row.color }}>
              {row.icon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 font-saveful-semibold text-sm text-[#1A1A1B]">
                <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: row.color }} aria-hidden />
                {row.label}
              </p>
              <p className="truncate font-saveful text-xs text-[#6B6A65]">{row.sub}</p>
            </div>
            <div className="text-right">
              <p className="font-saveful-bold text-sm tabular-nums text-[#1A1A1B]">{loading ? "—" : `${formatNumber(row.kg, 1)} kg`}</p>
              <p className="font-saveful text-xs tabular-nums text-[#6B6A65]">{loading ? "" : `${row.pct}%`}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Averages over completed collections: what one pickup typically moves. */
function PerCollection({ stats, loading }: { stats: ImpactDisplayStats; loading: boolean }) {
  const n = stats.collectionsCompleted;
  const rows = [
    { label: "Food", value: n ? `${formatNumber(stats.redistributedKg / n, 1)} kg` : "—" },
    { label: "Meals", value: n ? formatNumber(stats.mealsCreated / n, 0) : "—" },
    { label: "CO₂ avoided", value: n ? `${formatNumber(stats.co2AvoidedKg / n, 1)} kg` : "—" },
  ];
  return (
    <section className={cn(card, "flex flex-col gap-3 p-4 sm:p-5")}>
      <div>
        <h2 className="font-saveful-bold text-base text-[#1A1A1B]">An average collection</h2>
        <p className="mt-0.5 font-saveful text-[13px] text-[#6B6A65]">
          {loading ? "Loading…" : n ? `Across ${formatNumber(n)} completed ${n === 1 ? "collection" : "collections"}` : "Appears after your first collection"}
        </p>
      </div>
      <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-[#ECE9E1] bg-[#ECE9E1]">
        {rows.map((row) => (
          <div key={row.label} className="bg-[#FBFAF7] px-3 py-2.5">
            <dt className="font-saveful text-xs text-[#6B6A65]">{row.label}</dt>
            <dd className="font-saveful-bold text-[15px] tabular-nums text-[#1A1A1B]">{loading ? "—" : row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ─── Top foods ───────────────────────────────────────────────────────────────

function TopFoods({
  filter,
  siteId,
  orgId,
  peoplePercent,
  animalPercent,
}: {
  filter: ImpactFilter;
  siteId: number | null;
  orgId: number;
  peoplePercent: number;
  animalPercent: number;
}) {
  const [foods, setFoods] = useState<TopFoodItem[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const range = rangeParamsFromFilter(filter);
    void (siteId != null ? getSiteTopFoods(siteId, range) : getOrgTopFoods(orgId, range))
      .then((payload) => {
        if (cancelled) return;
        const next = unwrapTopFoods(payload).slice(0, 5);
        setFoods(next);
      })
      .catch(() => {
        if (cancelled) return;
        setFoods([]);
        setError("We couldn't load your top foods.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filter, siteId, orgId]);

  const max = Math.max(0, ...foods.map((food) => Number(food.totalKg) || 0));
  const total = foods.reduce((sum, food) => sum + (Number(food.totalKg) || 0), 0);

  return (
    <section className={cn(card, "flex flex-col p-4 sm:p-5")}>
      <div className="mb-4">
        <h2 className="font-saveful-bold text-base text-[#1A1A1B]">Top foods</h2>
        <p className="mt-0.5 font-saveful text-[13px] text-[#6B6A65]">
          {foods.length ? `Part of the ${formatNumber(total, 1)} kg you redistributed — not extra.` : "What you redistribute most."}
        </p>
      </div>
      {loading ? <ListSkeleton /> : null}
      {!loading && foods.length === 0 ? <EmptyLine text={error || "No foods redistributed in this period yet."} /> : null}
      {!loading && foods.length ? (
        <ol className="flex flex-col">
          {foods.map((food, index) => {
            const key = foodKey(food);
            const open = key === selectedKey;
            const split = resolveFoodSplit(food, peoplePercent, animalPercent);
            const co2 = food.co2AvoidedKg != null ? Number(food.co2AvoidedKg) : Math.round(food.totalKg * IMPACT.CO2_PER_KG * 100) / 100;
            return (
              <li key={key} className="border-t border-[#ECE9E1] first:border-t-0">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setSelectedKey(open ? null : key)}
                  className="flex w-full items-center gap-3 py-3 text-left"
                >
                  <span className="w-5 shrink-0 font-saveful-semibold text-xs tabular-nums text-[#8A877F]">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="truncate font-saveful-semibold text-sm text-[#1A1A1B]">{foodLabel(food)}</p>
                      <p className="shrink-0 font-saveful-bold text-sm tabular-nums text-[#1A1A1B]">{formatNumber(food.totalKg, 1)} kg</p>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#F1F0EB]">
                      <div className="h-full rounded-full" style={{ width: `${max ? Math.max(2, (food.totalKg / max) * 100) : 0}%`, backgroundColor: DATA.people }} />
                    </div>
                  </div>
                  <ChevronDown className={cn("h-4 w-4 shrink-0 text-[#8A877F] transition-transform", open && "rotate-180")} />
                </button>
                {open ? (
                  <div className="mb-3 ml-8 grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-[#ECE9E1] bg-[#ECE9E1]">
                    <MiniStat label="CO₂ avoided" value={`${formatNumber(co2, 1)} kg`} />
                    <MiniStat label="For people" value={`${split.peoplePercent}%`} dot={DATA.people} />
                    <MiniStat label="For animals" value={`${split.animalPercent}%`} dot={DATA.animals} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}
    </section>
  );
}

function MiniStat({ label, value, dot }: { label: string; value: string; dot?: string }) {
  return (
    <div className="bg-[#FBFAF7] px-3 py-2">
      <p className="flex items-center gap-1.5 font-saveful text-[11px] text-[#6B6A65]">
        {dot ? <span className="h-1.5 w-1.5 rounded-sm" style={{ backgroundColor: dot }} aria-hidden /> : null}
        {label}
      </p>
      <p className="font-saveful-bold text-sm tabular-nums text-[#1A1A1B]">{value}</p>
    </div>
  );
}

// ─── Recipients ──────────────────────────────────────────────────────────────

function Recipients({
  filter,
  filterLabel: period,
  siteId,
  orgId,
  mode,
}: {
  filter: ImpactFilter;
  filterLabel?: string;
  siteId: number | null;
  orgId: number;
  mode: "DONOR" | "RECEIVER";
}) {
  const [rows, setRows] = useState<RecipientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const isReceiver = mode === "RECEIVER";

  useEffect(() => {
    let cancelled = false;
    void fetchRecipientRows({ filter, siteId, orgId })
      .then((next) => {
        if (!cancelled) setRows(next);
      })
      .catch((err) => {
        if (cancelled) return;
        setRows([]);
        setError(err instanceof Error ? err.message : "We couldn't load your partners.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filter, siteId, orgId]);

  const totalKg = rows.reduce((sum, row) => sum + row.totalKg, 0);
  const collections = rows.reduce((sum, row) => sum + row.collections, 0);
  const visible = showAll ? rows : rows.slice(0, 5);

  return (
    <section className={cn(card, "flex flex-col p-4 sm:p-5")}>
      <div className="mb-4">
        <h2 className="font-saveful-bold text-base text-[#1A1A1B]">{isReceiver ? "Collected from" : "Donated to"}</h2>
        <p className="mt-0.5 font-saveful text-[13px] text-[#6B6A65]">
          {rows.length
            ? `${formatNumber(rows.length)} ${rows.length === 1 ? "partner" : "partners"} · ${formatNumber(totalKg, 1)} kg across ${collections} ${collections === 1 ? "collection" : "collections"}`
            : isReceiver
              ? "Businesses you collected from"
              : `Charities and farms that collected your food${period ? ` · ${period.replace("→", "–")}` : ""}`}
        </p>
      </div>
      {loading ? <ListSkeleton /> : null}
      {!loading && rows.length === 0 ? (
        <EmptyLine
          text={
            error ||
            (isReceiver ? "No collections in this period yet." : "No completed collections yet. Partners appear here once they collect your food.")
          }
        />
      ) : null}
      {!loading && rows.length ? (
        <ul className="flex flex-col">
          {visible.map((row) => {
            const open = expandedKey === row.key;
            const last = formatCollectionDate(row.lastCollectionAt);
            const color = row.kind === "animals" ? DATA.animals : DATA.people;
            return (
              <li key={row.key} className="border-t border-[#ECE9E1] first:border-t-0">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setExpandedKey(open ? null : row.key)}
                  className="flex w-full items-center gap-3 py-3 text-left"
                >
                  {row.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={row.logoUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-black/5" />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `${color}14`, color }}>
                      {row.kind === "animals" ? <PawPrint className="h-4 w-4" /> : <Heart className="h-4 w-4" />}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-saveful-semibold text-sm text-[#1A1A1B]">{row.name}</p>
                    <p className="truncate font-saveful text-xs text-[#6B6A65]">
                      {row.collections} {row.collections === 1 ? "collection" : "collections"}
                      {last ? ` · last ${last}` : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-saveful-bold text-sm tabular-nums text-[#1A1A1B]">{formatNumber(row.totalKg, 1)} kg</p>
                    {row.sharePercent > 0 ? <p className="font-saveful text-xs tabular-nums text-[#6B6A65]">{row.sharePercent}%</p> : null}
                  </div>
                  <ChevronDown className={cn("h-4 w-4 shrink-0 text-[#8A877F] transition-transform", open && "rotate-180")} />
                </button>
                {open ? (
                  <div className="mb-3 ml-12 flex flex-col gap-3">
                    <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-[#ECE9E1] bg-[#ECE9E1]">
                      <MiniStat label="Meals" value={formatNumber(row.mealsCreated)} />
                      <MiniStat label="CO₂ avoided" value={`${formatNumber(row.co2AvoidedKg, 1)} kg`} />
                      <MiniStat label="Collections" value={formatNumber(row.collections)} />
                    </div>
                    {row.foods.length ? (
                      <ul className="flex flex-col gap-1">
                        {row.foods.slice(0, 6).map((food) => (
                          <li key={`${row.key}:${food.name}`} className="flex items-center justify-between gap-2 font-saveful text-xs">
                            <span className="truncate text-[#4F4E4A]">
                              {food.name}
                              {food.category ? <span className="text-[#8A877F]"> · {food.category}</span> : null}
                            </span>
                            <span className="font-saveful-semibold tabular-nums text-[#1A1A1B]">{formatNumber(food.totalKg, 1)} kg</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="font-saveful text-xs text-[#8A877F]">No food-type breakdown recorded for these collections.</p>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {rows.length > 5 ? (
        <button
          type="button"
          onClick={() => setShowAll((current) => !current)}
          className="mt-2 inline-flex items-center gap-1 self-start font-saveful-semibold text-sm text-saveful-green hover:underline"
        >
          {showAll ? "Show fewer" : `Show all ${formatNumber(rows.length)} partners`}
          <ChevronDown className={cn("h-4 w-4 transition-transform", showAll && "rotate-180")} />
        </button>
      ) : null}
    </section>
  );
}

function EmptyLine({ text }: { text: string }) {
  return <p className="rounded-xl border border-dashed border-[#E2DFD6] px-4 py-8 text-center font-saveful text-sm text-[#6B6A65]">{text}</p>;
}

// ─── Report download ─────────────────────────────────────────────────────────

function ImpactReportDownload({
  stats,
  filter,
  filterLabel: period,
  siteId,
  siteLabel,
  organisationName,
  orgId,
  isFarm,
}: {
  stats: ImpactDisplayStats;
  filter: ImpactFilter;
  filterLabel: string;
  siteId: number | null;
  siteLabel: string | null;
  organisationName: string;
  orgId: number;
  isFarm?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const reportProps = { stats, filter, filterLabel: period, siteId, siteLabel, organisationName, isFarm };

  const exportReport = async (format: "pdf" | "excel") => {
    setExporting(true);
    setOpen(false);
    try {
      if (format === "pdf") await downloadImpactPdf(reportProps, orgId);
      else await downloadImpactExcel(reportProps, orgId);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="relative">
      <Button disabled={exporting} onClick={() => setOpen((current) => !current)} aria-expanded={open} className="w-full">
        <Download className="h-4 w-4" />
        {exporting ? "Preparing…" : "Download report"}
        <ChevronDown className="h-3.5 w-3.5 opacity-80" />
      </Button>
      {open ? (
        <div className="absolute right-0 z-30 mt-1.5 w-72 overflow-hidden rounded-xl border border-[#E7E4DC] bg-white p-1 shadow-[0_12px_40px_rgba(16,24,40,0.14)]">
          {[
            { key: "pdf" as const, title: "PDF report", body: "Formatted summary with partner and food tables." },
            { key: "excel" as const, title: "Excel spreadsheet", body: "Impact, partner and food sheets to analyse further." },
          ].map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => void exportReport(option.key)}
              className="flex w-full flex-col rounded-lg px-3 py-2.5 text-left transition hover:bg-[#F6F5F1]"
            >
              <span className="font-saveful-semibold text-sm text-[#1A1A1B]">{option.title}</span>
              <span className="font-saveful text-xs text-[#6B6A65]">{option.body}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
