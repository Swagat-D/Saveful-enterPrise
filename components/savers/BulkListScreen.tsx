"use client";

/**
 * List several products in the browser (PF2 task 9; CONTRACT B.3 `POST /savers/listings/bulk`). No design:
 * copy is [DRAFT] in lib/savers/copy.ts `bulk`; the declaration is B07's wording.
 * Step 1 picks saved products of one kind (`?kind=BAG|ITEM`, max 50). Step 2 sets one collection window, one
 * food date and each row's price and quantity; errors come back per row and published rows stay ticked.
 * One idempotency key per request body: any change makes a new one.
 */
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSiteSettings } from "@/components/savers/hooks";
import { LIST_FOOD } from "@/components/savers/ListFoodScreen";
import { SaversNav } from "@/components/savers/SaversNav";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import {
  Checkbox,
  ChipGroup,
  Field,
  SaversError,
  SaversLoading,
  SaversNotice,
  SaversPage,
  SaversSection,
  inputClass,
  useLoadEffect,
} from "@/components/savers/ui";
import { saversCopy } from "@/lib/savers/copy";
import { getSaversError, isWriteRefused, saversErrorMessage } from "@/lib/savers/errors";
import { applyBulkResult, bulkItems, type BulkRow } from "@/lib/savers/listingEfficiency";
import { parseMoneyInput, publishErrorTarget, windowInstants } from "@/lib/savers/listingForm";
import { FOOD_DATE_LABELS } from "@/lib/savers/taxonomy";
import { bulkCreateListings, createIdempotencyKey, listProducts } from "@/lib/saversApi";
import { formatInZone, formatLocalTimeRange, formatMoney } from "@/lib/saversFormat";
import type { FoodDateType, ProductKind, SaversProductRow } from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

/** [DRAFT] Browser-only table header: for sign-off. */
export const BULK_WEB_COPY = { product: "Product" };

const MAX_ROWS = 50;
const DATE_TYPES: FoodDateType[] = ["USE_BY", "BEST_BEFORE", "NOT_APPLICABLE"];

const toPrice = (minor: number | null) => (minor === null ? "" : (minor / 100).toFixed(2));

export function BulkListScreen() {
  const ws = useSaversWorkspace();
  const search = useSearchParams();
  const kind: ProductKind = search.get("kind") === "ITEM" ? "ITEM" : "BAG";
  const siteId = ws.currentSite?.siteId ?? null;
  const c = saversCopy.bulk;
  const [products, setProducts] = useState<SaversProductRow[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [rows, setRows] = useState<BulkRow[] | null>(null);

  const load = useCallback(async () => {
    if (siteId == null) return;
    setProducts(null);
    setPicked([]);
    setRows(null);
    setLoadError(null);
    try {
      const res = await listProducts({ kind, siteId, page: 1, pageSize: 100 });
      setProducts(res.rows);
    } catch (err) {
      setLoadError(err);
    }
  }, [kind, siteId]);

  useLoadEffect(load);

  const back = { href: ws.href("/products"), label: saversCopy.header.back };

  if (rows) {
    return (
      <SaversPage title={c.title} subtitle={c.intro} back={back}>
        <BulkForm initial={rows} onCancel={() => setRows(null)} />
      </SaversPage>
    );
  }

  const toggle = (id: string) =>
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= MAX_ROWS ? prev : [...prev, id]));

  const start = () => {
    if (!products) return;
    setRows(
      products
        .filter((p) => picked.includes(p.id))
        .map((p) => ({
          productId: p.id,
          name: p.name,
          referencePrice: toPrice(p.referencePriceMinor),
          saverPrice: toPrice(p.saverPriceMinor),
          quantity: "1",
        })),
    );
  };

  return (
    <SaversPage
      title={c.title}
      subtitle={c.intro}
      back={back}
      actions={
        <Button type="button" disabled={picked.length === 0 || ws.readOnly} onClick={start}>
          {c.select(picked.length)}
        </Button>
      }
    >
      <SaversNav />
      {picked.length >= MAX_ROWS ? <SaversNotice tone="info" title={c.maxRows} /> : null}
      {loadError ? (
        <SaversError message={saversErrorMessage(loadError)} onRetry={() => void load()} />
      ) : !products ? (
        <SaversLoading rows={4} />
      ) : products.length === 0 ? (
        <SaversNotice tone="info" title={saversCopy.notFound} />
      ) : (
        <SaversSection flush>
          <ul className="divide-y divide-[#EFEDE7]">
            {products.map((p) => (
              <li key={p.id} className="px-5 py-3">
                <Checkbox checked={picked.includes(p.id)} onChange={() => toggle(p.id)} label={p.name} />
              </li>
            ))}
          </ul>
        </SaversSection>
      )}
    </SaversPage>
  );
}

