"use client";

/**
 * D10 Marketplace: filters with counts, search, sort, cards, and stock by area. Everything the buyer chose is in the
 * address. A hidden seller appears only as the server describes it, with a suburb and a distance (R-SM-MKT-04).
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Bookmark, ListFilter, MapPin, Search, ScrollText, ShieldCheck } from "lucide-react";
import { DashIcon, INK, LINE, MUTED, card } from "@/components/savers/dashboard/kit";
import { SellMoreGate } from "@/components/sell-more/Gate";
import {
  ActionError,
  focusRing,
  Loaded,
  Pager,
  ProductImage,
  SmButton,
  SmCheckbox,
  SmDialog,
  SmEmpty,
  SmField,
  SmInput,
  SmLink,
  SmNotice,
  SmPage,
  textLink,
  useDone,
} from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { BuyingFor, BuyTabs } from "@/components/sell-more/trade/BuyTabs";
import { useAction } from "@/components/sell-more/useAction";
import { useLoad } from "@/components/sell-more/useLoad";
import { enumLabel } from "@/lib/savers/taxonomy";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { DELIVERY_LABEL_BUYER, FORMAT_LABEL, numberText, partyName, partyPlace, priceText, STATE_NAME } from "@/lib/sell-more/format";
import {
  DELIVERIES,
  DISTANCES,
  FORMATS,
  hasFilters,
  marketQueryString,
  NO_FILTERS,
  parseMarketFilters,
  SORTS,
  STORAGE,
  toMarketQuery,
  toSavedFilters,
  type MarketFilters,
} from "@/lib/sell-more/marketFilters";
import { createSavedSearch, searchMarket } from "@/lib/sellMoreApi";
import type { Facet, MarketCard, MarketResponse, MarketSort } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

/** D10, verbatim. */
const D10 = {
  crumbs: ["Dashboard", "Sell More", "Marketplace"],
  title: "Sell More marketplace",
  subtitle: "Surplus stock from verified food businesses. Prices exclude GST and freight.",
  purchases: "My purchases",
  filters: "Filters",
  clear: "Clear",
  category: "Category",
  distance: "Distance",
  within: (km: number) => `Within ${km} km`,
  buyBy: "Buy by",
  storage: "Storage",
  delivery: "Delivery",
  sort: { NEAREST: "nearest" } as Partial<Record<MarketSort, string>>,
  viewBuy: "View & buy",
  offer: "Make an offer",
  below: (percent: number) => `${percent}% below wholesale`,
};
const T = sellMoreCopy.buy;

export function MarketScreen() {
  const ws = useSellMore();
  return (
    <SmPage
      crumbs={[{ label: D10.crumbs[0], href: ws.homeHref }, { label: D10.crumbs[1], href: ws.href() }, { label: D10.crumbs[2] }]}
      title={D10.title}
      subtitle={D10.subtitle}
      actions={
        <>
          <BuyingFor />
          <SmLink href={ws.href("/purchases")} icon={<DashIcon name="box" size={14} />}>
            {D10.purchases}
          </SmLink>
        </>
      }
    >
      <BuyTabs value="market" />
      <SellMoreGate need="buy">
        <Market />
      </SellMoreGate>
    </SmPage>
  );
}

