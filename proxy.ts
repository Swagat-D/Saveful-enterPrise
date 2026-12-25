import { NextResponse, type NextRequest } from "next/server";
import { SAVERS_ADMIN_ONLY, SAVERS_ENABLED } from "@/lib/saversFlag";
import { SELL_MORE_ADMIN_ONLY, SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";

/**
 * Kill switches at the edge for Saveful Savers and Sell More, one switch each. With a feature's flag off, every URL of
 * that feature answers a real 404 (the normal not-found page) before any page renders. The pages check the flag too,
 * but under the business and site shells the response has already started streaming as 200 by then (Next.js "Calling
 * notFound() after streaming has started"), so the status has to be decided here. With the flag on this does nothing.
 *
 * `/settings/modules` belongs to both features and opens when either one is fully on.
 *
 * In a feature's admin-only preview (flag "admin") only its `/admin/…` pages get through; the page itself then shows a
 * 404 to anyone who is not a signed-in platform admin (the session lives in the browser, so it cannot be checked here).
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/settings/modules") {
    return SAVERS_ENABLED || SELL_MORE_ENABLED ? NextResponse.next() : notFound(request);
  }
  const sellMore = isSellMorePath(pathname);
  const enabled = sellMore ? SELL_MORE_ENABLED : SAVERS_ENABLED;
  const adminOnly = sellMore ? SELL_MORE_ADMIN_ONLY : SAVERS_ADMIN_ONLY;
  if (enabled) return NextResponse.next();
  if (adminOnly && isUnder(pathname, sellMore ? "/admin/sell-more" : "/admin/savers")) return NextResponse.next();
  return notFound(request);
}

/** A path no page matches, so Next answers its normal 404. */
function notFound(request: NextRequest) {
  return NextResponse.rewrite(new URL("/_savers-disabled", request.url));
}

function isUnder(pathname: string, root: string) {
  return pathname === root || pathname.startsWith(`${root}/`);
}

function isSellMorePath(pathname: string) {
  return ["/business/sell-more", "/site/sell-more", "/sell-more", "/admin/sell-more"].some((root) => isUnder(pathname, root));
}

export const config = {
  matcher: [
    "/business/savers",
    "/business/savers/:path*",
    "/site/savers",
    "/site/savers/:path*",
    "/savers",
    "/savers/:path*",
    "/admin/savers",
    "/admin/savers/:path*",
    "/business/sell-more",
    "/business/sell-more/:path*",
    "/site/sell-more",
    "/site/sell-more/:path*",
    "/sell-more",
    "/sell-more/:path*",
    "/admin/sell-more",
    "/admin/sell-more/:path*",
    "/settings/modules",
  ],
};
