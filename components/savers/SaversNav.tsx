"use client";

/**
 * The Savers workflow bar on every browser-workflow page (PF2): the retailer's sections and the site picker. The
 * dashboard tabs (PF1) are the "Overview" entry. Labels follow the business app's B02 actions where they exist;
 * the rest are [DRAFT] (SAVERS_NAV_COPY, listed for sign-off).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MapPin } from "lucide-react";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import { cn } from "@/lib/utils";

export const SAVERS_NAV_COPY = {
  overview: "Overview",
  listFood: "List Food",
  listings: "My Listings",
  products: "My Products",
  collections: "Collections",
  issues: "Customer issues",
  settings: "Settings",
  setup: "Setup",
  site: "Site",
};

const ITEMS: { key: keyof typeof SAVERS_NAV_COPY; path: string }[] = [
  { key: "overview", path: "/overview" },
  { key: "listFood", path: "/list" },
  { key: "listings", path: "/listings" },
  { key: "products", path: "/products" },
  { key: "collections", path: "/collections" },
  { key: "issues", path: "/issues" },
  { key: "settings", path: "/settings" },
  { key: "setup", path: "/activation" },
];

export function SaversNav({ showSite = true }: { showSite?: boolean }) {
  const ws = useSaversWorkspace();
  const pathname = usePathname() ?? "";
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <nav aria-label="Saveful Savers" className="-mx-1 flex gap-1 overflow-x-auto px-1">
        {ITEMS.map((item) => {
          const href = ws.href(item.path);
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={item.key}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "whitespace-nowrap rounded-lg px-3 py-2 font-saveful text-sm transition",
                active ? "bg-savers-blue font-saveful-semibold text-white" : "text-[#4F4E4A] hover:bg-black/[0.04]",
              )}
            >
              {SAVERS_NAV_COPY[item.key]}
            </Link>
          );
        })}
      </nav>
      {showSite ? <SitePicker /> : null}
    </div>
  );
}

/** "📍 Melbourne" site pill (design header); a select when the user has more than one participating site. */
export function SitePicker() {
  const ws = useSaversWorkspace();
  if (!ws.sites.length) return null;
  if (ws.sites.length === 1) {
    return (
      <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-savers-blue-tint px-3 py-1.5 font-saveful-semibold text-sm text-savers-blue">
        <MapPin className="h-3.5 w-3.5" aria-hidden />
        {ws.sites[0].name}
      </span>
    );
  }
  return (
    <label className="inline-flex w-fit items-center gap-2 rounded-full bg-savers-blue-tint py-1 pl-3 pr-1 text-savers-blue">
      <MapPin className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only">{SAVERS_NAV_COPY.site}</span>
      <select
        className="rounded-full bg-transparent py-0.5 pr-2 font-saveful-semibold text-sm outline-none"
        value={ws.currentSite?.siteId ?? ""}
        onChange={(event) => ws.setSite(Number(event.target.value))}
      >
        {ws.sites.map((site) => (
          <option key={site.siteId} value={site.siteId}>
            {site.name}
          </option>
        ))}
      </select>
    </label>
  );
}
