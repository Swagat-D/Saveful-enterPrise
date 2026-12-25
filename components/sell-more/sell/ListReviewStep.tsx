"use client";

/** M07, step 4: the listing as buyers see it, the server's checks, and publishing. */
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, ExternalLink } from "lucide-react";
import { card, INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { comparisonText } from "@/components/sell-more/buy/ListingScreen";
import {
  focusRing,
  Loaded,
  ProductImage,
  SmButton,
  SmCheckbox,
  SmLink,
  SmNotice,
  SmPill,
  SmSection,
  textLink,
} from "@/components/sell-more/kit";
import type { StepProps } from "@/components/sell-more/sell/ListStockScreen";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useAction } from "@/components/sell-more/useAction";
import { useLoad } from "@/components/sell-more/useLoad";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { sellMoreErrorMessage } from "@/lib/sell-more/errors";
import { FORMAT_LABEL, FORMAT_ORDER, numberText, partyName, priceText } from "@/lib/sell-more/format";
import { CHECK_STEP } from "@/lib/sell-more/listingSteps";
import { checkSellerListing, publishSellerListing } from "@/lib/sellMoreApi";
import type { ListingCheck, SellerListing } from "@/lib/sellMoreTypes";
import { enumLabel } from "@/lib/savers/taxonomy";
import { percent } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

/** M07, verbatim. */
const M07 = {
  min: (n: number) => `min. ${numberText(n)}`,
  saving: (value: string, words: string) => `${value} below ${words}`,
  excluded: "excl. GST & freight",
  checks: "Checks",
  confirm: "I confirm the listing is accurate, the food is safe and correctly stored, and the saving shown is genuine",
  terms: (commission: string | null) => (commission ? `I accept the Sell More terms, including the ${commission}.` : "I accept the Sell More terms."),
  publish: "Publish listing",
  note: "Publish turns on when the box is ticked.",
};
const T = sellMoreCopy.listing;

export function ReviewStep({ listing, reload }: StepProps) {
  const ws = useSellMore();
  const router = useRouter();
  const check = useLoad(`check-${listing.id}-${listing.version}`, () => checkSellerListing(listing.id));
  const [ticked, setTicked] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { run, busy } = useAction();
  const top = useRef<HTMLDivElement>(null);
  const editHref = (step: number) => ws.href(`/list/${encodeURIComponent(listing.id)}?step=${step}`);

  const publish = (termsVersion: string) => {
    setProblem(null);
    const body = { version: listing.version, declarationAccepted: true as const, termsVersion };
    void run("publish", body, (key) => publishSellerListing(listing.id, body, key), {
      onDone: () => router.replace(ws.href(`/listings/${encodeURIComponent(listing.id)}?done=published`)),
      onError: (e) => {
        setProblem(sellMoreErrorMessage(e));
        // Something changed since the checks: show the newest ones, and ask for the tick again.
        setTicked(false);
        void reload();
        void check.reload();
        void ws.refresh();
        top.current?.scrollIntoView?.({ block: "nearest" });
        return true;
      },
    });
  };

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div ref={top} className="empty:hidden">
          {problem ? <SmNotice tone="danger" title={problem} /> : null}
        </div>
        <Preview listing={listing} preview={check.data?.buyerPreview ?? null} />
      </div>
      <div className="flex w-full shrink-0 flex-col gap-3 lg:w-[400px]">
        <Loaded state={check} rows={5}>
          {(answer) => {
            const termsVersion = answer.termsVersion ?? ws.setup?.terms.version ?? null;
            const termsUrl = answer.termsUrl ?? ws.setup?.terms.url ?? null;
            const mayPublish = can(listing, "PUBLISH");
            const ready = answer.ok && Boolean(termsVersion) && mayPublish;
            return (
              <>
                <SmSection title={M07.checks}>
                  <ul className="flex flex-col gap-2.5">
                    {answer.checks.map((item) => (
                      <li key={item.key} className="flex items-start gap-2.5">
                        {item.ok ? (
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-saveful-green" strokeWidth={2.6} aria-hidden />
                        ) : (
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9A4A00]" aria-hidden />
                        )}
                        <span className={cn("min-w-0 flex-1 break-words font-saveful text-[13px] leading-[1.45]", item.ok ? INK : "text-[#9A4A00]")}>{item.text}</span>
                        {item.ok || ws.viewOnly ? null : item.key === "BUSINESS" ? (
                          ws.headOffice ? (
                            <SmLink small variant="outline" href={ws.href("/setup")} label={T.fixNamed(item.text)}>
                              {T.fix}
                            </SmLink>
                          ) : null
                        ) : (
                          <SmLink small variant="outline" href={`${editHref(CHECK_STEP[item.key] ?? 2)}&fix=1`} label={T.fixNamed(item.text)}>
                            {T.fix}
                          </SmLink>
                        )}
                      </li>
                    ))}
                  </ul>
                </SmSection>
                <section className={cn(card, "flex flex-col gap-3 p-3.5")}>
                  <SmCheckbox checked={ticked} onChange={setTicked} disabled={!ready || busy !== null}>
                    <span className="block font-saveful-semibold text-[13px] leading-[1.45]">{M07.confirm}</span>
                    <span className={cn("mt-1 block text-[12px]", MUTED)}>{M07.terms(answer.commissionText)}</span>
                  </SmCheckbox>
                  {termsUrl ? (
                    <a href={termsUrl} target="_blank" rel="noreferrer" className={cn(textLink, focusRing, "inline-flex items-center gap-1 self-start")}>
                      {T.readTerms}
                      <ExternalLink className="h-3 w-3" aria-hidden />
                      <span className="sr-only">{sellMoreCopy.newTab}</span>
                    </a>
                  ) : null}
                  <SmButton className="h-10 w-full text-[13.5px]" busy={busy !== null} disabled={!ready || !ticked} onClick={() => termsVersion && publish(termsVersion)}>
                    {M07.publish}
                  </SmButton>
                  <p className={cn("text-center font-saveful text-[11.5px] leading-[1.45]", MUTED)}>
                    {!answer.ok ? T.checksFailed : !termsVersion ? T.termsMissing : !mayPublish ? T.noPublish : M07.note}
                  </p>
                </section>
              </>
            );
          }}
        </Loaded>
        <div className="flex flex-wrap justify-end gap-2">
          <SmLink variant="secondary" href={editHref(3)}>
            {sellMoreCopy.back}
          </SmLink>
          <SmLink variant="quiet" href={ws.href("/listings?tab=drafts")}>
            {T.saveExit}
          </SmLink>
        </div>
      </div>
    </div>
  );
}

