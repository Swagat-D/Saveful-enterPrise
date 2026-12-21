"use client";

/**
 * The Billing code field on the admin site form (PF5, S16). The shared site create/update DTOs don't accept it, so it
 * saves on its own through `PUT /admin/sites/:siteId/billing-code` with a reason. The current code is read from the
 * organisation's modules (`GET /admin/organisations/:orgId/modules` → `sites[].billingCode`). Hidden with the flag off.
 */
import { useCallback, useState } from "react";
import { Pencil } from "lucide-react";
import { BillingCodeDialog } from "@/components/savers/AdminPlanModules";
import { useFlash, useLoadEffect } from "@/components/savers/ui";
import { D06_DRAFT } from "@/lib/savers/modulesCopy";
import { getOrgModules } from "@/lib/saversApi";
import { SAVERS_ENABLED } from "@/lib/saversFlag";

export function AdminSiteBillingCode({ siteId, organisationId, siteName }: { siteId: number; organisationId: string; siteName: string }) {
  const orgId = Number(organisationId);
  const usable = SAVERS_ENABLED && Number.isInteger(siteId) && siteId > 0 && Number.isInteger(orgId) && orgId > 0;
  const [code, setCode] = useState<string | null>(null);
  const [known, setKnown] = useState(false);
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useFlash();

  const load = useCallback(async () => {
    if (!usable) return;
    try {
      const modules = await getOrgModules(orgId);
      setCode(modules.sites.find((site) => site.siteId === siteId)?.billingCode ?? null);
      setKnown(true);
    } catch {
      setKnown(false);
    }
  }, [orgId, siteId, usable]);
  useLoadEffect(load);

  if (!usable) return null;

  return (
    <section className="rounded-2xl border border-black/[0.05] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:px-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-saveful-semibold text-sm text-gray-900">{D06_DRAFT.billingCode}</h2>
          <p className="mt-0.5 font-saveful text-xs text-gray-500">{D06_DRAFT.codeBody}</p>
        </div>
        <span className="font-saveful text-sm text-gray-900" data-testid="site-billing-code">
          {known ? (code ?? D06_DRAFT.billingCodeNone) : "—"}
        </span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1 font-saveful-semibold text-xs text-saveful-green hover:underline"
        >
          <Pencil className="h-3 w-3" aria-hidden />
          {D06_DRAFT.editCode}
        </button>
      </div>
      {flash ? <p className="mt-2 font-saveful text-xs text-saveful-green">{flash}</p> : null}
      {open ? (
        <BillingCodeDialog
          siteId={siteId}
          siteName={siteName}
          current={code}
          onClose={() => setOpen(false)}
          onSaved={(next) => {
            setOpen(false);
            setCode(next);
            setKnown(true);
            setFlash(D06_DRAFT.codeSaved);
          }}
        />
      ) : null}
    </section>
  );
}
