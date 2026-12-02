"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { BusinessGate } from "@/components/business/BusinessGate";
import { ListingCreateWizard } from "@/components/business/ListingCreateWizard";

function positive(value: string | null): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Reads the listing form's entry points from the URL:
 * `?mfc=<recordId>` (from the Make Food Count summary) and
 * `?consolidatedCollectionId=&consolidatedSiteId=` (from a shared collection on Today's Surplus).
 */
function WizardFromParams({ audience }: { audience: "people" | "farm" }) {
  const params = useSearchParams();
  const mfcRecordId = positive(params.get("mfc"));
  const collectionId = positive(params.get("consolidatedCollectionId"));
  const consolidated = audience === "people" && collectionId ? { collectionId, siteId: positive(params.get("consolidatedSiteId")) } : null;
  return (
    <ListingCreateWizard
      key={`${mfcRecordId ?? ""}:${collectionId ?? ""}`}
      audience={audience}
      mfcRecordId={consolidated ? null : mfcRecordId}
      consolidated={consolidated}
    />
  );
}

export function ListingWizardRoute({ audience }: { audience: "people" | "farm" }) {
  return (
    <BusinessGate>
      <Suspense fallback={null}>
        <WizardFromParams audience={audience} />
      </Suspense>
    </BusinessGate>
  );
}
