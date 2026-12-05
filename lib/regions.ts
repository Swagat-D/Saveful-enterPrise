// Derives a state / territory from a site's address and postcode.
// The platform API stores only a country per organisation, so the admin
// filters work out the state from where the organisation's sites are.

type Region = { code: string; name: string; aliases?: string[] };

const AU_STATES: Region[] = [
  { code: "NSW", name: "New South Wales" },
  { code: "VIC", name: "Victoria" },
  { code: "QLD", name: "Queensland" },
  { code: "SA", name: "South Australia" },
  { code: "WA", name: "Western Australia" },
  { code: "TAS", name: "Tasmania" },
  { code: "NT", name: "Northern Territory" },
  { code: "ACT", name: "Australian Capital Territory" },
];

const IN_STATES: Region[] = [
  { code: "AN", name: "Andaman and Nicobar Islands" },
  { code: "AP", name: "Andhra Pradesh" },
  { code: "AR", name: "Arunachal Pradesh" },
  { code: "AS", name: "Assam" },
  { code: "BR", name: "Bihar" },
  { code: "CH", name: "Chandigarh" },
  { code: "CG", name: "Chhattisgarh" },
  { code: "DN", name: "Dadra and Nagar Haveli and Daman and Diu" },
  { code: "DL", name: "Delhi", aliases: ["New Delhi", "NCT of Delhi"] },
  { code: "GA", name: "Goa" },
  { code: "GJ", name: "Gujarat" },
  { code: "HR", name: "Haryana" },
  { code: "HP", name: "Himachal Pradesh" },
  { code: "JK", name: "Jammu and Kashmir", aliases: ["Jammu & Kashmir"] },
  { code: "JH", name: "Jharkhand" },
  { code: "KA", name: "Karnataka" },
  { code: "KL", name: "Kerala" },
  { code: "LA", name: "Ladakh" },
  { code: "LD", name: "Lakshadweep" },
  { code: "MP", name: "Madhya Pradesh" },
  { code: "MH", name: "Maharashtra" },
  { code: "MN", name: "Manipur" },
  { code: "ML", name: "Meghalaya" },
  { code: "MZ", name: "Mizoram" },
  { code: "NL", name: "Nagaland" },
  { code: "OD", name: "Odisha", aliases: ["Orissa"] },
  { code: "PY", name: "Puducherry", aliases: ["Pondicherry"] },
  { code: "PB", name: "Punjab" },
  { code: "RJ", name: "Rajasthan" },
  { code: "SK", name: "Sikkim" },
  { code: "TN", name: "Tamil Nadu" },
  { code: "TS", name: "Telangana" },
  { code: "TR", name: "Tripura" },
  { code: "UP", name: "Uttar Pradesh" },
  { code: "UK", name: "Uttarakhand", aliases: ["Uttaranchal"] },
  { code: "WB", name: "West Bengal" },
];

const REGIONS: Record<string, Region[]> = { AU: AU_STATES, IN: IN_STATES };

const COUNTRY_CODES: Record<string, string> = { australia: "AU", au: "AU", india: "IN", in: "IN" };

function countryKey(country: string) {
  return COUNTRY_CODES[country.trim().toLowerCase()] ?? "";
}

// Australia Post ranges. PO box ranges (e.g. 1000-1999 NSW) are included.
function auStateFromPostcode(postcode: number): string {
  if ((postcode >= 200 && postcode <= 299) || (postcode >= 2600 && postcode <= 2618) || (postcode >= 2900 && postcode <= 2920)) return "ACT";
  if (postcode >= 800 && postcode <= 999) return "NT";
  if ((postcode >= 1000 && postcode <= 2599) || (postcode >= 2619 && postcode <= 2899) || (postcode >= 2921 && postcode <= 2999)) return "NSW";
  if ((postcode >= 3000 && postcode <= 3999) || (postcode >= 8000 && postcode <= 8999)) return "VIC";
  if ((postcode >= 4000 && postcode <= 4999) || (postcode >= 9000 && postcode <= 9999)) return "QLD";
  if (postcode >= 5000 && postcode <= 5999) return "SA";
  if (postcode >= 6000 && postcode <= 6999) return "WA";
  if (postcode >= 7000 && postcode <= 7999) return "TAS";
  return "";
}

