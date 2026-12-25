"use client";

/**
 * List surplus stock in four steps (M04–M07): Stock, How to sell, Delivery, Review. Every step is saved to the draft on
 * the server, so it can be finished later, here or in the app. The same steps edit a published listing.
 */
import { useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { card, INK, MUTED } from "@/components/savers/dashboard/kit";
import { SellMoreGate } from "@/components/sell-more/Gate";
import { focusRing, Loaded, SmError, SmLink, SmLoading, SmNotice, SmPage, SmPill } from "@/components/sell-more/kit";
import { DeliveryStep } from "@/components/sell-more/sell/ListDeliveryStep";
import { PricingStep } from "@/components/sell-more/sell/ListPricingStep";
import { ReviewStep } from "@/components/sell-more/sell/ListReviewStep";
import { StockStep } from "@/components/sell-more/sell/ListStockStep";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useLoad } from "@/components/sell-more/useLoad";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { stepOf, type StepNumber } from "@/lib/sell-more/listingSteps";
import { getLot, getSellerListing, updateSellerListing } from "@/lib/sellMoreApi";
import type { PatchListingRequest, SellerListing } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.listing;
/** M04–M07, verbatim. */
const STEP_NAMES: Record<StepNumber, string> = { 1: "Stock", 2: "How to sell", 3: "Delivery", 4: "Review" };
const TITLES: Record<StepNumber, string> = {
  1: "What stock would you like to sell?",
  2: "How would you like to sell?",
  3: "Availability & delivery",
  4: "Review & publish",
};
const SUBTITLES: Partial<Record<StepNumber, string>> = { 2: "Prices exclude GST and freight.", 4: "This is how buyers will see your listing." };
const STEPS: StepNumber[] = [1, 2, 3, 4];

export type StepProps = {
  listing: SellerListing;
  /** Saves fields of the draft or listing; one save at a time, always with the newest version. */
  save: (body: Omit<PatchListingRequest, "version">) => Promise<SellerListing>;
  reload: () => Promise<SellerListing | null>;
  /** Where the page goes next. */
  go: (step: StepNumber) => void;
};

export function ListStockScreen({ id }: { id: string | null }) {
  const ws = useSellMore();
  const router = useRouter();
  const params = useSearchParams();
  const state = useLoad(ws.setup && id ? `listing-${id}` : null, () => getSellerListing(id ?? ""));
  const listing = state.data;
  const draft = !listing || listing.status === "DRAFT";
  const asked = Number(params.get("step"));
  const wanted: StepNumber = asked === 1 || asked === 2 || asked === 3 || asked === 4 ? asked : listing ? (draft ? stepOf(listing) : 2) : 1;
  // Publishing belongs to drafts; a public listing has its own page.
  const step: StepNumber = !draft && wanted === 4 ? 2 : wanted;
  const reached: StepNumber = listing ? stepOf(listing) : 1;

  const { setData, reload } = state;
  const latest = useRef(listing);
  useEffect(() => {
    latest.current = listing;
  });
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const save = useCallback(
    (body: Omit<PatchListingRequest, "version">): Promise<SellerListing> => {
      const next = chain.current
        .catch(() => undefined)
        .then(async () => {
          const current = latest.current;
          if (!current) throw new Error("No listing");
          const saved = await updateSellerListing(current.id, { ...body, version: current.version });
          latest.current = saved;
          setData(saved);
          return saved;
        });
      chain.current = next;
      return next;
    },
    [setData],
  );

  const list = ws.href(draft && listing ? "/listings?tab=drafts" : "/listings");
  const listingHref = id ? ws.href(`/listings/${encodeURIComponent(id)}`) : list;
  const go = (next: StepNumber) => {
    if (!id) return;
    if (draft) router.push(ws.href(`/list/${encodeURIComponent(id)}?step=${next}`));
    else router.push(`${listingHref}?done=saved`);
  };
  const editable = listing ? can(listing, "EDIT") : true;

  // Each step starts at its top; only the address changes, so the browser would keep the old position.
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    document.documentElement.scrollTop = 0;
  }, [step]);

  return (
    <SmPage
      crumbs={[
        { label: sellMoreCopy.dashboard, href: ws.homeHref },
        { label: sellMoreCopy.nav.label, href: ws.href() },
        { label: sellMoreCopy.nav.listings, href: list },
        ...(listing && !draft ? [{ label: listing.product.name, href: listingHref }] : []),
        { label: draft ? T.newTitle : T.editTitle },
      ]}
      title={TITLES[step]}
      subtitle={SUBTITLES[step]}
      actions={
        <>
          {listing ? <span className={cn("max-w-[260px] truncate font-saveful-semibold text-[12px]", INK)}>{`${listing.product.name} · ${listing.lot.batchNumber}`}</span> : null}
          <SmPill tone={draft ? "grey" : "purple"}>{draft ? T.newTitle : T.editTitle}</SmPill>
        </>
      }
    >
      <SellMoreGate need={draft ? "sellNew" : "sell"}>
        {draft ? <Stepper step={step} reached={reached} hrefOf={(n) => (id ? ws.href(`/list/${encodeURIComponent(id)}?step=${n}`) : null)} /> : null}
        {id ? (
          <Loaded state={state} rows={6} back={{ href: list, label: sellMoreCopy.listings.back }}>
            {(data) => {
              if (!editable && (data.status !== "DRAFT" || step !== 4)) {
                return (
                  <>
                    <SmNotice title={T.viewOnly} />
                    <div>
                      <SmLink variant="secondary" href={data.status === "DRAFT" ? list : listingHref}>
                        {data.status === "DRAFT" ? sellMoreCopy.listings.back : T.openListing}
                      </SmLink>
                    </div>
                  </>
                );
              }
              const props: StepProps = { listing: data, save, reload, go };
              const key = `${data.id}-${step}`;
              if (step === 1) return <WithChosenLot key={key} props={props} />;
              if (step === 2) return <PricingStep key={key} {...props} />;
              if (step === 3) return <DeliveryStep key={key} {...props} />;
              return <ReviewStep key={key} {...props} />;
            }}
          </Loaded>
        ) : (
          <WithChosenLot props={null} />
        )}
        {draft ? <p className={cn("text-center font-saveful text-[11.5px]", MUTED)}>{T.draftNote}</p> : null}
      </SellMoreGate>
    </SmPage>
  );
}

