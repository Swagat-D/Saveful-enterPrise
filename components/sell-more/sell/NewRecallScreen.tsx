"use client";

/** M17A Flag a recall: which batch, who bought it, what they should do, and one last question before it is sent. */
import { useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { card, INK, MUTED } from "@/components/savers/dashboard/kit";
import { SellMoreGate } from "@/components/sell-more/Gate";
import {
  ActionError,
  ConfirmStep,
  InfoRows,
  Loaded,
  SmButton,
  SmCheckbox,
  SmEmpty,
  SmField,
  SmInput,
  SmLoading,
  SmNotice,
  SmPage,
  SmSection,
  SmTextarea,
} from "@/components/sell-more/kit";
import { LotPicker } from "@/components/sell-more/sell/pickers";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useAction } from "@/components/sell-more/useAction";
import { useDraft } from "@/components/sell-more/useDraft";
import { useLoad } from "@/components/sell-more/useLoad";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { numberText } from "@/lib/sell-more/format";
import { createRecall, getSellerListing, listLots, previewRecall } from "@/lib/sellMoreApi";
import type { RecallPreview, RecallRequest, SellMoreRecall, SiteId } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

/** M17A, verbatim. */
const M17A = {
  title: "Flag a recall",
  subtitle: "Every buyer of this batch is alerted straight away.",
  buyers: "Buyers of this batch",
  cartons: "Cartons sold",
  reason: "Reason",
  todo: "What buyers should do",
  contact: "Recall contact",
  legal: "We are running this recall under our legal obligations and have notified the authorities where required",
  send: (n: number) => `Send recall alert to ${numberText(n)} ${n === 1 ? "buyer" : "buyers"}`,
  foot: "Saveful sends the alert for you. Refunds or credits are between you and your buyers.",
};
const T = sellMoreCopy.newRecall;
const R = sellMoreCopy.recalls;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[+()\d\s-]{6,20}$/;
export type RecallBatch = { productId: string; name: string; batchNumber: string };

export function NewRecallScreen() {
  const ws = useSellMore();
  const router = useRouter();
  const params = useSearchParams();
  const productId = params.get("product");
  const batchNumber = params.get("batch");
  const listingId = params.get("listing");
  const siteId: SiteId | undefined = ws.siteOnly ? ws.currentSite?.siteId : undefined;
  const [picking, setPicking] = useState(false);

  // An order names the batch but not its product: its listing knows it, or the only stock lot with that number.
  const found = useLoad(ws.setup && batchNumber && !productId ? `batch-${listingId ?? ""}-${batchNumber}` : null, async (): Promise<RecallBatch | null> => {
    if (listingId) {
      const listing = await getSellerListing(listingId).catch(() => null);
      if (listing) return { productId: listing.product.id, name: listing.product.name, batchNumber: listing.lot.batchNumber };
    }
    const wanted = (batchNumber ?? "").trim().toLowerCase();
    const { rows } = await listLots({ q: batchNumber ?? "", siteId });
    const same = rows.filter((lot) => lot.batchNumber.trim().toLowerCase() === wanted);
    const products = new Set(same.map((lot) => lot.product.id));
    const first = same[0];
    return first && products.size === 1 ? { productId: first.product.id, name: first.product.name, batchNumber: first.batchNumber } : null;
  });
  const batch: RecallBatch | null = productId && batchNumber ? { productId, name: "", batchNumber } : (found.data ?? null);
  const looking = found.loading;
  const preview = useLoad(batch ? `${batch.productId}|${batch.batchNumber}` : null, () =>
    previewRecall({ productId: batch?.productId ?? "", batchNumber: batch?.batchNumber ?? "" }),
  );
  const pick = (
    <SmButton variant={batch ? "outline" : "primary"} small={Boolean(batch)} onClick={() => setPicking(true)}>
      {batch ? sellMoreCopy.change : sellMoreCopy.listing.chooseLot}
    </SmButton>
  );

  return (
    <SmPage
      crumbs={[
        { label: sellMoreCopy.dashboard, href: ws.homeHref },
        { label: sellMoreCopy.nav.label, href: ws.href() },
        { label: R.title, href: ws.href("/recalls?tab=sent") },
        { label: M17A.title },
      ]}
      title={M17A.title}
      subtitle={M17A.subtitle}
    >
      <SellMoreGate need="trade">
        {looking ? (
          <SmLoading rows={4} />
        ) : !batch ? (
          <SmEmpty icon={<AlertTriangle className="h-5 w-5" />} title={T.chooseTitle} action={ws.viewOnly ? null : pick}>
            {T.choose}
          </SmEmpty>
        ) : (
          <Loaded state={preview} rows={5} back={{ href: ws.href("/recalls/new"), label: T.choose }}>
            {(answer) => (
              <RecallForm
                key={`${batch.productId}|${batch.batchNumber}`}
                batch={{ ...batch, name: answer.productName ?? batch.name, batchNumber: answer.batchNumber ?? batch.batchNumber }}
                preview={answer}
                change={pick}
                disabled={ws.viewOnly}
                send={createRecall}
                onSent={(recall) => router.replace(ws.href(`/recalls/${encodeURIComponent(recall.id)}?done=sent`))}
              />
            )}
          </Loaded>
        )}
        {picking ? (
          <LotPicker
            siteId={siteId}
            usable={() => true}
            mayAdd={false}
            onClose={() => setPicking(false)}
            onPick={(lot) => {
              setPicking(false);
              router.replace(ws.href(`/recalls/new?product=${encodeURIComponent(lot.product.id)}&batch=${encodeURIComponent(lot.batchNumber)}`));
            }}
          />
        ) : null}
      </SellMoreGate>
    </SmPage>
  );
}