// India PIN codes: the first two or three digits identify the postal circle.
function inStateFromPin(pin: string): string {
  const p3 = Number(pin.slice(0, 3));
  const p2 = Number(pin.slice(0, 2));
  if (p3 === 403) return "GA";
  if (p3 === 744) return "AN";
  if (Number(pin) >= 682551 && Number(pin) <= 682559) return "LD";
  if (p3 === 160) return "CH";
  if (p3 === 194) return "LA";
  if (p3 === 605) return "PY";
  if (p3 === 737) return "SK";
  if (p3 === 790 || p3 === 791 || p3 === 792) return "AR";
  if (p3 === 793 || p3 === 794) return "ML";
  if (p3 === 795) return "MN";
  if (p3 === 796) return "MZ";
  if (p3 === 797 || p3 === 798) return "NL";
  if (p3 === 799) return "TR";
  if (p3 >= 246 && p3 <= 249) return "UK";
  if (p3 === 263) return "UK";
  if (p2 === 11) return "DL";
  if (p2 === 12 || p2 === 13) return "HR";
  if (p2 >= 14 && p2 <= 16) return "PB";
  if (p2 === 17) return "HP";
  if (p2 === 18 || p2 === 19) return "JK";
  if (p2 >= 20 && p2 <= 28) return "UP";
  if (p2 >= 30 && p2 <= 34) return "RJ";
  if (p2 >= 36 && p2 <= 39) return "GJ";
  if (p2 >= 40 && p2 <= 44) return "MH";
  if (p2 >= 45 && p2 <= 48) return "MP";
  if (p2 === 49) return "CG";
  if (p2 === 50) return "TS";
  if (p2 >= 51 && p2 <= 53) return "AP";
  if (p2 >= 56 && p2 <= 59) return "KA";
  if (p2 >= 60 && p2 <= 64) return "TN";
  if (p2 >= 67 && p2 <= 69) return "KL";
  if (p2 >= 70 && p2 <= 74) return "WB";
  if (p2 >= 75 && p2 <= 77) return "OD";
  if (p2 === 78) return "AS";
  if (p2 === 80 || p2 === 81 || p2 === 84 || p2 === 85) return "BR";
  if (p2 === 82 || p2 === 83) return "JH";
  return "";
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stateFromText(country: string, text: string): string {
  const regions = REGIONS[country];
  if (!regions || !text) return "";
  // Full names first (longest first so "Western Australia" wins over "Australia"-like overlaps).
  const byName = regions
    .flatMap((region) => [region.name, ...(region.aliases ?? [])].map((label) => ({ code: region.code, label })))
    .sort((a, b) => b.label.length - a.label.length);
  for (const item of byName) {
    if (new RegExp(`\\b${escapeRegex(item.label)}\\b`, "i").test(text)) return item.code;
  }
  // Abbreviations only for Australia: Indian two-letter codes collide with ordinary words.
  if (country === "AU") {
    const match = text.match(/\b(NSW|VIC|QLD|SA|WA|TAS|NT|ACT)\b/);
    if (match) return match[1];
  }
  return "";
}

function postcodeFrom(country: string, postcode: string | null | undefined, address: string) {
  const digits = country === "IN" ? 6 : 4;
  const clean = (postcode ?? "").replace(/\s/g, "");
  if (new RegExp(`^\\d{${digits}}$`).test(clean)) return clean;
  const matches = address.match(new RegExp(`\\b\\d{${digits}}\\b`, "g"));
  return matches?.[matches.length - 1] ?? "";
}

/** State / territory code for a site, or "" when it cannot be worked out. */
export function deriveState(country: string, address: string | null | undefined, postcode?: string | null): string {
  const code = countryKey(country);
  if (!code) return "";
  const text = address ?? "";
  const fromText = stateFromText(code, text);
  if (fromText) return fromText;
  const pc = postcodeFrom(code, postcode, text);
  if (!pc) return "";
  return code === "AU" ? auStateFromPostcode(Number(pc)) : inStateFromPin(pc);
}

/** Full name for a state code, e.g. "QLD" → "Queensland". Falls back to the code. */
export function stateName(country: string, state: string): string {
  if (!state) return "";
  const code = countryKey(country);
  const regions = code ? REGIONS[code] : Object.values(REGIONS).flat();
  return regions.find((region) => region.code === state)?.name ?? state;
}
