"use client";

/**
 * Recall a batch in the browser (PF2 task 4; CONTRACT B.6 `POST /savers/recalls`). No design: all text is
 * [DRAFT] in lib/savers/copy.ts `recall`. `?listing=<id>` prefills the batch number and product from a listing.
 * A confirm step comes first (never `window.confirm`); one idempotency key per form.
 */
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import {
  ConfirmDialog,
  Field,
  SaversNotice,
  SaversPage,
  SaversSection,
  inputClass,
} from "@/components/savers/ui";
import { Button } from "@/components/ui/button";
import { saversCopy } from "@/lib/savers/copy";
import { getSaversError, saversErrorCopy, saversErrorMessage } from "@/lib/savers/errors";
import { createIdempotencyKey, createRecall, getListing } from "@/lib/saversApi";
import type { RecallResponse } from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

export function RecallScreen() {
  const ws = useSaversWorkspace();
  const search = useSearchParams();
  const listingId = search.get("listing");
  const c = saversCopy.recall;
  const [batch, setBatch] = useState("");
  const [productId, setProductId] = useState<string | null>(search.get("product"));
  const [reason, setReason] = useState("");
  const [instructions, setInstructions] = useState("");
  const [reasonError, setReasonError] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [result, setResult] = useState<RecallResponse | null>(null);
  const [key] = useState(createIdempotencyKey);

  useEffect(() => {
    if (!listingId) return;
    getListing(listingId)
      .then((l) => {
        if (l.batchNumber) setBatch((b) => b || l.batchNumber || "");
        if (l.productId) setProductId((p) => p ?? l.productId);
      })
      .catch(() => undefined);
  }, [listingId]);

  const valid = Boolean(batch.trim() && reason.trim() && instructions.trim());
  const back = listingId
    ? { href: ws.href(`/listings/${encodeURIComponent(listingId)}`), label: saversCopy.header.back }
    : { href: ws.href("/listings"), label: saversCopy.header.back };

  const send = async () => {
    if (busy || !valid) return;
    setBusy(true);
    setError(null);
    try {
      setResult(
        await createRecall(
          {
            batchNumber: batch.trim(),
            ...(productId ? { productId } : {}),
            reason: reason.trim(),
            instructions: instructions.trim(),
          },
          key,
        ),
      );
      setConfirmOpen(false);
    } catch (e) {
      setConfirmOpen(false);
      const err = getSaversError(e);
      if (err.status === 403) {
        if (err.code === "SAVERS_VIEW_ONLY") ws.setReadOnly(true);
        setForbidden(true);
      } else if (err.code === "SAVERS_REASON_REQUIRED") {
        setReasonError(true);
      } else {
        setError(err.code ? saversErrorCopy(err.code, err.details) : saversErrorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <SaversPage title={c.title} subtitle={c.intro} back={back} width="narrow">
      {forbidden ? <SaversNotice tone="info" title={c.notAllowed} /> : null}
      {result ? (
        <SaversNotice
          tone="success"
          title={c.done(result.affectedOrders, result.removedListings, result.cancelledOrders)}
        />
      ) : (
        <SaversSection>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (valid) setConfirmOpen(true);
            }}
          >
            <Field label={c.batch} required htmlFor="recall-batch">
              <input id="recall-batch" className={inputClass} value={batch} onChange={(e) => setBatch(e.target.value)} />
            </Field>
            <Field label={c.reason} required htmlFor="recall-reason" error={reasonError ? saversCopy.listing.required : null}>
              <textarea
                id="recall-reason"
                className={cn(inputClass, "min-h-20")}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setReasonError(false);
                }}
              />
            </Field>
            <Field label={c.instructions} required htmlFor="recall-instructions">
              <textarea
                id="recall-instructions"
                className={cn(inputClass, "min-h-20")}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
            </Field>
            {error ? <SaversNotice tone="danger" title={error} /> : null}
            <Button type="submit" className="w-fit !bg-savers-red" disabled={!valid || busy || forbidden || ws.readOnly}>
              {c.submit}
            </Button>
          </form>
        </SaversSection>
      )}
      <ConfirmDialog
        open={confirmOpen}
        title={c.confirmTitle}
        body={c.confirmBody}
        confirmLabel={c.confirm}
        danger
        busy={busy}
        onConfirm={() => void send()}
        onClose={() => setConfirmOpen(false)}
      />
    </SaversPage>
  );
}