function Market() {
  const ws = useSellMore();
  const router = useRouter();
  const params = useSearchParams();
  const query = params.toString();
  const filters = useMemo(() => parseMarketFilters(new URLSearchParams(query)), [query]);
  const siteId = ws.currentSite?.siteId;
  const request = toMarketQuery(filters, siteId);
  const state = useLoad<MarketResponse>(JSON.stringify(request), () => searchMarket(request), { keepPrevious: true });
  const [showFilters, setShowFilters] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useDone();

  const update = useCallback(
    (patch: Partial<MarketFilters>) => {
      const next = { ...filters, page: 1, ...patch };
      router.replace(`${ws.href("/market")}${marketQueryString(next)}`, { scroll: false });
    },
    [filters, router, ws],
  );

  // Typing waits a moment before it searches; clearing the filters or going back updates the box.
  const [text, setText] = useState(filters.q);
  const [seenQ, setSeenQ] = useState(filters.q);
  if (seenQ !== filters.q) {
    setSeenQ(filters.q);
    if (text.trim() !== filters.q) setText(filters.q);
  }
  useEffect(() => {
    if (text.trim() === filters.q) return;
    const id = window.setTimeout(() => update({ q: text }), 400);
    return () => window.clearTimeout(id);
  }, [text, filters.q, update]);

  const facets = state.data?.facets?.categories ?? [];
  const filtersOn = hasFilters(filters);

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
      <aside aria-label={D10.filters} className={cn(card, "flex w-full shrink-0 flex-col gap-4 p-3.5 lg:w-[210px]")}>
        <div className="flex items-center justify-between gap-2">
          <h2 className={cn("font-saveful-bold text-[14px] leading-[1.3]", INK)}>{D10.filters}</h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!filtersOn}
              onClick={() => update({ ...NO_FILTERS, sort: filters.sort, view: filters.view })}
              className={cn(textLink, "text-[11.5px] disabled:cursor-default disabled:text-[#77727A] disabled:no-underline")}
            >
              {D10.clear}
            </button>
            <button
              type="button"
              aria-expanded={showFilters}
              onClick={() => setShowFilters((value) => !value)}
              className={cn(textLink, "inline-flex items-center gap-1 text-[11.5px] lg:hidden")}
            >
              <ListFilter className="h-3.5 w-3.5" aria-hidden />
              {showFilters ? T.hideFilters : T.showFilters}
            </button>
          </div>
        </div>
        <div className={cn("flex-col gap-4 sm:grid sm:grid-cols-2 lg:flex", showFilters ? "flex" : "hidden sm:hidden lg:flex")}>
          <CategoryFilter facets={facets} value={filters.category} onChange={(category) => update({ category })} />
          <FilterGroup title={D10.distance}>
            {[...new Set([...DISTANCES, ...(filters.distanceKm ? [filters.distanceKm] : [])])].map((km) => (
              <SmCheckbox
                key={km}
                checked={filters.distanceKm === km}
                onChange={(on) => update({ distanceKm: on ? km : null, state: null })}
              >
                {D10.within(km)}
              </SmCheckbox>
            ))}
            {[...new Set([ws.currentSite?.state, filters.state])].map((code) =>
              code ? (
                <SmCheckbox key={code} checked={filters.state === code} onChange={(on) => update({ state: on ? code : null, distanceKm: null })}>
                  {STATE_NAME[code] ?? code}
                </SmCheckbox>
              ) : null,
            )}
          </FilterGroup>
          <CheckFilter title={D10.buyBy} options={FORMATS} label={(key) => FORMAT_LABEL[key]} value={filters.format} onChange={(format) => update({ format })} />
          <CheckFilter title={D10.storage} options={[...STORAGE]} label={enumLabel} value={filters.storage} onChange={(storage) => update({ storage })} />
          <CheckFilter
            title={D10.delivery}
            options={DELIVERIES}
            label={(key) => DELIVERY_LABEL_BUYER[key]}
            value={filters.delivery}
            onChange={(delivery) => update({ delivery })}
          />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-[9px]">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex h-[38px] min-w-0 flex-1 basis-[220px] items-center gap-2 rounded-[9px] border border-[#CFC9BF] bg-white px-3 focus-within:border-sell-more focus-within:ring-2 focus-within:ring-sell-more/20">
            <Search className="h-4 w-4 shrink-0 text-[#77727A]" aria-hidden />
            <span className="sr-only">{T.search}</span>
            <input
              type="search"
              value={text}
              maxLength={100}
              placeholder={T.search}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && update({ q: text })}
              className="h-full min-w-0 flex-1 bg-transparent font-saveful text-[13px] text-[#1D1B20] outline-none placeholder:text-[#77727A]"
            />
          </label>
          <label className="relative inline-flex items-center gap-1 font-saveful-semibold text-[12px] text-sell-more">
            <span aria-hidden>{T.sortBy(D10.sort[filters.sort] ?? T.sorts[filters.sort])}</span>
            <DashIcon name="chevronDown" size={13} />
            <select
              aria-label={T.sortLabel}
              value={filters.sort}
              onChange={(event) => update({ sort: event.target.value as MarketSort })}
              className={cn("absolute inset-0 w-full cursor-pointer rounded-[6px] opacity-0 focus-visible:opacity-100", focusRing)}
            >
              {SORTS.map((sort) => (
                <option key={sort} value={sort}>
                  {T.sorts[sort]}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-1" role="group" aria-label={T.viewAs}>
            <ViewButton active={filters.view === "list"} label={T.listView} onClick={() => update({ view: "list", page: filters.page })}>
              <ScrollText className="h-4 w-4" aria-hidden />
            </ViewButton>
            <ViewButton active={filters.view === "map"} label={T.mapView} onClick={() => update({ view: "map", page: filters.page })}>
              <MapPin className="h-4 w-4" aria-hidden />
            </ViewButton>
          </div>
        </div>

        {done ? (
          <SmNotice
            tone="success"
            title={done}
            action={
              <SmLink small variant="secondary" href={ws.href("/saved-searches")}>
                {T.savedOpen}
              </SmLink>
            }
          />
        ) : null}

        <Loaded state={state} rows={6}>
          {(data) => (
            <div aria-busy={state.loading || undefined} className={cn("flex flex-col gap-[9px]", state.loading && "opacity-60")}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="status" className={cn("font-saveful text-[11.5px] leading-[1.3]", MUTED)}>
                  {resultLine(data, filters, facets, ws.currentSite?.name ?? null)}
                </p>
                {filtersOn && !ws.viewOnly ? (
                  <button type="button" onClick={() => setSaving(true)} className={cn(textLink, "inline-flex items-center gap-1 text-[11.5px]")}>
                    <Bookmark className="h-3.5 w-3.5" aria-hidden />
                    {T.saveSearch}
                  </button>
                ) : null}
              </div>
              {data.rows.length === 0 ? (
                <SmEmpty
                  icon={<Search className="h-5 w-5" />}
                  title={filtersOn ? T.noResults : T.nothingYet}
                  action={
                    filtersOn ? (
                      <SmButton variant="outline" onClick={() => update({ ...NO_FILTERS, sort: filters.sort, view: filters.view })}>
                        {T.clearFilters}
                      </SmButton>
                    ) : null
                  }
                >
                  {filtersOn ? T.noResultsBody : T.nothingYetBody}
                </SmEmpty>
              ) : filters.view === "map" ? (
                <AreaView rows={data.rows} />
              ) : (
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,250px),1fr))] gap-2.5">
                  {data.rows.map((row) => (
                    <StockCard key={row.id} row={row} />
                  ))}
                </ul>
              )}
              <Pager pagination={data.pagination} onPage={(page) => update({ page })} />
            </div>
          )}
        </Loaded>
        <p className={cn("font-saveful text-[11.5px] leading-[1.45]", MUTED)}>{T.eligibility}</p>
      </div>

      {saving ? (
        <SaveSearchDialog
          filters={filters}
          suggested={searchName(filters, facets)}
          onClose={() => setSaving(false)}
          onSaved={() => {
            setSaving(false);
            setDone(T.savedDone);
          }}
        />
      ) : null}
    </div>
  );
}