/** What buyers get: the server's own preview, filled in from the listing while it is on its way. */
function Preview({ listing, preview }: { listing: SellerListing; preview: ListingCheck["buyerPreview"] }) {
  const { product, currency } = listing;
  const seller = preview?.seller ? partyName(preview.seller) : listing.hideSellerName ? listing.hiddenDescription : null;
  const formats = (preview?.formats ?? listing.formats).filter((item) => item.enabled);
  const saving = preview?.saving ?? listing.saving;
  return (
    <section aria-label={preview?.title ?? product.name} className="flex flex-col gap-3 rounded-[14px] border border-sell-more-border bg-sell-more-tint p-4">
      <div className="flex items-center gap-4">
        <ProductImage url={preview?.imageUrl ?? product.imageUrl} className={cn("h-24 w-24 border bg-white", LINE)} />
        <div className="min-w-0">
          <h2 className={cn("break-words font-saveful-bold text-[18px] leading-[1.3]", INK)}>{preview?.title ?? product.name}</h2>
          {seller ? <p className={cn("break-words font-saveful text-[13px]", MUTED)}>{seller}</p> : null}
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 font-saveful-semibold text-[12px] text-sell-more">
            <span>{enumLabel(product.storage)}</span>
            {preview?.foodDateLabel ? <span>{preview.foodDateLabel}</span> : null}
          </p>
        </div>
      </div>
      <ul>
        {FORMAT_ORDER.flatMap((key) => formats.filter((item) => item.format === key)).map((item) => (
          <li key={item.format} className="flex items-baseline gap-3 border-t border-sell-more-border py-2.5 first:border-t-0">
            <span className={cn("flex-1 font-saveful-semibold text-[13.5px]", INK)}>{FORMAT_LABEL[item.format]}</span>
            <span className={cn("font-saveful text-[12.5px]", MUTED)}>{item.format === "WHOLE_LOT" ? listing.total.label : M07.min(item.minQuantity ?? 1)}</span>
            <span className="min-w-[90px] text-right font-saveful-bold text-[15px] text-sell-more">{item.priceMinor === null ? "–" : priceText(item.priceMinor, currency)}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {saving?.shown && saving.percent !== null ? <SmPill tone="green">{M07.saving(percent(saving.percent), comparisonText(saving.comparisonType))}</SmPill> : <span />}
        <span className={cn("font-saveful text-[12px]", MUTED)}>{M07.excluded}</span>
      </div>
    </section>
  );
}
