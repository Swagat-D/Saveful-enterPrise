"use client";

/** Small parts of the seller's pages: filters kept in the address, the search field, the site choice. */
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { SmButton, SmNotice, SmSelect, smInput } from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import type { Paginated, SiteId } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

/**
 * A list's filters, read from and written to the address, so a reload, a shared link and "back" keep them. A site user
 * always gets their own site, whatever the address says.
 */
export function useListQuery(path: string) {
  const ws = useSellMore();
  const router = useRouter();
  const params = useSearchParams();
  const asked = Number(params.get("site"));
  const siteId: SiteId | undefined = ws.siteOnly ? ws.currentSite?.siteId : ws.sites.find((site) => site.siteId === asked)?.siteId;
  const set = (changes: Record<string, string | number | null | undefined>) => {
    const next = new URLSearchParams(params.toString());
    // Anything but turning the page starts at the first page again.
    next.delete("page");
    next.delete("done");
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === undefined || value === "") next.delete(key);
      else next.set(key, String(value));
    }
    const text = next.toString();
    router.replace(ws.href(`${path}${text ? `?${text}` : ""}`), { scroll: false });
  };
  return {
    siteId,
    q: params.get("q") ?? "",
    page: Math.max(1, Number(params.get("page")) || 1),
    get: (key: string) => params.get(key),
    set,
  };
}

/**
 * The rows of a list that wait for one thing ("Orders to confirm" on D08). The API filters by tab only, so every page of
 * the tab is read (100 rows each, up to 500) and shown as one page.
 */
export async function pickRows<Row, Answer extends Paginated<Row>>(
  load: (paging: { page: number; pageSize: number }) => Promise<Answer>,
  pick: (row: Row) => boolean,
): Promise<Answer> {
  const first = await load({ page: 1, pageSize: 100 });
  const rows: Row[] = [...first.rows];
  const pages = Math.min(first.pagination.totalPages, 5);
  for (let page = 2; page <= pages; page += 1) rows.push(...(await load({ page, pageSize: 100 })).rows);
  const picked = rows.filter(pick);
  return { ...first, rows: picked, pagination: { ...first.pagination, page: 1, total: picked.length, totalPages: 1 } };
}

/** Says that a list is narrowed to what waits for the seller, with the way back to all of it. */
export function ShowingOnly({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <SmNotice
      title={label}
      action={
        <SmButton small variant="outline" onClick={onClear}>
          {sellMoreCopy.reports.showAll}
        </SmButton>
      }
    />
  );
}

/** Head office with several sites: all of them, or one. */
export function SiteFilter({ siteId, onChange }: { siteId: SiteId | undefined; onChange: (siteId: SiteId | null) => void }) {
  const ws = useSellMore();
  if (ws.siteOnly || ws.sites.length < 2) return null;
  return (
    <SmSelect
      aria-label={sellMoreCopy.site}
      value={siteId ?? ""}
      onChange={(event) => onChange(Number(event.target.value) || null)}
      className="h-9 w-auto max-w-[220px] truncate"
    >
      <option value="">{sellMoreCopy.allSites}</option>
      {ws.sites.map((site) => (
        <option key={site.siteId} value={site.siteId}>
          {site.name}
        </option>
      ))}
    </SmSelect>
  );
}

/** Searches a moment after typing stops, or at once with Enter. */
export function SearchField({
  value,
  onSearch,
  label,
  className,
  autoFocus,
}: {
  value: string;
  onSearch: (value: string) => void;
  label: string;
  className?: string;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState(value);
  const [known, setKnown] = useState(value);
  // The value changed somewhere else ("Clear search", back): show that one.
  if (known !== value) {
    setKnown(value);
    if (text.trim() !== value) setText(value);
  }
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(onSearch);
  useEffect(() => {
    latest.current = onSearch;
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const search = (next: string, wait: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (next.trim() !== value) latest.current(next.trim());
    }, wait);
  };
  return (
    <form
      role="search"
      className={cn("relative min-w-0 flex-1", className)}
      onSubmit={(event) => {
        event.preventDefault();
        search(text, 0);
      }}
    >
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77727A]" aria-hidden />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        maxLength={100}
        autoFocus={autoFocus}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          search(event.target.value, 350);
        }}
        className={cn(smInput, "h-9 pl-9")}
      />
    </form>
  );
}