type Form = { reason: string; instructions: string; name: string; phone: string; email: string };

/** The form itself. Saveful's own recall page (admin) uses it too, with its own request and two lines of its own. */
export function RecallForm({
  batch,
  preview,
  change,
  disabled = false,
  send: request,
  onSent,
  texts = M17A,
}: {
  batch: RecallBatch;
  preview: RecallPreview;
  change: ReactNode;
  disabled?: boolean;
  send: (body: RecallRequest, key: string) => Promise<SellMoreRecall>;
  onSent: (recall: SellMoreRecall) => void;
  texts?: { legal: string; foot: string };
}) {
  const contact = preview.contact;
  const draft = useDraft<Form>(`recall-${batch.productId}-${batch.batchNumber}`, {
    reason: "",
    instructions: "",
    name: contact?.name ?? "",
    phone: contact?.phone ?? "",
    email: contact?.email ?? "",
  });
  const form = draft.value;
  const [legal, setLegal] = useState(false);
  const [tried, setTried] = useState(false);
  const [sure, setSure] = useState(false);
  const { run, busy, error, clearError } = useAction();
  const clean = {
    reason: form.reason.trim(),
    instructions: form.instructions.trim(),
    contact: { name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim() },
  };
  const wrong = {
    reason: clean.reason.length < 3,
    instructions: clean.instructions.length < 3,
    name: clean.contact.name.length < 2,
    phone: !PHONE.test(clean.contact.phone),
    email: !EMAIL.test(clean.contact.email),
  };
  const need = (bad: boolean, text: string = T.fieldNeeded) => (tried && bad ? text : null);
  const review = () => {
    setTried(true);
    clearError();
    if (Object.values(wrong).some(Boolean) || !legal) return;
    setSure(true);
  };
  const send = () => {
    const body = { productId: batch.productId, batchNumber: batch.batchNumber, ...clean, legalConfirmed: true as const };
    void run("recall", body, (key) => request(body, key), {
      onDone: (recall) => {
        draft.clear();
        onSent(recall);
      },
      onError: () => {
        setSure(false);
        return false;
      },
    });
  };
  const label = preview.buyers > 0 ? M17A.send(preview.buyers) : T.sendNone;
  const saversAffected = Number(preview.saversAffected) > 0;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        review();
      }}
      className="flex flex-col gap-3 lg:flex-row lg:items-start"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <section className="flex flex-wrap items-center gap-3 rounded-[12px] border border-sell-more-border bg-sell-more-tint p-3.5">
          <div className="min-w-0 flex-1 basis-[200px]">
            <h2 className={cn("break-words font-saveful-bold text-[14.5px] leading-[1.35]", INK)}>{batch.name || sellMoreCopy.inventory.productGone}</h2>
            <p className={cn("break-words font-saveful text-[12px] first-letter:uppercase", MUTED)}>
              {[R.batch(batch.batchNumber), preview.foodDateLabel].filter(Boolean).join(" · ")}
            </p>
          </div>
          {change}
        </section>
        <SmSection title={M17A.title}>
          <div className="flex flex-col gap-4">
            <SmField label={M17A.reason} required error={need(wrong.reason)}>
              {(control) => (
                <SmInput {...control} maxLength={500} placeholder={T.reasonHint} value={form.reason} onChange={(event) => draft.patch({ reason: event.target.value })} />
              )}
            </SmField>
            <SmField label={M17A.todo} required error={need(wrong.instructions)}>
              {(control) => (
                <SmTextarea {...control} rows={4} maxLength={1000} placeholder={T.todoHint} value={form.instructions} onChange={(event) => draft.patch({ instructions: event.target.value })} />
              )}
            </SmField>
            <fieldset className="min-w-0">
              <legend className={cn("mb-1.5 font-saveful-semibold text-[12.5px]", INK)}>
                {M17A.contact}
                <span aria-hidden>*</span>
              </legend>
              <div className="grid gap-3 sm:grid-cols-3">
                <SmField label={T.contactName} required error={need(wrong.name)}>
                  {(control) => <SmInput {...control} maxLength={100} autoComplete="name" value={form.name} onChange={(event) => draft.patch({ name: event.target.value })} />}
                </SmField>
                <SmField label={T.contactPhone} required error={need(wrong.phone, sellMoreCopy.setup.phoneInvalid)}>
                  {(control) => <SmInput {...control} type="tel" maxLength={20} autoComplete="tel" value={form.phone} onChange={(event) => draft.patch({ phone: event.target.value })} />}
                </SmField>
                <SmField label={T.contactEmail} required error={need(wrong.email, sellMoreCopy.setup.emailInvalid)}>
                  {(control) => <SmInput {...control} type="email" maxLength={200} autoComplete="email" value={form.email} onChange={(event) => draft.patch({ email: event.target.value })} />}
                </SmField>
              </div>
            </fieldset>
          </div>
        </SmSection>
      </div>
      <div className="flex w-full shrink-0 flex-col gap-3 lg:w-[340px]">
        <section aria-label={M17A.buyers} className={cn(card, "px-3.5 py-1.5")}>
          <InfoRows
            rows={[
              { label: M17A.buyers, value: numberText(preview.buyers) },
              preview.cartons !== null
                ? { label: M17A.cartons, value: numberText(preview.cartons) }
                : { label: sellMoreCopy.listings.sold, value: `${numberText(preview.units)} ${preview.units === 1 ? "product" : "products"}` },
              { label: T.alsoOrders, value: numberText(preview.openOrders) },
              { label: T.alsoListings, value: numberText(preview.listings) },
            ]}
          />
        </section>
        {preview.buyers === 0 ? <SmNotice title={T.noBuyers} /> : null}
        {saversAffected ? <SmNotice tone="warning" title={T.saversAffected} /> : null}
        <section className={cn(card, "flex flex-col gap-3 p-3.5")}>
          <SmCheckbox checked={legal} invalid={tried && !legal} onChange={setLegal}>
            <span className="font-saveful-semibold text-[12.5px] leading-[1.45]">{texts.legal}</span>
          </SmCheckbox>
          {tried && !legal ? (
            <p role="alert" className="font-saveful text-[11.5px] text-[#B3261E]">
              {T.legalNeeded}
            </p>
          ) : null}
          <SmButton type="submit" variant="danger" className="h-9 w-full" icon={<AlertTriangle className="h-4 w-4" aria-hidden />} disabled={disabled}>
            {label}
          </SmButton>
          <ActionError error={error} />
          <p className={cn("text-center font-saveful text-[11.5px] leading-[1.45]", MUTED)}>{texts.foot}</p>
        </section>
      </div>
      {sure ? (
        <ConfirmStep title={T.sureTitle} confirmLabel={T.sure} tone="danger" busy={busy !== null} onConfirm={send} onClose={() => setSure(false)}>
          <p className="font-saveful-semibold">{[batch.name, R.batch(batch.batchNumber)].filter(Boolean).join(" · ")}</p>
          <p className="mt-1">{`${label}. ${T.sureBody}`}</p>
        </ConfirmStep>
      ) : null}
    </form>
  );
}
