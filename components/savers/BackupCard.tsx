"use client";

/**
 * Backup card for business charges (CONTRACT B.10, PF2 task 1, anchor `#backup-card`; the business app links here).
 * `POST …/setup` → SetupIntent `clientSecret` → Stripe Payment Element `confirmSetup` → the card appears after Stripe's
 * `setup_intent.succeeded` webhook, so `GET` is polled for a few seconds. Needs NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
 * (same Stripe account and mode as svforb).
 */
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SaversNotice, useLoadEffect } from "@/components/savers/ui";
import { saversCopy } from "@/lib/savers/copy";
import { isWriteRefused, saversErrorMessage } from "@/lib/savers/errors";
import { getBusinessPaymentMethod, setupBusinessPaymentMethod } from "@/lib/saversApi";
import type { BusinessPaymentMethod } from "@/lib/saversTypes";

const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";
let stripePromise: Promise<Stripe | null> | null = null;
function getStripe() {
  if (!PUBLISHABLE_KEY) return null;
  stripePromise ??= loadStripe(PUBLISHABLE_KEY);
  return stripePromise;
}

/** [DRAFT] strings for the web form (no design); listed for sign-off. */
export const BACKUP_CARD_WEB_COPY = {
  save: "Save card",
  saving: "Saving…",
  cancel: "Cancel",
  waiting: "Card saved. It can take a few seconds to show here.",
  notConfigured: "Card details can't be added here yet. Please try again later.",
};

/**
 * Whose card this is. Sell More charges the same saved card through its own routes, with its own words and colour; left
 * out, everything is as it was for Savers.
 */
export type BackupCardSource = {
  get: () => Promise<BusinessPaymentMethod>;
  setup: () => Promise<{ clientSecret: string }>;
  errorMessage: (error: unknown) => string;
  isRefused: (error: unknown) => boolean;
};
export type BackupCardText = { title: string; body: string; none: string; add: string; change: string };
const SAVERS_SOURCE: BackupCardSource = {
  get: getBusinessPaymentMethod,
  setup: setupBusinessPaymentMethod,
  errorMessage: saversErrorMessage,
  isRefused: isWriteRefused,
};
const TILE = { savers: "bg-savers-blue-tint text-savers-blue", sellMore: "bg-sell-more-tint text-sell-more" } as const;

/** "Visa •••• 4242, expires 12/30" (api/S4); direct debit has no expiry. */
export function describePaymentMethod(method: NonNullable<BusinessPaymentMethod>) {
  const brand =
    method.brand === "au_becs_debit"
      ? saversCopy.backupCard.directDebit
      : method.brand.charAt(0).toUpperCase() + method.brand.slice(1);
  const expiry =
    method.expMonth && method.expYear
      ? `${String(method.expMonth).padStart(2, "0")}/${String(method.expYear).slice(-2)}`
      : null;
  return saversCopy.backupCard.saved(brand, method.last4, expiry);
}

export function BackupCard({
  canWrite,
  onRefused,
  source = SAVERS_SOURCE,
  text = saversCopy.backupCard,
  tone = "savers",
  buttonClassName,
  onSaved,
  frame = (card) => card,
}: {
  canWrite: boolean;
  onRefused: () => void;
  /** Must keep the same identity between renders. */
  source?: BackupCardSource;
  text?: BackupCardText;
  tone?: keyof typeof TILE;
  /** The button size of the pages around it. */
  buttonClassName?: string;
  onSaved?: () => void;
  /** Drawn around the card, and only when there is a card to show. */
  frame?: (card: ReactNode) => ReactNode;
}) {
  const [method, setMethod] = useState<BusinessPaymentMethod | undefined>(undefined);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  // Only head office may see the saved card: everybody else gets the page's own "ask your head office" state.
  const [hidden, setHidden] = useState(false);
  const refused = useRef(onRefused);
  useEffect(() => {
    refused.current = onRefused;
  }, [onRefused]);

  const load = useCallback(async () => {
    try {
      const next = await source.get();
      setMethod(next ?? null);
      return next ?? null;
    } catch (err) {
      setMethod(null);
      if (source.isRefused(err)) {
        setHidden(true);
        refused.current();
      } else setError(source.errorMessage(err));
      return null;
    }
  }, [source]);

  useLoadEffect(load);

  const start = async () => {
    setError(null);
    setInfo(null);
    if (!getStripe()) {
      setError(BACKUP_CARD_WEB_COPY.notConfigured);
      return;
    }
    setStarting(true);
    try {
      const { clientSecret: secret } = await source.setup();
      setClientSecret(secret);
    } catch (err) {
      if (source.isRefused(err)) onRefused();
      else setError(source.errorMessage(err));
    } finally {
      setStarting(false);
    }
  };

  /** After confirmSetup: poll GET every second for up to 8 s until the webhook has saved the new method. */
  const afterConfirm = async () => {
    setClientSecret(null);
    setInfo(BACKUP_CARD_WEB_COPY.waiting);
    const before = method ? `${method.brand}${method.last4}` : null;
    for (let i = 0; i < 8; i += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 1000));
      const next = await load();
      if (next && `${next.brand}${next.last4}` !== before) {
        setInfo(null);
        onSaved?.();
        return;
      }
    }
    onSaved?.();
  };

  const stripe = useMemo(() => getStripe(), []);

  if (hidden) return null;

  return frame(
    <section id="backup-card" className="scroll-mt-24 rounded-xl border border-[#E7E4DC] p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${TILE[tone]}`}>
            <CreditCard className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <p className="font-saveful-semibold text-sm text-[#1A1A1B]">{text.title}</p>
            <p className="font-saveful text-sm text-[#6B6A65]">{text.body}</p>
            <p className="mt-1 font-saveful text-sm text-[#1A1A1B]" data-testid="backup-card-status">
              {method === undefined ? "…" : method ? describePaymentMethod(method) : text.none}
            </p>
          </div>
        </div>
        {canWrite && !clientSecret ? (
          <Button type="button" variant="secondary" size="sm" className={buttonClassName} disabled={starting || method === undefined} onClick={() => void start()}>
            {method ? text.change : text.add}
          </Button>
        ) : null}
      </div>

      {error ? (
        <div className="mt-3">
          <SaversNotice tone="danger" title={error} />
        </div>
      ) : null}
      {info ? (
        <div className="mt-3">
          <SaversNotice tone="info" title={info} />
        </div>
      ) : null}

      {clientSecret && stripe ? (
        <div className="mt-4">
          <Elements stripe={stripe} options={{ clientSecret, appearance: { theme: "stripe" } }}>
            <SetupForm onDone={() => void afterConfirm()} onCancel={() => setClientSecret(null)} />
          </Elements>
        </div>
      ) : null}
    </section>,
  );
}

function SetupForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!stripe || !elements) return;
    setBusy(true);
    setError(null);
    const result = await stripe.confirmSetup({
      elements,
      redirect: "if_required",
      confirmParams: { return_url: `${window.location.origin}${window.location.pathname}#backup-card` },
    });
    setBusy(false);
    if (result.error) {
      setError(result.error.message ?? saversCopy.genericError);
      return;
    }
    onDone();
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-3"
    >
      <PaymentElement />
      {error ? <SaversNotice tone="danger" title={error} /> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={busy}>
          {BACKUP_CARD_WEB_COPY.cancel}
        </Button>
        <Button type="submit" size="sm" disabled={busy || !stripe}>
          {busy ? BACKUP_CARD_WEB_COPY.saving : BACKUP_CARD_WEB_COPY.save}
        </Button>
      </div>
    </form>
  );
}