function categoryName(key: string, facets: Facet[]) {
  return facets.find((facet) => facet.key === key)?.label ?? enumLabel(key);
}

/** "12 results for “yoghurt” · Dairy · within 100 km of Port Melbourne". */
function resultLine(data: MarketResponse, filters: MarketFilters, facets: Facet[], site: string | null): string {
  const total = data.pagination.total;
  return [
    `${T.results(numberText(total), total === 1)}${filters.q ? ` ${T.resultsFor(filters.q)}` : ""}`,
    ...filters.category.map((key) => categoryName(key, facets)),
    filters.distanceKm ? T.withinOf(filters.distanceKm, site) : null,
    filters.state ? (STATE_NAME[filters.state] ?? filters.state) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function searchName(filters: MarketFilters, facets: Facet[]): string {
  const parts = [
    filters.q.trim(),
    ...filters.category.map((key) => categoryName(key, facets)),
    filters.distanceKm ? D10.within(filters.distanceKm).toLowerCase() : "",
    filters.state ?? "",
  ].filter(Boolean);
  const name = (parts.length ? parts : filters.storage.map(enumLabel)).join(", ");
  return name.slice(0, 60);
}

function ViewButton({ active, label, onClick, children }: { active: boolean; label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn("flex h-7 w-7 items-center justify-center rounded-[7px] hover:bg-black/[0.04]", focusRing, active ? "text-sell-more" : "text-[#77727A]")}
    >
      {children}
    </button>
  );
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className={cn("mb-2 font-saveful-semibold text-[10px] uppercase leading-[1.3] tracking-[0.11em]", INK)}>{title}</legend>
      <div className="flex flex-col gap-[7px]">{children}</div>
    </fieldset>
  );
}

