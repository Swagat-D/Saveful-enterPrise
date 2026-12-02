"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import { T, cc, inputClass } from "@/components/consolidated/ui";

export type PlaceResult = { address: string; postcode?: string; latitude: number; longitude: number };

type Feature = { geometry?: { coordinates?: number[] }; properties?: Record<string, string | number | undefined> };

function toPlace(feature: Feature): (PlaceResult & { id: string }) | null {
  const coords = feature.geometry?.coordinates;
  const props = feature.properties ?? {};
  if (!coords || coords.length < 2) return null;
  const parts = [
    props.name,
    [props.housenumber, props.street].filter(Boolean).join(" "),
    props.city || props.locality || props.district,
    props.state,
    props.postcode,
  ]
    .map((part) => String(part || "").trim())
    .filter(Boolean);
  const unique = parts.filter((part, index) => parts.indexOf(part) === index);
  return {
    id: `${coords[1]},${coords[0]},${props.osm_id ?? unique.join("-")}`,
    address: unique.join(", ") || "Selected location",
    postcode: props.postcode ? String(props.postcode) : undefined,
    latitude: coords[1],
    longitude: coords[0],
  };
}

/** Address search with suggestions (the app's Google Places field; the website uses Photon / OpenStreetMap). */
export function PlacesSearchInput({ placeholder, onPlaceSelected }: { placeholder?: string; onPlaceSelected: (place: PlaceResult) => void }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<(PlaceResult & { id: string })[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const q = query.trim();
    if (q.length < 3) {
      setHits([]);
      setMessage("");
      return;
    }
    timer.current = setTimeout(async () => {
      const id = ++seq.current;
      setLoading(true);
      try {
        const response = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lang=en`);
        const data = (await response.json()) as { features?: Feature[] };
        if (id !== seq.current) return;
        const next = (data.features || []).map(toPlace).filter((hit): hit is PlaceResult & { id: string } => Boolean(hit));
        setHits(next);
        setMessage(next.length ? "" : "No matching places.");
      } catch {
        if (id === seq.current) {
          setHits([]);
          setMessage("Address search is unavailable right now.");
        }
      } finally {
        if (id === seq.current) setLoading(false);
      }
    }, 350);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [query]);

  return (
    <div className="relative">
      <div className="relative">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2">
          <Icon name="location-outline" size={18} color={palette.kale} />
        </span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={placeholder}
          className={`${inputClass} pl-10`}
          aria-label={placeholder || "Search address"}
          autoComplete="off"
        />
        {loading ? <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin" color={palette.stone} /> : null}
      </div>
      {hits.length ? (
        <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-2xl border bg-white py-1 shadow-lg" style={{ borderColor: cc.hairline }}>
          {hits.map((hit) => (
            <li key={hit.id}>
              <button
                type="button"
                className="flex w-full items-start gap-2 px-3.5 py-2.5 text-left hover:bg-[#F5F2EB]"
                onClick={() => {
                  onPlaceSelected({ address: hit.address, postcode: hit.postcode, latitude: hit.latitude, longitude: hit.longitude });
                  setQuery("");
                  setHits([]);
                }}
              >
                <Icon name="location-outline" size={16} color={palette.stone} />
                <T variant="bodySmall" as="span">
                  {hit.address}
                </T>
              </button>
            </li>
          ))}
        </ul>
      ) : message ? (
        <T variant="meta" color={palette.stone} className="mt-1">
          {message}
        </T>
      ) : null}
    </div>
  );
}

/** A plain select styled like the app's WhiteSelect. */
export function WhiteSelect<V extends string | number>({
  placeholder,
  value,
  options,
  onChange,
  emptyText,
}: {
  placeholder: string;
  value: V | null;
  options: { value: V; label: string }[];
  onChange: (value: V) => void;
  emptyText?: string;
}) {
  if (!options.length) {
    return (
      <div className="rounded-[14px] border px-3.5 py-3" style={{ borderColor: cc.hairline, backgroundColor: cc.muted }}>
        <T variant="bodySmall" color={palette.stone}>
          {emptyText || "Nothing to choose from"}
        </T>
      </div>
    );
  }
  return (
    <select
      value={value == null ? "" : String(value)}
      onChange={(event) => {
        const found = options.find((option) => String(option.value) === event.target.value);
        if (found) onChange(found.value);
      }}
      className={`${inputClass} appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%234B2176%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:16px] bg-[right_14px_center] bg-no-repeat pr-10`}
    >
      <option value="" disabled>
        {placeholder}
      </option>
      {options.map((option) => (
        <option key={String(option.value)} value={String(option.value)}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
