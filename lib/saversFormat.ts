/**
 * Saveful Savers display formatters. Pure presentation of API values: no money maths, no business rules.
 * Ported from the Saveful-Business app (`src/utils/savers/format.ts`) so the portal and app read the same.
 *
 * Times are always shown in the site's timezone (`siteTimezone` from the API) via Intl.DateTimeFormat
 * (every supported browser). Month and weekday names and am/pm come from fixed
 * tables, so the output matches the design HTML on every engine (ICU versions differ, e.g. "Sep"/"Sept").
 *
 * Formats from the design HTML (B06–B22):
 *   time       "4:07 pm"           date      "30 Nov"          dateYear  "1 Dec 2026"
 *   monthYear  "Nov 2026"          dateTime  "30 Nov 1:12 pm"  weekday   "Mon"
 *   isoDate    "2026-11-30" (site-local date, for `date=` query params)
 *   window     "4:00 to 7:00 pm" · "Today 4:00 to 7:00 pm" · "30 Nov, 4:00 to 7:00 pm"
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS: Record<string, string> = {
  Mon: "Mon",
  Tue: "Tue",
  Wed: "Wed",
  Thu: "Thu",
  Fri: "Fri",
  Sat: "Sat",
  Sun: "Sun",
};

/** Words used by formatWindow (from the design HTML: "Today 4:00 to 7:00 pm"). */
const TODAY = "Today";
const TO = "to";

// ─── Money and percentages ─────────────────────────────────────────────────────────────────────────

const moneyFormats = new Map<string, Intl.NumberFormat>();

function moneyFormat(currency: string, locale: string): Intl.NumberFormat {
  const key = `${locale}|${currency}`;
  let format = moneyFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale, { style: "currency", currency });
    moneyFormats.set(key, format);
  }
  return format;
}

/**
 * Formats an API amount in minor units (`saverPriceMinor: 450`, `currency: "AUD"` → "$4.50").
 * Only shifts the decimal point for display; never use the result for calculations.
 */
export function formatMoney(minor: number, currency: string, locale = "en-AU"): string {
  const format = moneyFormat(currency.toUpperCase(), locale);
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  return format.format(minor / 10 ** digits);
}

/** What `formatMoney` puts before an amount in that currency ("$" for AUD, "NZD", "GBP"), as an input prefix. */
export function currencySymbol(currency: string, locale = "en-AU"): string {
  const parts = moneyFormat(currency.toUpperCase(), locale).formatToParts(0);
  return parts.find((part) => part.type === "currency")?.value ?? currency;
}

const percentFormat = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 1 });

/** An API percentage (whole number, or 1 decimal) as text: 93 → "93%". */
export function percent(value: number): string {
  return `${percentFormat.format(value)}%`;
}

// ─── Dates and times ───────────────────────────────────────────────────────────────────────────────

type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number; weekday: string };

const partFormats = new Map<string, Intl.DateTimeFormat>();

function partFormat(timeZone: string): Intl.DateTimeFormat {
  let format = partFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      weekday: "short",
      hourCycle: "h23",
    });
    partFormats.set(timeZone, format);
  }
  return format;
}

function toDate(value: string | Date): Date {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new RangeError(`Invalid date: ${String(value)}`);
  return date;
}

function zonedParts(value: string | Date, timeZone: string): ZonedParts {
  const parts = partFormat(timeZone).formatToParts(toDate(value));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    // Some engines print midnight as "24" even with h23.
    hour: Number(get("hour")) % 24,
    minute: Number(get("minute")),
    weekday: get("weekday"),
  };
}

