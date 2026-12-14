/**
 * `next/navigation` for screen tests: `vi.mock("next/navigation", () => import("@/test/savers/navMock"))`.
 * Set the query with `setSearch("kind=BAG")`; inspect `router.push` / `router.replace`.
 */
import { vi } from "vitest";

let search = new URLSearchParams();
let pathname = "/business/savers";

export const router = {
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};

export function setSearch(query: string) {
  search = new URLSearchParams(query);
}
export function setPathname(path: string) {
  pathname = path;
}
export function resetNav() {
  search = new URLSearchParams();
  pathname = "/business/savers";
  Object.values(router).forEach((fn) => fn.mockReset());
}

export const useRouter = () => router;
export const useSearchParams = () => search;
export const usePathname = () => pathname;
export const useParams = () => ({});
export const notFound = () => {
  throw new Error("notFound");
};
export const redirect = vi.fn();
