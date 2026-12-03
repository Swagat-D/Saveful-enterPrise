import { isSiteWorkspace } from "@/lib/businessAuth";

const BUSINESS_PREFIX = /^\/business(?=[/?#]|$)/;
const SITE_PREFIX = /^\/site(?=[/?#]|$)/;

/**
 * The Business screens are shared with the Enterprise site workspace. Links are
 * written as Business paths; inside the workspace they resolve under /site.
 * In the Business portal this returns the path unchanged.
 */
export function bizPath(path: string) {
  return isSiteWorkspace() ? path.replace(BUSINESS_PREFIX, "/site") : path;
}

/** The Business path a workspace URL stands for, for checks written against /business. */
export function asBusinessPath(pathname: string) {
  return pathname.replace(SITE_PREFIX, "/business");
}