function clock(p: ZonedParts): { text: string; meridiem: "am" | "pm" } {
  const meridiem = p.hour < 12 ? "am" : "pm";
  const hour12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  return { text: `${hour12}:${String(p.minute).padStart(2, "0")}`, meridiem };
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const sameDay = (a: ZonedParts, b: ZonedParts) => a.year === b.year && a.month === b.month && a.day === b.day;

export type ZonedPattern = "time" | "date" | "dateYear" | "monthYear" | "dateTime" | "weekday" | "isoDate";

/** Formats an ISO instant in the given IANA timezone with one of the design's patterns. */
export function formatInZone(iso: string | Date, timeZone: string, pattern: ZonedPattern): string {
  const p = zonedParts(iso, timeZone);
  const date = `${p.day} ${MONTHS[p.month - 1]}`;
  const time = clock(p);
  switch (pattern) {
    case "time":
      return `${time.text} ${time.meridiem}`;
    case "date":
      return date;
    case "dateYear":
      return `${date} ${p.year}`;
    case "monthYear":
      return `${MONTHS[p.month - 1]} ${p.year}`;
    case "dateTime":
      return `${date} ${time.text} ${time.meridiem}`;
    case "weekday":
      return WEEKDAYS[p.weekday] ?? p.weekday;
    case "isoDate":
      return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
  }
}

/**
 * A collection window in the site's timezone:
 * - "Today 4:00 to 7:00 pm" when it starts today at the site,
 * - "30 Nov, 4:00 to 7:00 pm" on another day,
 * - "11:30 am to 1:00 pm" when the halves differ,
 * - "Today 10:00 pm to 1 Dec, 2:00 am" when it runs past midnight.
 * `withDay: false` gives only the times ("4:00 to 7:00 pm", as B08 and B11 show under a date heading).
 */
export function formatWindow(
  start: string | Date,
  end: string | Date,
  timeZone: string,
  options: { now?: Date; withDay?: boolean } = {},
): string {
  const { now = new Date(), withDay = true } = options;
  const s = zonedParts(start, timeZone);
  const e = zonedParts(end, timeZone);
  const st = clock(s);
  const et = clock(e);

  if (!sameDay(s, e)) {
    const startDay = sameDay(s, zonedParts(now, timeZone)) ? TODAY : `${s.day} ${MONTHS[s.month - 1]},`;
    const startText = `${st.text} ${st.meridiem}`;
    const endText = `${e.day} ${MONTHS[e.month - 1]}, ${et.text} ${et.meridiem}`;
    return withDay ? `${startDay} ${startText} ${TO} ${endText}` : `${startText} ${TO} ${endText}`;
  }

  const times =
    st.meridiem === et.meridiem
      ? `${st.text} ${TO} ${et.text} ${et.meridiem}`
      : `${st.text} ${st.meridiem} ${TO} ${et.text} ${et.meridiem}`;
  if (!withDay) return times;
  if (sameDay(s, zonedParts(now, timeZone))) return `${TODAY} ${times}`;
  return `${s.day} ${MONTHS[s.month - 1]}, ${times}`;
}

// ─── Site-local input → UTC ────────────────────────────────────────────────────────────────────────

/**
 * The UTC instant of a site-local wall-clock time (`date` "YYYY-MM-DD", `time` "HH:mm") in `timeZone`.
 * Used to send collection windows the user picked in the site's local time. Correct across DST changes;
 * a time skipped by a spring-forward change resolves to the instant one hour later (like `Temporal`'s
 * "compatible" disambiguation), and a repeated time picks the first (daylight) occurrence.
 */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  if ([y, mo, d, h, mi].some((n) => !Number.isFinite(n))) throw new RangeError(`Invalid local time: ${date} ${time}`);
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  const local = (instant: number) => {
    const p = zonedParts(new Date(instant), timeZone);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  };
  const offsetAt = (instant: number) => local(instant) - Math.floor(instant / 60_000) * 60_000;
  // The zone's offsets a day either side cover any single DST change.
  const before = offsetAt(wall - 86_400_000);
  const after = offsetAt(wall + 86_400_000);
  const candidates = [...new Set([before, after])]
    .map((offset) => wall - offset)
    .filter((instant) => local(instant) === wall)
    .sort((a, b) => a - b);
  // Repeated hour: the first occurrence. Skipped hour: the offset before the change (one hour later).
  return new Date(candidates[0] ?? wall - before);
}

/** Today's date at the site ("YYYY-MM-DD"). */
export function localDateInZone(now: Date, timeZone: string): string {
  return formatInZone(now, timeZone, "isoDate");
}

/** Wall-clock "HH:mm" of an instant at the site. */
export function localTimeInZone(instant: string | Date, timeZone: string): string {
  const p = zonedParts(instant, timeZone);
  return `${pad2(p.hour)}:${pad2(p.minute)}`;
}

/** A site-local date string ("2026-12-02") as the design shows it ("2 Dec 2026"); no timezone involved. */
export function formatLocalDate(ymd: string, withYear = true): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  return withYear ? `${d} ${MONTHS[m - 1]} ${y}` : `${d} ${MONTHS[m - 1]}`;
}

/** Headline money (B17 "$480", B22 "$368"): no cents when the amount is whole dollars. Display only. */
export function formatMoneyShort(minor: number, currency: string, locale = "en-AU"): string {
  const full = formatMoney(minor, currency, locale);
  return minor % 100 === 0 ? full.replace(/[.,]00(?=\D*$)/, "") : full;
}

function hhmmTo12(hhmm: string): { text: string; meridiem: "am" | "pm" } {
  const [h, m] = hhmm.split(":").map(Number);
  const meridiem = h < 12 ? "am" : "pm";
  return { text: `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")}`, meridiem };
}

/** A local window key from the API ("12:00-14:00") as the design writes it ("12:00 to 2:00 pm"). */
export function formatLocalTimeRange(key: string): string {
  const [a, b] = key.split("-");
  if (!a || !b) return key;
  const s = hhmmTo12(a);
  const e = hhmmTo12(b);
  return s.meridiem === e.meridiem ? `${s.text} to ${e.text} ${e.meridiem}` : `${s.text} ${s.meridiem} to ${e.text} ${e.meridiem}`;
}

/** First and last local date of the month before `today` ("YYYY-MM-DD"). */
export function previousMonthRange(today: string): { from: string; to: string } {
  const [y, m] = today.split("-").map(Number);
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  const last = new Date(Date.UTC(py, pm, 0)).getUTCDate();
  const mm = String(pm).padStart(2, "0");
  return { from: `${py}-${mm}-01`, to: `${py}-${mm}-${String(last).padStart(2, "0")}` };
}

/** A site-local date ("YYYY-MM-DD") moved by whole days; calendar arithmetic only, no timezone involved. */
export function shiftLocalDate(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}

/** "1 Dec – 14 Dec 2026", or with both years when they differ; one date when from = to. Display only. */
export function formatLocalRange(from: string, to: string): string {
  if (from === to) return formatLocalDate(from);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${formatLocalDate(from, !sameYear)} – ${formatLocalDate(to)}`;
}
