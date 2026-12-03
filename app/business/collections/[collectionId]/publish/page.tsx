"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { consolidatedService } from "@/lib/consolidated/service";
import { useConsolidatedStore } from "@/lib/consolidated/store";
import type { PublishPreview } from "@/lib/consolidated/types";
import { formatKg, formatWindowInZone } from "@/lib/consolidated/utils";
import { showErrorAlert, showSuccessAlert } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import { DeclarationCheckbox } from "@/components/consolidated/parts";
import {
  ActionButton as Button,
  Divider,
  HeroHeader,
  IconBubble,
  InfoRow,
  Notice,
  Page,
  Pill,
  SectionTitle,
  Surface,
  T,
  cc,
} from "@/components/consolidated/ui";
import { bizPath } from "@/lib/businessPaths";

export default function ReviewPublishPage() {
  const router = useRouter();
  const params = useParams<{ collectionId: string }>();
  const collectionId = Number(params.collectionId);
  const fetchDeclarations = useConsolidatedStore((state) => state.fetchDeclarations);
  const declarations = useConsolidatedStore((state) => state.declarations);
  const [submitting, setSubmitting] = useState(false);
  const lock = useRef(false);
  const [preview, setPreview] = useState<PublishPreview | null>(null);
  const [openBreakdown, setOpenBreakdown] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([consolidatedService.getPublishPreview(collectionId), fetchDeclarations().catch(() => null)])
      .then(([next]) => {
        if (!cancelled) setPreview(next);
      })
      .catch((err) => showErrorAlert(err, "Could not load preview"));
    return () => {
      cancelled = true;
    };
  }, [collectionId, fetchDeclarations]);

  const publish = async () => {
    if (!accepted) {
      setError("Please confirm before publishing.");
      return;
    }
    const declaration = declarations?.MANAGER;
    if (!declaration) {
      setError("Declaration is still loading.");
      return;
    }
    if (lock.current) return;
    lock.current = true;
    setSubmitting(true);
    try {
      await consolidatedService.publish(collectionId, { version: declaration.version, accepted: true });
      showSuccessAlert("Published to charities.", "Published");
      router.push(bizPath(`/business/collections/${collectionId}`));
    } catch (err) {
      showErrorAlert(err, "Could not publish");
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  };

  const totalKg = preview ? preview.items.reduce((sum, item) => sum + Number(item.qtyKg || 0), 0) : 0;
  const storage = preview?.items.find((item) => item.storageLabel)?.storageLabel;
  const allergens = preview?.items[0]?.allergens || [];

  return (
    <Page width="narrow">
      <HeroHeader
        title="Review & publish"
        subtitle="One listing for charities — check it, then publish"
        backHref={bizPath(`/business/collections/${collectionId}`)}
      />
      {!preview ? (
        <Loader2 className="mx-auto my-6 h-6 w-6 animate-spin" color={palette.kale} />
      ) : (
        <>
          {preview.blockers.length ? (
            <Notice tone="danger" title="Fix these before publishing">
              {preview.blockers.map((item) => (
                <div key={item} className="flex items-start gap-2">
                  <Icon name="close-circle" size={15} color={palette.danger} />
                  <T variant="bodySmall" color={palette.midgray} className="min-w-0 flex-1">
                    {item}
                  </T>
                </div>
              ))}
            </Notice>
          ) : null}
          {preview.warnings.length ? (
            <Notice tone="warn" title="Good to know">
              {preview.warnings.map((item) => (
                <div key={item} className="flex items-start gap-2">
                  <Icon name="information-circle" size={15} color={cc.warnText} />
                  <T variant="bodySmall" color={palette.midgray} className="min-w-0 flex-1">
                    {item}
                  </T>
                </div>
              ))}
            </Notice>
          ) : null}

          <SectionTitle title="Charity preview" caption="Exactly what charities will see. No site names, no mention of outlets." />
          <Surface className="flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <Pill label="Available" color={palette.kale} background={cc.tint} dot />
                <T variant="subheading" className="mt-2">
                  {preview.pointName}
                </T>
                <T variant="bodySmall" color={palette.stone}>
                  {preview.pointAddress}
                </T>
              </div>
              <div className="flex min-w-16 flex-col items-center rounded-2xl px-3 py-2" style={{ backgroundColor: palette.kale }}>
                <T variant="subheading" color="#fff" className="tabular-nums">
                  {formatKg(totalKg)}
                </T>
                <T variant="meta" color="#fff">
                  kg
                </T>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Pill
                label={`Pickup ${formatWindowInZone(preview.pickupStartAt, preview.pickupEndAt, preview.timezone)}`}
                color={palette.primary}
                background={palette.creme3}
                icon="time-outline"
              />
              {storage ? <Pill label={storage} color={palette.primary} background={palette.creme3} icon="snow-outline" /> : null}
            </div>
            <Divider />
            {preview.items.map((item, index) => (
              <div key={`${item.name}-${index}`} className="flex items-start gap-3">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: palette.kale }} />
                <div className="min-w-0 flex-1">
                  <T variant="bodyBold">{item.name}</T>
                  {item.quantityDescription ? (
                    <T variant="meta" color={palette.stone}>
                      {item.quantityDescription}
                    </T>
                  ) : null}
                </div>
                <T variant="bodyBold" as="span">
                  {formatKg(item.qtyKg)} kg
                </T>
              </div>
            ))}
            {allergens.length ? (
              <T variant="meta" color={palette.stone}>
                Allergens · {allergens.join(", ")}
              </T>
            ) : null}
            {preview.suitabilityNotes || preview.instructions ? <Divider /> : null}
            {preview.suitabilityNotes ? <InfoRow icon="shield-checkmark-outline" label="Handling" value={preview.suitabilityNotes} /> : null}
            {preview.instructions ? <InfoRow icon="document-text-outline" label="Instructions" value={preview.instructions} /> : null}
          </Surface>

          <Surface className="flex flex-col gap-3">
            <button type="button" onClick={() => setOpenBreakdown((value) => !value)} className="flex w-full items-center gap-3 text-left" aria-expanded={openBreakdown}>
              <IconBubble name="storefront-outline" size={34} />
              <div className="min-w-0 flex-1">
                <T variant="bodyBold">Where it came from</T>
                <T variant="meta" color={palette.stone}>
                  {preview.breakdown.length} site{preview.breakdown.length === 1 ? "" : "s"} · for your records only
                </T>
              </div>
              <Icon name={openBreakdown ? "chevron-up" : "chevron-down"} size={18} color={palette.stone} />
            </button>
            {openBreakdown
              ? preview.breakdown.map((site) => (
                  <div key={site.siteName} className="flex flex-col gap-1 border-t pt-3" style={{ borderColor: cc.hairline }}>
                    <div className="flex items-center gap-3">
                      <T variant="bodyBold" className="min-w-0 flex-1">
                        {site.siteName}
                      </T>
                      <T variant="bodyBold" as="span" color={palette.kale}>
                        {formatKg(site.verifiedKg)} kg
                      </T>
                    </div>
                    {site.items.map((item) => (
                      <T key={item.name} variant="meta" color={palette.stone}>
                        {item.name} · {formatKg(item.verifiedKg)} kg{item.quantityDescription ? ` · ${item.quantityDescription}` : ""}
                      </T>
                    ))}
                  </div>
                ))
              : null}
          </Surface>

          <div className="flex flex-col gap-3">
            <DeclarationCheckbox
              title="Manager declaration"
              declaration={declarations?.MANAGER}
              checked={accepted}
              onChange={(value) => {
                setAccepted(value);
                setError(null);
              }}
              error={error}
            />
            <Button
              label="Publish to charities"
              icon="megaphone-outline"
              onPress={() => void publish()}
              loading={submitting}
              disabled={preview.blockers.length > 0}
            />
          </div>
        </>
      )}
    </Page>
  );
}
