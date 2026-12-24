"use client";

/**
 * Repeat listings waiting for the business (CONTRACT B.3 S14a): a recurring rule makes a draft 24 hours before each
 * window, and a draft nobody confirms by the end of its window is deleted. Same steps as the business app's confirm
 * sheet: change price or quantity (a normal draft PATCH), tick the declaration, `POST /savers/listings/:id/confirm`.
 */
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import { Checkbox, Field, SaversNotice, SaversSection, inputClass, useLoadEffect } from "@/components/savers/ui";
import { saversCopy } from "@/lib/savers/copy";
import { getSaversError, isWriteRefused, saversErrorMessage } from "@/lib/savers/errors";
import { MAX_QUANTITY, parseMoneyInput, publishErrorTarget } from "@/lib/savers/listingForm";
import { confirmListing, createIdempotencyKey, listListings, updateListing } from "@/lib/saversApi";
import { currencySymbol, formatWindow } from "@/lib/saversFormat";
import type { SaversListing, SaversListingRow, SiteId } from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

/** The site's repeat listings to confirm, each opening its confirm form. Nothing while there are none. */
export function RepeatListingsToConfirm({ siteId, timeZone }: { siteId: SiteId | undefined; timeZone: string | null }) {
  const ws = useSaversWorkspace();
  const c = saversCopy.recurring;
  const [state, setState] = useState<{ siteId: SiteId; rows: SaversListingRow[] } | null>(null);

  const load = useCallback(async () => {
    if (siteId == null) return;
    try {
      const drafts = await listListings({ siteId, tab: "DRAFT", page: 1, pageSize: 100 });
      setState({ siteId, rows: drafts.rows.filter((row) => row.awaitingConfirmation) });
    } catch {
      // Extra information beside the page's own list, which reports its own errors.
      setState({ siteId, rows: [] });
    }
  }, [siteId]);
  useLoadEffect(load);

  const rows = state && state.siteId === siteId ? state.rows : [];
  if (ws.readOnly || rows.length === 0) return null;
  return (
    <div className="flex flex-col gap-2" data-testid="repeat-to-confirm">
      {rows.map((row) => (
        <SaversNotice
          key={row.id}
          tone="warning"
          title={
            timeZone ? `${row.name} · ${formatWindow(row.collectionStart, row.collectionEnd, timeZone)}` : row.name
          }
          body={c.reasonConfirm}
          action={
            <Button href={ws.href(`/listings/${encodeURIComponent(row.id)}`)} size="sm">
              {c.confirm}
            </Button>
          }
        />
      ))}
    </div>
  );
}

export function ConfirmRepeatListing({
  listing,
  onChanged,
  onConfirmed,
}: {
  listing: SaversListing;
  /** Price or quantity saved on the draft (it has a new version). */
  onChanged: (listing: SaversListing) => void;
  onConfirmed: (listing: SaversListing) => void;
}) {
  const ws = useSaversWorkspace();
  const c = saversCopy.recurring;
  const [price, setPrice] = useState(() => (listing.saverPriceMinor / 100).toFixed(2));
  const [quantity, setQuantity] = useState(() => String(listing.quantityTotal));
  const [declared, setDeclared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  // One key per confirm; kept for a retry after a network failure, renewed once the server has answered.
  const [key, setKey] = useState(createIdempotencyKey);

  const saverPriceMinor = parseMoneyInput(price);
  const quantityTotal = /^\d+$/.test(quantity) ? Number(quantity) : null;
  const priceError = saverPriceMinor === null || saverPriceMinor <= 0 ? saversCopy.listing.priceRequired : null;
  const quantityError =
    quantityTotal === null || quantityTotal < 1 || quantityTotal > MAX_QUANTITY ? saversCopy.listing.invalidQuantity : null;
  const termsVersion = ws.activation?.termsVersion;
  const ready = !priceError && !quantityError && declared && Boolean(termsVersion) && !busy && !ws.readOnly;

  const confirm = async () => {
    if (!ready || !termsVersion || saverPriceMinor === null || quantityTotal === null) return;
    setBusy(true);
    setError(null);
    try {
      const patch: { saverPriceMinor?: number; quantityTotal?: number } = {};
      if (saverPriceMinor !== listing.saverPriceMinor) patch.saverPriceMinor = saverPriceMinor;
      if (quantityTotal !== listing.quantityTotal) patch.quantityTotal = quantityTotal;
      if (Object.keys(patch).length) onChanged(await updateListing(listing.id, { ...patch, version: listing.version }));
      onConfirmed(await confirmListing(listing.id, { declarationAccepted: true, termsVersion }, key));
    } catch (err) {
      const e = getSaversError(err);
      if (e.kind !== "network") setKey(createIdempotencyKey());
      if (e.status === 404) setGone(true);
      else if (isWriteRefused(err)) {
        ws.setReadOnly(true);
        setError(saversCopy.activation.readOnly);
      } else if (e.code === "SAVERS_VERSION_CONFLICT") setError(saversErrorMessage(err));
      else setError(e.code ? publishErrorTarget(e.code, e.details).message : saversErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (gone) return <SaversNotice tone="info" title={c.skipped} />;
  return (
    <SaversSection title={c.confirmTitle}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void confirm();
        }}
      >
        <SaversNotice tone="info" title={c.reasonConfirm} />
        {error ? <SaversNotice tone="danger" title={error} /> : null}
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={saversCopy.bulk.saverPrice} required htmlFor="confirm-price" error={priceError}>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-saveful text-sm text-[#6B6A65]">
                {currencySymbol(listing.currency)}
              </span>
              <input
                id="confirm-price"
                className={cn(inputClass, currencySymbol(listing.currency).length > 1 ? "pl-12" : "pl-7")}
                inputMode="decimal"
                value={price}
                disabled={ws.readOnly}
                aria-invalid={Boolean(priceError)}
                onChange={(event) => setPrice(event.target.value)}
              />
            </div>
          </Field>
          <Field label={saversCopy.bulk.quantity} required htmlFor="confirm-quantity" error={quantityError}>
            <input
              id="confirm-quantity"
              className={inputClass}
              inputMode="numeric"
              value={quantity}
              disabled={ws.readOnly}
              aria-invalid={Boolean(quantityError)}
              onChange={(event) => setQuantity(event.target.value.replace(/\D/g, ""))}
            />
          </Field>
        </div>
        <Checkbox checked={declared} onChange={setDeclared} disabled={ws.readOnly} label={c.declaration} />
        <div className="flex justify-end">
          <Button type="submit" className="!bg-savers-blue" disabled={!ready}>
            {c.confirm}
          </Button>
        </div>
      </form>
    </SaversSection>
  );
}