function CheckFilter<V extends string>({
  title,
  options,
  label,
  value,
  onChange,
}: {
  title: string;
  options: readonly V[];
  label: (key: V) => string;
  value: V[];
  onChange: (value: V[]) => void;
}) {
  const shown = [...new Set([...options, ...value])];
  return (
    <FilterGroup title={title}>
      {shown.map((key) => (
        <SmCheckbox key={key} checked={value.includes(key)} onChange={(on) => onChange(on ? [...value, key] : value.filter((item) => item !== key))}>
          {label(key)}
        </SmCheckbox>
      ))}
    </FilterGroup>
  );
}

const FEW_CATEGORIES = 6;
function CategoryFilter({ facets, value, onChange }: { facets: Facet[]; value: string[]; onChange: (value: string[]) => void }) {
  const [all, setAll] = useState(false);
  // A chosen category stays in the list when nothing matches it any more, so it can always be switched off.
  const missing = value.filter((key) => !facets.some((facet) => facet.key === key)).map((key) => ({ key, label: enumLabel(key), count: 0 }));
  const options = [...facets, ...missing];
  const shown = all ? options : options.filter((option, index) => index < FEW_CATEGORIES || value.includes(option.key));
  if (options.length === 0) return null;
  return (
    <FilterGroup title={D10.category}>
      {shown.map((option) => (
        <SmCheckbox
          key={option.key}
          checked={value.includes(option.key)}
          end={numberText(option.count)}
          onChange={(on) => onChange(on ? [...value, option.key] : value.filter((key) => key !== option.key))}
        >
          {option.label}
        </SmCheckbox>
      ))}
      {options.length > shown.length || all ? (
        <button type="button" onClick={() => setAll((current) => !current)} className={cn(textLink, "self-start text-[11.5px]")}>
          {all ? T.fewerCategories : T.moreCategories(options.length - shown.length)}
        </button>
      ) : null}
    </FilterGroup>
  );
}

