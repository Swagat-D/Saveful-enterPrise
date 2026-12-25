"use client";

/**
 * The bar on top of every Sell More page: Selling, Buying or Manage, then the pages of that area. The client drew no
 * navigation for these pages, so it stays quiet: white like the portal's header, purple only on the current page.
 * "Fees & invoices" is one of the report tabs (D08), so it belongs to Overview and is not repeated here.
 */
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChartColumn,
  ClipboardList,
  MessagesSquare,
  Package,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  Tag,
  TriangleAlert,
  Users,
  type LucideIcon,
} from "lucide-react";
import { focusRing } from "@/components/sell-more/kit";
import { useSellMore, type SellMoreWorkspaceValue } from "@/components/sell-more/SellMoreWorkspace";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.nav;
const REPORT_PATHS = ["", "overview", "listing-sales", "offers-orders", "buyers", "fees", "food"] as const;

type NavItem = { label: string; path: string; match: readonly string[]; icon: LucideIcon };
/** `ownTabs`: the pages carry the client's tabs for this area (D10), so the bar does not list them again. */
type NavArea = { label: string; items: NavItem[]; ownTabs?: boolean };

/** The first part of the path after the workspace's base ("listings", "market"…); "" on the landing page. */
export function sectionOf(pathname: string, basePath: string): string {
  return pathname.startsWith(basePath) ? (pathname.slice(basePath.length).split("/").filter(Boolean)[0] ?? "") : "";
}

/** The areas and pages this person can use. */
function areasOf(ws: SellMoreWorkspaceValue): NavArea[] {
  const manages = ws.headOffice || ws.viewOnly;
  const areas: NavArea[] = [
    {
      label: T.selling,
      items: [
        ...(ws.reports ? [{ label: T.overview, path: "/overview", match: REPORT_PATHS, icon: ChartColumn }] : []),
        ...(ws.sells
          ? [
              { label: T.inventory, path: "/inventory", match: ["inventory"], icon: Package },
              { label: T.listings, path: "/listings", match: ["listings", "list"], icon: Tag },
              { label: T.offers, path: "/enquiries", match: ["enquiries"], icon: MessagesSquare },
              { label: T.orders, path: "/orders", match: ["orders"], icon: ClipboardList },
            ]
          : []),
      ],
    },
    {
      label: T.buying,
      ownTabs: true,
      items: ws.buys
        ? [
            { label: T.market, path: "/market", match: ["market", "saved-searches"], icon: Store },
            { label: T.purchases, path: "/purchases", match: ["purchases", "offers"], icon: ShoppingCart },
          ]
        : [],
    },
    {
      label: T.manage,
      items: [
        ...(ws.sells || ws.buys ? [{ label: T.recalls, path: "/recalls", match: ["recalls"], icon: TriangleAlert }] : []),
        ...(manages
          ? [
              { label: T.people, path: "/people", match: ["people"], icon: Users },
              { label: T.setup, path: "/setup", match: ["setup"], icon: SlidersHorizontal },
            ]
          : []),
      ],
    },
  ];
  return areas.filter((area) => area.items.length > 0);
}

const STRIP = "sticky top-0 z-20 border-b border-[#E6E2DA] bg-white";

export function SellMoreNav() {
  const ws = useSellMore();
  const pathname = usePathname() ?? "";
  const pages = useRef<HTMLUListElement>(null);
  const { setup } = ws;

  // On a narrow screen the pages scroll sideways: keep the current one in view.
  useEffect(() => {
    const list = pages.current;
    const current = list?.querySelector<HTMLElement>("[aria-current=page]");
    if (list && current) list.scrollLeft = current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2;
  }, [pathname, setup]);

  // The bar keeps its place while the setup loads, so the page does not jump.
  if (!setup) return ws.loading ? <div aria-hidden className={cn(STRIP, "h-[97px] xl:h-[57px]")} /> : null;
  if (setup.status === "NONE" && !ws.viewOnly) return null;

  const section = sectionOf(pathname, ws.basePath);
  const areas = areasOf(ws);
  const area = areas.find((one) => one.items.some((item) => item.match.includes(section))) ?? areas[0];
  if (!area) return null;

  return (
    <nav aria-label={T.label} className={STRIP}>
      <div className="mx-auto flex w-full max-w-[1108px] flex-col px-4 sm:px-6 xl:h-14 xl:flex-row xl:items-center xl:gap-5">
        {areas.length > 1 ? (
          <ul aria-label={T.areas} className={cn(
              "mt-2.5 flex shrink-0 gap-0.5 rounded-[10px] bg-[#F1EEE7] p-[3px] sm:self-start xl:my-0 xl:self-auto",
              area.ownTabs && "mb-2.5",
            )}>
            {areas.map((one) => {
              const active = one === area;
              return (
                <li key={one.label} className="flex-1 sm:flex-none">
                  <Link
                    href={ws.href(one.items[0].path)}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "flex h-8 items-center justify-center whitespace-nowrap rounded-[8px] px-3.5 font-saveful-semibold text-[12.5px] transition-colors motion-reduce:transition-none",
                      focusRing,
                      active ? "bg-white text-[#1D1B20] shadow-[0_1px_2px_rgba(29,27,32,0.12)]" : "text-[#5E5966] hover:text-[#1D1B20]",
                    )}
                  >
                    {one.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : null}
        {area.ownTabs && areas.length > 1 ? null : (
          <ul
            ref={pages}
            aria-label={area.label}
            className="relative -mx-4 flex min-w-0 gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 xl:mx-0 xl:h-full xl:flex-1 xl:px-0 [&::-webkit-scrollbar]:hidden"
          >
            {area.items.map((item) => {
              const active = item.match.includes(section);
              const Icon = item.icon;
              return (
                <li key={item.path} className="shrink-0">
                  <Link
                    href={ws.href(item.path)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex h-11 items-center gap-2 whitespace-nowrap rounded-[8px] px-3 font-saveful-semibold text-[13px] outline-none transition-colors motion-reduce:transition-none xl:h-full",
                      "after:absolute after:inset-x-3 after:bottom-0 after:h-[2.5px] after:rounded-t-full after:transition-colors motion-reduce:after:transition-none",
                      "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sell-more/40",
                      active ? "text-sell-more after:bg-sell-more" : "text-[#5E5966] after:bg-transparent hover:text-[#1D1B20] hover:after:bg-[#DAD5CB]",
                    )}
                  >
                    <Icon className={cn("h-4 w-4 shrink-0", active ? "text-sell-more" : "text-[#8A8491] group-hover:text-[#5E5966]")} strokeWidth={1.9} aria-hidden />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </nav>
  );
}