/** The stock lot of the address (`?lot=`), or the draft's own. */
function WithChosenLot({ props }: { props: StepProps | null }) {
  const ws = useSellMore();
  const params = useSearchParams();
  const asked = params.get("lot");
  const lotId = asked && asked !== props?.listing.lot.id ? asked : null;
  const state = useLoad(lotId ? `lot-${lotId}` : null, () => getLot(lotId ?? ""));
  if (lotId && !state.data) {
    return state.error ? (
      <SmError error={state.error} onRetry={() => void state.reload()} back={{ href: ws.href("/list"), label: T.chooseLot }} />
    ) : (
      <SmLoading rows={5} />
    );
  }
  const lot = lotId ? state.data : (props?.listing.lot ?? null);
  return <StockStep key={`${props?.listing.id ?? "new"}-${lot?.id ?? "none"}`} draft={props} lot={lot} reloadLot={state.reload} />;
}

function Stepper({ step, reached, hrefOf }: { step: StepNumber; reached: StepNumber; hrefOf: (step: StepNumber) => string | null }) {
  return (
    <nav aria-label={T.steps} className={cn(card, "px-4 py-3")}>
      <ol className="mx-auto flex max-w-[620px] items-start">
        {STEPS.map((n, index) => {
          const done = n < step || (n < reached && n !== step);
          const current = n === step;
          const href = !current && n <= reached ? hrefOf(n) : null;
          const content: ReactNode = (
            <>
              <span
                aria-hidden
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] font-saveful-bold text-[12.5px]",
                  done || current ? "border-sell-more bg-sell-more text-white" : "border-[#BDB6C2] bg-white text-[#5E5966]",
                )}
              >
                {done ? <Check className="h-4 w-4" strokeWidth={3} /> : n}
              </span>
              <span className={cn("text-center font-saveful-semibold text-[11.5px] leading-[1.3]", done || current ? INK : MUTED)}>{STEP_NAMES[n]}</span>
            </>
          );
          const cell = "flex flex-col items-center gap-1 rounded-[8px] px-1";
          return (
            <li key={n} aria-current={current ? "step" : undefined} className="relative flex flex-1 justify-center">
              {index > 0 ? (
                <span aria-hidden className={cn("absolute right-[calc(50%+20px)] top-[13px] h-[2px] w-[calc(100%-40px)]", n <= Math.max(step, reached) ? "bg-sell-more-light" : "bg-[#E6E2DA]")} />
              ) : null}
              {href ? (
                <Link href={href} className={cn(cell, focusRing, "hover:opacity-80")}>
                  {content}
                </Link>
              ) : (
                <span className={cell}>{content}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
