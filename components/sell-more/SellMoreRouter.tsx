"use client";

/**
 * Which screen a Sell More address shows. One set of screens serves the business portal, the site workspace and the
 * enterprise portal; each screen's code is loaded only when it is opened. An unknown address is a normal 404.
 */
import { useEffect, type ComponentType } from "react";
import dynamic from "next/dynamic";
import { notFound, useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { SellMoreGate } from "@/components/sell-more/Gate";
import { SmEmpty, SmLoading, SmPage } from "@/components/sell-more/kit";
import { useSellMore, type SellMoreWorkspaceValue } from "@/components/sell-more/SellMoreWorkspace";
import { sellMoreCopy } from "@/lib/sell-more/copy";

const loading = () => <SmLoading rows={5} />;
const MarketScreen = dynamic(() => import("@/components/sell-more/buy/MarketScreen").then((m) => m.MarketScreen), { loading });
const MarketListingScreen = dynamic(() => import("@/components/sell-more/buy/ListingScreen").then((m) => m.MarketListingScreen), { loading });
const PurchasesScreen = dynamic(() => import("@/components/sell-more/buy/PurchasesScreen").then((m) => m.PurchasesScreen), { loading });
const SavedSearchesScreen = dynamic(() => import("@/components/sell-more/buy/SavedSearchesScreen").then((m) => m.SavedSearchesScreen), { loading });
const BuyerOffersScreen = dynamic(() => import("@/components/sell-more/trade/OffersScreen").then((m) => m.BuyerOffersScreen), { loading });
const OfferScreen = dynamic(() => import("@/components/sell-more/trade/OfferScreen").then((m) => m.OfferScreen), { loading });
const OrderScreen = dynamic(() => import("@/components/sell-more/trade/OrderScreen").then((m) => m.OrderScreen), { loading });
const ThreadScreen = dynamic(() => import("@/components/sell-more/trade/ThreadScreen").then((m) => m.ThreadScreen), { loading });
const RecallsScreen = dynamic(() => import("@/components/sell-more/trade/RecallsScreen").then((m) => m.RecallsScreen), { loading });
const RecallScreen = dynamic(() => import("@/components/sell-more/trade/RecallsScreen").then((m) => m.RecallScreen), { loading });
const SetupScreen = dynamic(() => import("@/components/sell-more/setup/SetupScreen").then((m) => m.SetupScreen), { loading });

const PeopleScreen = dynamic(() => import("@/components/sell-more/setup/PeopleScreen").then((m) => m.PeopleScreen), { loading });
const InventoryScreen = dynamic(() => import("@/components/sell-more/sell/InventoryScreen").then((m) => m.InventoryScreen), { loading });
const ProductScreen = dynamic(() => import("@/components/sell-more/sell/ProductScreen").then((m) => m.ProductScreen), { loading });
const LotScreen = dynamic(() => import("@/components/sell-more/sell/LotScreen").then((m) => m.LotScreen), { loading });
const ListStockScreen = dynamic(() => import("@/components/sell-more/sell/ListStockScreen").then((m) => m.ListStockScreen), { loading });
const ListingsScreen = dynamic(() => import("@/components/sell-more/sell/ListingsScreen").then((m) => m.ListingsScreen), { loading });
const SellerListingScreen = dynamic(() => import("@/components/sell-more/sell/SellerListingScreen").then((m) => m.SellerListingScreen), { loading });
const LeftoverScreen = dynamic(() => import("@/components/sell-more/sell/LeftoverScreen").then((m) => m.LeftoverScreen), { loading });
const EnquiriesScreen = dynamic(() => import("@/components/sell-more/sell/EnquiriesScreen").then((m) => m.EnquiriesScreen), { loading });
const SellerOrdersScreen = dynamic(() => import("@/components/sell-more/sell/SellerOrdersScreen").then((m) => m.SellerOrdersScreen), { loading });
const NewRecallScreen = dynamic(() => import("@/components/sell-more/sell/NewRecallScreen").then((m) => m.NewRecallScreen), { loading });

const NewListing = () => <ListStockScreen id={null} />;

const LISTS: Record<string, ComponentType> = {
  market: MarketScreen,
  purchases: PurchasesScreen,
  offers: BuyerOffersScreen,
  "saved-searches": SavedSearchesScreen,
  recalls: RecallsScreen,
  setup: SetupScreen,
  people: PeopleScreen,
  inventory: InventoryScreen,
  list: NewListing,
  listings: ListingsScreen,
  enquiries: EnquiriesScreen,
  orders: SellerOrdersScreen,
};

function decode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function SellMoreRouter({ path }: { path: string[] | undefined }) {
  const [section, id, step, ...rest] = (path ?? []).map(decode);
  if (rest.length > 0) notFound();
  if (section === undefined) return <Landing />;
  if (id === undefined) {
    const List = LISTS[section];
    if (!List) notFound();
    return <List />;
  }
  if (step === undefined) {
    switch (section) {
      case "market":
        return <MarketListingScreen id={id} />;
      case "purchases":
        return <OrderScreen id={id} side="BUYER" />;
      case "offers":
        return <OfferScreen id={id} side="BUYER" />;
      case "threads":
        return <ThreadScreen id={id} />;
      case "recalls":
        return id === "new" ? <NewRecallScreen /> : <RecallScreen key={id} id={id} />;
      case "list":
        return <ListStockScreen key={id} id={id} />;
      case "listings":
        return <SellerListingScreen key={id} id={id} />;
      case "enquiries":
        return <OfferScreen key={id} id={id} side="SELLER" />;
      case "orders":
        return <OrderScreen key={id} id={id} side="SELLER" />;
      default:
        break;
    }
  }
  if (step !== undefined) {
    const record = step === "new" ? null : step;
    if (section === "inventory" && id === "products") return <ProductScreen key={step} id={record} />;
    if (section === "inventory" && id === "lots") return <LotScreen key={step} id={record} />;
    if (section === "listings" && step === "leftover") return <LeftoverScreen key={id} id={id} />;
  }
  notFound();
}

/** Where "Sell More" in the menu leads, once the setup is known. */
export function landingPath(ws: SellMoreWorkspaceValue): string | null {
  const status = ws.setup?.status;
  if (!status) return null;
  if (status === "NONE" || status === "PENDING" || status === "REJECTED") return ws.headOffice || ws.viewOnly ? "/setup" : null;
  if (ws.sells) return status === "SUSPENDED" ? "/orders" : "/listings";
  return ws.buys ? "/market" : ws.headOffice || ws.viewOnly ? "/setup" : null;
}

function Landing() {
  const ws = useSellMore();
  const router = useRouter();
  const path = landingPath(ws);
  const target = path === null ? null : ws.href(path);
  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);
  if (target) return <SmLoading rows={5} />;
  return (
    <SmPage crumbs={[{ label: sellMoreCopy.dashboard, href: ws.homeHref }, { label: sellMoreCopy.nav.label }]} title={sellMoreCopy.nav.label}>
      <SellMoreGate need="buy">
        <SmEmpty icon={<Lock className="h-5 w-5" />} title={sellMoreCopy.gate.noBuyTitle}>
          {sellMoreCopy.gate.noBuyBody}
        </SmEmpty>
      </SellMoreGate>
    </SmPage>
  );
}