export function GreyChip({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-[6px] bg-[#EFECE5] px-[7px] py-0.5 font-saveful-semibold text-[10.5px] leading-[1.35] text-[#1D1B20]">{children}</span>
  );
}

function StockCard({ row }: { row: MarketCard }) {
  const ws = useSellMore();
  const href = ws.href(`/market/${encodeURIComponent(row.id)}`);
  return (
    <li className={cn(card, "flex flex-col gap-[9px] p-3")}>
      <div className="flex items-start gap-2.5">
        <ProductImage url={row.imageUrl} className={cn("h-[88px] w-[88px] border bg-white", LINE)} />
        <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <h3 className={cn("break-words font-saveful-bold text-[13.5px] leading-[1.3]", INK)}>{row.title}</h3>
          <p className={cn("flex items-start gap-1 font-saveful text-[11px] leading-[1.35]", MUTED)}>
            {row.seller.verified ? <ShieldCheck className="mt-px h-3 w-3 shrink-0 text-saveful-green" aria-label={sellMoreCopy.verified} /> : null}
            <span className="min-w-0 break-words">{partyName(row.seller)}</span>
          </p>
          <p className="flex flex-wrap items-baseline gap-x-[5px]">
            <span className="font-saveful-bold text-[17px] leading-[1.3] text-sell-more">{row.price ? priceText(row.price.amountMinor, row.currency ?? ws.currency) : "–"}</span>
            <span className={cn("font-saveful text-[11px] leading-[1.3]", MUTED)}>{row.price?.label}</span>
          </p>
          {row.savingPercent ? (
            <span className="rounded-[6px] bg-[#E7EFEA] px-[7px] py-0.5 font-saveful-semibold text-[10.5px] leading-[1.35] text-saveful-green">
              {D10.below(row.savingPercent)}
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-[5px]">
        <GreyChip>{row.available.label}</GreyChip>
        {row.foodDateLabel ? <GreyChip>{row.foodDateLabel}</GreyChip> : row.conditionNote ? <GreyChip>{row.conditionNote}</GreyChip> : null}
        {row.distanceKm != null ? <GreyChip>{row.distanceKm} km</GreyChip> : null}
        <GreyChip>{enumLabel(row.storage)}</GreyChip>
      </div>
      <div className="mt-auto flex gap-1.5">
        <SmLink small href={href} className="flex-1" label={`${row.canBuyNow ? D10.viewBuy : sellMoreCopy.view}: ${row.title}`}>
          {row.canBuyNow ? D10.viewBuy : sellMoreCopy.view}
        </SmLink>
        {row.canOffer ? (
          <SmLink small variant="outline" href={`${href}?do=offer`} className="flex-1" label={`${D10.offer}: ${row.title}`}>
            {D10.offer}
          </SmLink>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Stock by area. The API gives a suburb and a distance but no map position (a hidden seller's place must never be exact),
 * so this view groups the results by suburb, nearest first as the server returned them.
 */
function AreaView({ rows }: { rows: MarketCard[] }) {
  const ws = useSellMore();
  const areas = new Map<string, MarketCard[]>();
  for (const row of rows) {
    const place = partyPlace(row.seller) || T.unknownArea;
    areas.set(place, [...(areas.get(place) ?? []), row]);
  }
  return (
    <div className="flex flex-col gap-2.5">
      <p className={cn("font-saveful text-[11.5px] leading-[1.45]", MUTED)}>{T.areaNote}</p>
      <ul className="grid gap-2.5 md:grid-cols-2">
        {[...areas.entries()].map(([place, items]) => {
          const distance = items.find((item) => item.distanceKm != null)?.distanceKm;
          return (
            <li key={place} className={cn(card, "overflow-hidden")}>
              <div className={cn("flex items-center gap-2 border-b bg-[#F7F5F0] px-3 py-2", LINE)}>
                <MapPin className="h-4 w-4 shrink-0 text-sell-more" aria-hidden />
                <h3 className={cn("min-w-0 flex-1 truncate font-saveful-bold text-[13px]", INK)}>{place}</h3>
                {distance != null ? <span className={cn("shrink-0 font-saveful text-[11.5px]", MUTED)}>{distance} km</span> : null}
              </div>
              <ul>
                {items.map((item) => (
                  <li key={item.id} className={cn("border-t first:border-t-0", LINE)}>
                    <Link
                      href={ws.href(`/market/${encodeURIComponent(item.id)}`)}
                      className={cn("flex items-center gap-2.5 px-3 py-2 hover:bg-[#FAF9F6]", focusRing)}
                    >
                      <ProductImage url={item.imageUrl} className="h-10 w-10" />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate font-saveful-semibold text-[12.5px]", INK)}>{item.title}</span>
                        <span className={cn("block truncate font-saveful text-[11px]", MUTED)}>
                          {partyName(item.seller)} · {item.available.label}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-saveful-bold text-[13px] text-sell-more">{item.price ? priceText(item.price.amountMinor, item.currency ?? ws.currency) : "–"}</span>
                        <span className={cn("block font-saveful text-[10.5px]", MUTED)}>{item.price?.label}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SaveSearchDialog({
  filters,
  suggested,
  onClose,
  onSaved,
}: {
  filters: MarketFilters;
  suggested: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(suggested);
  const [alert, setAlert] = useState(true);
  const [touched, setTouched] = useState(false);
  const { run, busy, error } = useAction();
  const save = () => {
    setTouched(true);
    if (!name.trim()) return;
    const body = { name: name.trim(), filters: toSavedFilters(filters), alert };
    void run("save", body, () => createSavedSearch(body), { onDone: onSaved });
  };
  return (
    <SmDialog
      title={T.saveSearch}
      subtitle={T.saveSearchBody}
      busy={Boolean(busy)}
      onClose={onClose}
      footer={
        <>
          <SmButton variant="secondary" onClick={onClose} disabled={Boolean(busy)}>
            {sellMoreCopy.cancel}
          </SmButton>
          <SmButton busy={Boolean(busy)} onClick={save}>
            {sellMoreCopy.save}
          </SmButton>
        </>
      }
    >
      <SmField label={T.searchName} required error={touched && !name.trim() ? sellMoreCopy.required : null}>
        {(control) => <SmInput {...control} value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />}
      </SmField>
      <SmCheckbox checked={alert} onChange={setAlert}>
        {T.alertMe}
      </SmCheckbox>
      <ActionError error={error} />
    </SmDialog>
  );
}
