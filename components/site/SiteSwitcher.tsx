"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, MapPin } from "lucide-react";
import type { WorkspaceSite } from "@/lib/enterpriseSiteWorkspace";
import { cn } from "@/lib/utils";

/** The site being worked in, at the left of the top bar. Everything below follows it. */
export function SiteSwitcher({
  sites,
  value,
  onChange,
}: {
  sites: WorkspaceSite[];
  value: number;
  onChange: (siteId: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = sites.find((site) => site.id === value) ?? sites[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-w-0 max-w-[60vw] items-center gap-2 rounded-lg px-2 py-1 text-left transition hover:bg-[#F6F5F1] sm:max-w-xs"
      >
        <span className="min-w-0">
          <span className="block truncate font-saveful-semibold text-sm text-[#1A1A1B]">{current?.name}</span>
          <span className="hidden truncate font-saveful text-[11px] text-[#6B6A65] sm:block">
            Switch site · {sites.length} sites
          </span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-[#8A877F] transition", open && "rotate-180")} />
      </button>
      {open ? (
        <ul
          role="listbox"
          aria-label="Your sites"
          className="absolute left-0 top-full z-50 mt-1.5 max-h-80 w-72 overflow-y-auto rounded-xl border border-[#E7E4DC] bg-white p-1 shadow-[0_12px_32px_rgba(16,24,40,0.12)]"
        >
          {sites.map((site) => {
            const selected = site.id === value;
            return (
              <li key={site.id} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    if (!selected) onChange(site.id);
                  }}
                  className={cn(
                    "flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-[#F6F5F1]",
                    selected && "bg-[#F1F6F3]",
                  )}
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-saveful-green" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-saveful-semibold text-sm text-[#1A1A1B]">{site.name}</span>
                    {site.address ? (
                      <span className="block truncate font-saveful text-xs text-[#6B6A65]">{site.address}</span>
                    ) : null}
                  </span>
                  {selected ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-saveful-green" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
