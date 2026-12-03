"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { getEntitlements } from "@/lib/businessApi";
import { useBusinessSession } from "@/lib/businessAuth";
import { BillingCard } from "@/components/business/BillingCard";

type Phase = "confirming" | "active" | "processing";

const subscribeNothing = () => () => undefined;

/**
 * Stripe sends the buyer here after checkout. The page must never be blank: this route is public
 * (the shell doesn't redirect it), so a buyer who comes back without a session in this browser
 * (expired token, or checkout started on another domain) gets a sign-in step instead of nothing.
 */
export default function BillingSuccessPage() {
  const user = useBusinessSession();
  // False during the server render and hydration, true after: the session lives in localStorage.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);

  if (!mounted) return <BillingCard icon="spinner" title="Confirming your payment" body="One moment…" />;
  if (!user) {
    return (
      <BillingCard
        icon="done"
        title="Payment received"
        body="Thanks — your payment went through. Sign in to your Saveful for Business account to see your plan."
        action={{ href: "/login?portal=business", label: "Sign in" }}
      />
    );
  }
  return <ConfirmPlan />;
}

function ConfirmPlan() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("confirming");

  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    let timer: number | undefined;
    const poll = async () => {
      attempts += 1;
      try {
        const entitlements = await getEntitlements();
        if (cancelled) return;
        if (entitlements?.entitled) {
          setPhase("active");
          timer = window.setTimeout(() => router.replace("/business/home"), 1200);
          return;
        }
      } catch {
        /* the webhook may not have landed yet: keep polling */
      }
      if (cancelled) return;
      if (attempts >= 8) {
        setPhase("processing");
        return;
      }
      timer = window.setTimeout(() => void poll(), 1500);
    };
    void poll();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [router]);

  if (phase === "active") {
    return (
      <BillingCard
        icon="done"
        title="Your plan is active"
        body="Taking you to Home…"
        action={{ href: "/business/home", label: "Go to Home" }}
      />
    );
  }
  if (phase === "processing") {
    return (
      <BillingCard
        icon="done"
        title="Payment received"
        body="We're still activating your plan. It usually takes less than a minute — Home will update as soon as it's ready."
        action={{ href: "/business/home", label: "Go to Home" }}
        secondary={{ href: "/business/plans", label: "View plans" }}
      />
    );
  }
  return (
    <BillingCard
      icon="spinner"
      title="Confirming your plan"
      body="Your payment went through. We're switching your plan on now."
      action={{ href: "/business/home", label: "Go to Home" }}
    />
  );
}
