import { NextResponse, type NextRequest } from "next/server";
import { SAVERS_ADMIN_ONLY, SAVERS_ENABLED } from "@/lib/saversFlag";

/**
 * Saveful Savers kill switch at the edge. With NEXT_PUBLIC_SAVERS_ENABLED off, every Savers URL answers a real 404
 * (the normal not-found page) before any page renders. The pages check the flag too, but under the business and site
 * shells the response has already started streaming as 200 by then (Next.js "Calling notFound() after streaming has
 * started"), so the status has to be decided here. With the flag on this does nothing.
 *
 * In the admin-only preview (flag "admin") only `/admin/savers…` gets through; the page itself then shows a 404 to
 * anyone who is not a signed-in platform admin (the session lives in the browser, so it cannot be checked here).
 */
export function proxy(request: NextRequest) {
  if (SAVERS_ENABLED) return NextResponse.next();
  if (SAVERS_ADMIN_ONLY && isAdminSaversPath(request.nextUrl.pathname)) return NextResponse.next();
  return NextResponse.rewrite(new URL("/_savers-disabled", request.url));
}

function isAdminSaversPath(pathname: string) {
  return pathname === "/admin/savers" || pathname.startsWith("/admin/savers/");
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
    "/settings/modules",
  ],
};
