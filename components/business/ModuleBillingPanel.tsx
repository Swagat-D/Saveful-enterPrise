"use client";

import { useState } from "react";
import { Building2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Entitlements } from "@/lib/businessTypes";
import {
  MODULE_BILLING_COPY as T,
  PRICE_KEY_LABEL,
  confirmModuleBilling,
  formatBillingDay,
  formatMinor,
  isAlreadyModuleBillingError,
  moduleBillingErrorMessage,
  previewModuleBilling,
  type ModuleBillingSwitch,
} from "@/lib/moduleBilling";

/**
 * PF7 (svforb S16): "Pay per site" on the business Plans page.
 * - On a plan (`billingModel` PLAN or absent): a Super Admin can preview the per-site price and switch. Opt-in only;
 *   the plan runs until the 1st and is credited (CLIENT_QUESTIONS Q1–Q2).
 * - Already per site (`billingModel` MODULES): explains it; the page hides the plan cards.
 * Every amount comes from the API.
 */
export function ModuleBillingPanel({
  entitlements,
  canManage,
  onChanged,
}: {
  entitlements: Entitlements;
  canManage: boolean;
  onChanged: (message: string) => void | Promise<void>;
}) {
  const [preview, setPreview] = useState<ModuleBillingSwitch | null>(null);
  const [busy, setBusy] = useState<"preview" | "switch" | null>(null);
  const [error, setError] = useState("");

  if (entitlements.billingModel === "MODULES") {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-[#D9E4F8] bg-[#F3F7FE] p-4 sm:p-5" data-testid="module-billing-active">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#2457C5]" />
        <div className="space-y-1">
          <p className="font-saveful-bold text-sm text-[#1A1A1B]">{T.activeTitle}</p>
          <p className="font-saveful text-sm text-gray-600">{T.activeBody}</p>
        </div>
      </div>
    );
  }

  // Opt-in is for a Super Admin with a plan; the server decides the rest (trial, past due, invoiced…).
  if (!canManage || !entitlements.entitled) return null;

  const loadPreview = async () => {
    setBusy("preview");
    setError("");
    try {
      setPreview(await previewModuleBilling());
    } catch (err) {
      if (isAlreadyModuleBillingError(err)) {
        await onChanged("");
        return;
      }
      setError(moduleBillingErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const doSwitch = async () => {
    if (!preview) return;
    const startsOn = formatBillingDay(preview.startsOn);
    if (!window.confirm(T.confirm(startsOn))) return;
    setBusy("switch");
    setError("");
    try {
      const result = await confirmModuleBilling();
      setPreview(null);
      await onChanged(T.switched(formatBillingDay(result.startsOn)));
    } catch (err) {
      if (isAlreadyModuleBillingError(err)) {
        setPreview(null);
        await onChanged("");
        return;
      }
      setError(moduleBillingErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section
      className="space-y-4 rounded-2xl border border-[#E7E4DC] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:p-5"
      aria-labelledby="module-billing-title"
      data-testid="module-billing-panel"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF5F1] text-saveful-green">
            <Building2 className="h-5 w-5" />
          </span>
          <div className="space-y-1">
            <h2 id="module-billing-title" className="font-saveful-bold text-lg text-[#1A1A1B]">
              {T.title}
            </h2>
            <p className="max-w-2xl font-saveful text-sm text-gray-600">{T.intro}</p>
          </div>
        </div>
        {!preview ? (
          <Button type="button" variant="secondary" disabled={busy !== null} onClick={() => void loadPreview()}>
            {busy === "preview" ? T.loading : T.see}
          </Button>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="font-saveful text-sm text-amber-700">
          {error}
        </p>
      ) : null}

      {preview ? <PreviewBody preview={preview} /> : null}

      {preview ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="secondary" disabled={busy !== null} onClick={() => setPreview(null)}>
            {T.cancel}
          </Button>
          <Button type="button" disabled={busy !== null || !preview.complete} onClick={() => void doSwitch()}>
            {busy === "switch" ? T.switching : T.switch}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function PreviewBody({ preview }: { preview: ModuleBillingSwitch }) {
  const money = (minor: number | null) => formatMinor(minor, preview.currency);
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Figure label={T.current} value={money(preview.currentMonthlyMinor)} hint={preview.currentPlan?.name ?? null} />
        <Figure
          label={T.next}
          value={money(preview.newMonthlyMinor)}
          hint={`From ${formatBillingDay(preview.startsOn)}`}
          strong
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E7E4DC]">
        <table className="w-full min-w-[520px] text-left font-saveful text-sm">
          <thead className="bg-[#F7F6F2] text-xs text-gray-500">
            <tr>
              <th scope="col" className="px-3 py-2 font-saveful-semibold">{T.site}</th>
              <th scope="col" className="px-3 py-2 font-saveful-semibold">{T.code}</th>
              <th scope="col" className="px-3 py-2 font-saveful-semibold">{T.modules}</th>
              <th scope="col" className="px-3 py-2 text-right font-saveful-semibold">{T.monthly}</th>
            </tr>
          </thead>
          <tbody>
            {preview.sites.map((site) => (
              <tr key={site.siteId} className="border-t border-[#EFEDE7]">
                <td className="px-3 py-2 text-[#1A1A1B]">{site.name}</td>
                <td className="px-3 py-2 text-gray-500">{site.billingCode ?? "—"}</td>
                <td className="px-3 py-2 text-gray-600">{site.priceKey ? PRICE_KEY_LABEL[site.priceKey] : "—"}</td>
                <td className="px-3 py-2 text-right text-[#1A1A1B]">
                  {site.monthlyFeeMinor == null ? T.priceNotSet : money(site.monthlyFeeMinor)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="font-saveful text-xs text-gray-500">{T.exTax}</p>
      {!preview.complete ? (
        <p role="status" className="font-saveful text-sm text-amber-700">
          {T.incomplete}
        </p>
      ) : null}
    </div>
  );
}

function Figure({ label, value, hint, strong }: { label: string; value: string; hint: string | null; strong?: boolean }) {
  return (
    <div className={`rounded-xl border p-3 ${strong ? "border-saveful-green/40 bg-[#F0F8F3]" : "border-[#E7E4DC] bg-[#F7F6F2]"}`}>
      <p className="font-saveful text-xs text-gray-500">{label}</p>
      <p className="font-saveful-bold text-xl text-[#1A1A1B]">
        {value}
        <span className="font-saveful text-sm text-gray-500">{T.perMonth}</span>
      </p>
      {hint ? <p className="font-saveful text-xs text-gray-500">{hint}</p> : null}
    </div>
  );
}