function BulkForm({ initial, onCancel }: { initial: BulkRow[]; onCancel: () => void }) {
  const ws = useSaversWorkspace();
  const siteId = ws.currentSite?.siteId ?? null;
  const { settings, timeZone } = useSiteSettings(siteId);
  const c = saversCopy.bulk;
  const t = LIST_FOOD;
  const currency = ws.activation?.market.currency ?? null;

  const [rows, setRows] = useState<BulkRow[]>(initial);
  const [windowDate, setWindowDate] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [dateType, setDateType] = useState<FoodDateType>("BEST_BEFORE");
  const [foodDate, setFoodDate] = useState("");
  const [declared, setDeclared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [key, setKey] = useState(createIdempotencyKey);
  const [prefilled, setPrefilled] = useState(false);

  // Site defaults prefill the shared window once, never over the user's choice (adjusting state during render).
  if (!prefilled && settings && timeZone) {
    setPrefilled(true);
    if (!start && !end && settings.defaultWindowStartLocal && settings.defaultWindowEndLocal) {
      setWindowDate(formatInZone(new Date(), timeZone, "isoDate"));
      setStart(settings.defaultWindowStartLocal);
      setEnd(settings.defaultWindowEndLocal);
    }
  }

  const fresh = () => setKey(createIdempotencyKey()); // a changed body needs a new key
  const pending = useMemo(() => rows.filter((r) => !r.listedId), [rows]);
  const ready =
    pending.length > 0 &&
    Boolean(windowDate && start && end && timeZone) &&
    (dateType === "NOT_APPLICABLE" || Boolean(foodDate)) &&
    declared &&
    pending.every(
      (r) => parseMoneyInput(r.saverPrice) !== null && parseMoneyInput(r.referencePrice) !== null && Number(r.quantity) >= 1,
    );

  const update = (productId: string, patch: Partial<BulkRow>) => {
    setRows((prev) => prev.map((r) => (r.productId === productId ? { ...r, ...patch, error: undefined } : r)));
    fresh();
  };
  const remove = (productId: string) => {
    setRows((prev) => prev.filter((r) => r.productId !== productId));
    fresh();
  };

  const publish = async () => {
    const termsVersion = ws.activation?.termsVersion;
    if (!ready || busy || !termsVersion || !timeZone || siteId == null) return;
    const w = windowInstants({ windowDate, windowStart: start, windowEnd: end }, timeZone);
    if (!w) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await bulkCreateListings(
        {
          siteId,
          collectionStart: w.start,
          collectionEnd: w.end,
          items: bulkItems(pending, dateType, foodDate || null),
          declarationAccepted: true,
          termsVersion,
        },
        key,
      );
      const updated = applyBulkResult(pending, res);
      setRows((prev) => prev.map((r) => updated.find((u) => u.productId === r.productId) ?? r));
      setResult(c.result(res.created.length, res.errors.length));
      fresh();
    } catch (e) {
      const err = getSaversError(e);
      if (isWriteRefused(e)) ws.setReadOnly(true);
      setError(
        isWriteRefused(e)
          ? saversCopy.activation.readOnly
          : err.code
            ? publishErrorTarget(err.code, err.details).message
            : saversErrorMessage(e),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {result ? <SaversNotice tone="success" title={result} /> : null}
      {error ? <SaversNotice tone="danger" title={error} /> : null}

      <SaversSection title={saversCopy.recurring.window}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={saversCopy.listing.windowDate} required htmlFor="bulk-date">
            <input id="bulk-date" type="date" className={inputClass} value={windowDate} onChange={(e) => { setWindowDate(e.target.value); fresh(); }} />
          </Field>
          <Field label={saversCopy.listing.windowStart} required htmlFor="bulk-start">
            <input id="bulk-start" type="time" className={inputClass} value={start} onChange={(e) => { setStart(e.target.value); fresh(); }} />
          </Field>
          <Field label={saversCopy.listing.windowEnd} required htmlFor="bulk-end">
            <input id="bulk-end" type="time" className={inputClass} value={end} onChange={(e) => { setEnd(e.target.value); fresh(); }} />
          </Field>
        </div>
        {start && end ? (
          <p className="mt-2 font-saveful text-sm text-[#6B6A65]">{formatLocalTimeRange(`${start}-${end}`)}</p>
        ) : null}
        <div className="mt-5 flex flex-col gap-3">
          <ChipGroup
            label={t.b06.foodDate}
            options={DATE_TYPES.map((d) => ({ key: d, label: FOOD_DATE_LABELS[d] }))}
            value={[dateType]}
            onToggle={(d) => {
              setDateType(d);
              fresh();
            }}
          />
          {dateType !== "NOT_APPLICABLE" ? (
            <Field label={saversCopy.listing.chooseDate} required htmlFor="bulk-food-date">
              <input
                id="bulk-food-date"
                type="date"
                className={cn(inputClass, "max-w-xs")}
                value={foodDate}
                onChange={(e) => {
                  setFoodDate(e.target.value);
                  fresh();
                }}
              />
            </Field>
          ) : null}
        </div>
      </SaversSection>

      <SaversSection flush>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left">
            <thead>
              <tr className="border-b border-[#EFEDE7] font-saveful-semibold text-xs uppercase tracking-wide text-[#6B6A65]">
                <th className="px-5 py-3">{BULK_WEB_COPY.product}</th>
                <th className="px-3 py-3">{c.referencePrice}</th>
                <th className="px-3 py-3">{c.saverPrice}</th>
                <th className="px-3 py-3">{c.quantity}</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEDE7]">
              {rows.map((r) => (
                <tr key={r.productId} className={r.error ? "bg-[#FBE9E7]/50" : undefined}>
                  <td className="px-5 py-3 align-top">
                    <p className="font-saveful-semibold text-[15px] text-[#1A1A1B]">{r.name}</p>
                    {r.error ? <p className="font-saveful text-sm text-savers-red">{r.error}</p> : null}
                  </td>
                  {r.listedId ? (
                    <td colSpan={3} className="px-3 py-3 align-top">
                      <span className="inline-flex items-center gap-1.5 font-saveful-semibold text-sm text-savers-green">
                        <CheckCircle2 className="h-4 w-4" aria-hidden />
                        {c.listed}
                        {currency && parseMoneyInput(r.saverPrice) !== null
                          ? ` · ${formatMoney(parseMoneyInput(r.saverPrice) as number, currency)}`
                          : ""}
                      </span>
                    </td>
                  ) : (
                    <>
                      <td className="px-3 py-3 align-top">
                        <input
                          className={cn(inputClass, "w-28")}
                          inputMode="decimal"
                          value={r.referencePrice}
                          onChange={(e) => update(r.productId, { referencePrice: e.target.value })}
                          aria-label={`${c.referencePrice}: ${r.name}`}
                        />
                      </td>
                      <td className="px-3 py-3 align-top">
                        <input
                          className={cn(inputClass, "w-28")}
                          inputMode="decimal"
                          value={r.saverPrice}
                          onChange={(e) => update(r.productId, { saverPrice: e.target.value })}
                          aria-label={`${c.saverPrice}: ${r.name}`}
                        />
                      </td>
                      <td className="px-3 py-3 align-top">
                        <input
                          className={cn(inputClass, "w-20")}
                          inputMode="numeric"
                          value={r.quantity}
                          onChange={(e) => update(r.productId, { quantity: e.target.value.replace(/\D/g, "") })}
                          aria-label={`${c.quantity}: ${r.name}`}
                        />
                      </td>
                    </>
                  )}
                  <td className="px-5 py-3 text-right align-top">
                    {!r.listedId ? (
                      <Button type="button" variant="secondary" size="sm" onClick={() => remove(r.productId)}>
                        {c.remove}
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SaversSection>

      <SaversSection>
        <Checkbox
          checked={declared}
          onChange={setDeclared}
          disabled={ws.readOnly}
          label={
            <>
              {t.b07.declaration}
              <span className="font-saveful-semibold text-savers-blue">{t.b07.terms}</span>.
            </>
          }
        />
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
            {c.cancelSelect}
          </Button>
          <Button type="button" onClick={() => void publish()} disabled={!ready || busy || ws.readOnly}>
            {c.publish(pending.length)}
          </Button>
        </div>
      </SaversSection>
    </>
  );
}
