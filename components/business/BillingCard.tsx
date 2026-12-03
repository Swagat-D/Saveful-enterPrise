"use client";

import Link from "next/link";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";

/** The centred status card used by the billing return pages (success, cancelled). */
export function BillingCard({
  icon,
  title,
  body,
  action,
  secondary,
}: {
  icon: "spinner" | "done" | "cancelled" | "none";
  title: string;
  body: string;
  action?: { href: string; label: string };
  secondary?: { href: string; label: string };
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <section className="w-full max-w-md rounded-2xl border border-[#E7E4DC] bg-white p-6 text-center shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:p-8">
        {icon !== "none" ? (
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-saveful-green/10 text-saveful-green">
            {icon === "spinner" ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : icon === "cancelled" ? (
              <XCircle className="h-6 w-6" />
            ) : (
              <CheckCircle2 className="h-6 w-6" />
            )}
          </span>
        ) : null}
        <h1 className="mt-4 font-saveful-bold text-2xl leading-tight text-[#1A1A1B]">{title}</h1>
        <p className="mt-2 font-saveful text-sm leading-relaxed text-[#6B6A65]" aria-live="polite">
          {body}
        </p>
        {action || secondary ? (
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            {action ? (
              <Link
                href={action.href}
                className="inline-flex h-10 items-center justify-center rounded-xl bg-saveful-green px-5 font-saveful-semibold text-sm text-white shadow-sm transition hover:brightness-110"
              >
                {action.label}
              </Link>
            ) : null}
            {secondary ? (
              <Link
                href={secondary.href}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-[#D6D2C8] bg-white px-5 font-saveful-semibold text-sm text-saveful-green transition hover:bg-[#F6F5F1]"
              >
                {secondary.label}
              </Link>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
