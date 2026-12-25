"use client";

/**
 * M16 What's left?: stock that didn't sell goes one or more ways (sell again, Saveful Savers, a charity, or recorded).
 * What is possible, and why something isn't, comes from the server; every step can take a part of the stock.
 */
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ClipboardCheck, HandHeart, RotateCcw, ShoppingBag } from "lucide-react";
import { card, INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { SellMoreGate } from "@/components/sell-more/Gate";
import {
  ActionError,
  InfoRows,
  Loaded,
  RadioChips,
  SmButton,
  SmCheckbox,
  SmDialog,
  SmEmpty,
  SmField,
  SmInput,
  SmLink,
  SmNotice,
  SmPage,
  SmSection,
  SmSelect,
  useDone,
  type SmVariant,
} from "@/components/sell-more/kit";
import { M08 } from "@/components/sell-more/sell/ListingsScreen";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useAction } from "@/components/sell-more/useAction";
import { useLoad } from "@/components/sell-more/useLoad";
import { bizPath } from "@/lib/businessPaths";
import { saversErrorMessage } from "@/lib/savers/errors";
import { MAX_QUANTITY } from "@/lib/savers/listingForm";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { isStale, type SellMoreError } from "@/lib/sell-more/errors";
import { browserZone, dayText, formatCount, numberText, OUTCOME_LABEL, parseCount, weightText } from "@/lib/sell-more/format";
import { donateLeftover, getLeftover, leftoverToSavers, recordLeftover, sellAgain, startSaversListing } from "@/lib/sellMoreApi";
import type { Leftover, LeftoverKey, RecordOutcome, SiteId } from "@/lib/sellMoreTypes";
import { localDateInZone, zonedTimeToUtc } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

/** M16, verbatim. */
const M16 = {
  title: "What’s left?",
  ended: (day: string) => `Listing ended ${day}`,
  listed: "Listed",
  sold: "Sold and delivered",
  open: "In open orders",
  returned: "Cancelled or returned",
  left: "Left over",
  question: "What would you like to do?",
};
const CHOICES: { key: LeftoverKey; title: string; body: string; note?: string; button: string; variant: SmVariant; icon: ReactNode; tile: string }[] = [
  {
    key: "SELL_AGAIN",
    title: "Sell Again",
    body: "Relist with the same details. Change the price, minimum or formats, or split the lot.",
    button: "Sell Again",
    variant: "primary",
    icon: <RotateCcw className="h-[18px] w-[18px]" />,
    tile: "bg-sell-more-tint text-sell-more",
  },
  {
    key: "SAVERS",
    title: "Sell to the public on Saveful Savers",
    body: "Cartons or single products only, collected from one of your sites.",
    note: "Before you can list: Savers switched on for a site, full retail labels (allergens, your name and address, dates) and the Savers terms accepted.",
    button: "Check and list on Savers",
    variant: "outline",
    icon: <ShoppingBag className="h-[18px] w-[18px]" />,
    tile: "bg-[#E6F2FF] text-[#0060C7]",
  },
  {
    key: "CONNECT",
    title: "Donate through Saveful Connect",
    body: "Charities nearby can collect it. Details are filled in for you.",
    button: "Donate",
    variant: "green",
    icon: <HandHeart className="h-[18px] w-[18px]" />,
    tile: "bg-[#E7EFEA] text-saveful-green",
  },
  {
    key: "RECORD",
    title: "Record in Make Food Count",
    body: "Record where the stock finally went. It’s only counted once.",
    button: "Record",
    variant: "secondary",
    icon: <ClipboardCheck className="h-[18px] w-[18px]" />,
    tile: "bg-[#F1EAF8] text-[#4B2176]",
  },
];
const T = sellMoreCopy.leftover;

type StepProps = {
  id: string;
  data: Leftover;
  onDone: (message: string) => void;
  /** Shows the newest numbers and reasons after a refusal. */
  onRefused: (error: SellMoreError) => boolean;
  onClose: () => void;
};

export function LeftoverScreen({ id }: { id: string }) {
  const ws = useSellMore();
  const state = useLoad(ws.setup ? `leftover-${id}` : null, () => getLeftover(id));
  const [step, setStep] = useState<LeftoverKey | null>(null);
  const [done, setDone] = useDone(9000);
  const [refused, setRefused] = useState(false);
  const data = state.data;
  const listing = ws.href(`/listings/${encodeURIComponent(id)}`);
  const name = data ? [data.title, data.batchNumber].filter(Boolean).join(" · ") : M16.title;

  const props = (current: Leftover): StepProps => ({
    id,
    data: current,
    onClose: () => setStep(null),
    onDone: (message) => {
      setStep(null);
      setRefused(false);
      setDone(message);
      void state.reload();
    },
    onRefused: (e) => {
      if (isStale(e)) void state.reload();
      if (e.code !== "SELL_MORE_NOT_AVAILABLE") return false;
      setStep(null);
      setRefused(true);
      return true;
    },
  });

  return (
    <SmPage
      crumbs={[
        { label: sellMoreCopy.dashboard, href: ws.homeHref },
        { label: sellMoreCopy.nav.label, href: ws.href() },
        { label: M08.title, href: ws.href("/listings?tab=ended") },
        { label: name, href: data ? listing : undefined },
        ...(data ? [{ label: M16.title }] : []),
      ]}
      title={name}
      subtitle={data ? M16.ended(dayText(data.endedAt, { zone: data.siteTimezone })) : null}
      actions={
        <SmLink variant="secondary" href={listing}>
          {T.back}
        </SmLink>
      }
    >
      <SellMoreGate need="sell">
        <Loaded state={state} rows={6} back={{ href: listing, label: T.back }}>
          {(current) => (
            <>
              {done ? <SmNotice tone="success" title={done} /> : null}
              {refused ? <SmNotice tone="warning" title={T.notPossible} /> : null}
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
                <div className="flex w-full shrink-0 flex-col gap-3 lg:w-[360px]">
                  <section aria-label={sellMoreCopy.listings.stock} className={cn(card, "px-3.5 py-1.5")}>
                    <InfoRows
                      rows={[
                        { label: M16.listed, value: current.listed.label },
                        { label: M16.sold, value: amountText(current.soldAndDelivered) },
                        { label: M16.open, value: amountText(current.inOpenOrders) },
                        { label: M16.returned, value: amountText(current.cancelledOrReturned) },
                      ]}
                    />
                  </section>
                  <LeftCard data={current} />
                  {current.inOpenOrders.units > 0 ? <p className={cn("font-saveful text-[12px] leading-[1.45]", MUTED)}>{T.partLeft}</p> : null}
                  <Handled data={current} />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  {current.leftOver.units > 0 ? (
                    <>
                      <h2 className={cn("font-saveful-bold text-[15px] leading-[1.35]", INK)}>{M16.question}</h2>
                      {CHOICES.map((choice) => (
                        <Choice key={choice.key} choice={choice} data={current} onStart={() => setStep(choice.key)} />
                      ))}
                    </>
                  ) : (
                    <SmEmpty title={T.nothing}>{T.nothingBody}</SmEmpty>
                  )}
                </div>
              </div>
              {step === "SELL_AGAIN" ? <SellAgainDialog {...props(current)} /> : null}
              {step === "SAVERS" ? <SaversDialog {...props(current)} /> : null}
              {step === "CONNECT" ? <DonateDialog {...props(current)} /> : null}
              {step === "RECORD" ? <RecordDialog {...props(current)} /> : null}
            </>
          )}
        </Loaded>
      </SellMoreGate>
    </SmPage>
  );
}

const amountText = (quantity: { units: number; label: string }) => (quantity.units > 0 ? quantity.label : "0");

function LeftCard({ data }: { data: Leftover }) {
  const { leftOver } = data;
  const kind = data.foodDateType === "USE_BY" ? "use-by" : data.foodDateType === "BEST_BEFORE" ? "best-before" : "";
  const cartons = leftOver.cartons !== null ? formatCount("CARTON", leftOver.cartons) : null;
  return (
    <section className="rounded-[12px] border border-sell-more-border bg-sell-more-tint p-4">
      <p className={cn("font-saveful-semibold text-[12.5px]", INK)}>{M16.left}</p>
      <p className="break-words font-saveful-bold text-[22px] leading-[1.25] text-sell-more">{leftOver.label}</p>
      <p className={cn("mt-0.5 break-words font-saveful text-[12px] leading-[1.45]", MUTED)}>
        {[
          cartons && cartons !== leftOver.label ? cartons : null,
          data.weightKg !== null ? weightText(data.weightKg) : null,
          data.foodDate ? [kind, dayText(data.foodDate)].filter(Boolean).join(" ") : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </section>
  );
}

function Handled({ data }: { data: Leftover }) {
  if (!data.handled.length) return null;
  return (
    <SmSection title={T.handled}>
      <ul>
        {data.handled.map((item, index) => (
          <li key={`${item.key}-${item.at}-${index}`} className={cn("flex items-baseline justify-between gap-3 border-t py-2 first:border-t-0 first:pt-0", LINE)}>
            <span className="min-w-0">
              <span className={cn("block font-saveful-semibold text-[12.5px]", INK)}>{T.handledKey[item.key] ?? item.key}</span>
              <span className={cn("block font-saveful text-[11.5px]", MUTED)}>{dayText(item.at, { zone: data.siteTimezone })}</span>
            </span>
            <span className={cn("shrink-0 font-saveful-semibold text-[12.5px]", INK)}>{item.quantity.label}</span>
          </li>
        ))}
      </ul>
    </SmSection>
  );
}

function Choice({ choice, data, onStart }: { choice: (typeof CHOICES)[number]; data: Leftover; onStart: () => void }) {
  const ws = useSellMore();
  const option = data.options.find((item) => item.key === choice.key);
  if (!option) return null;
  const available = option.available && !ws.viewOnly;
  return (
    <section aria-label={choice.title} className={cn(card, "flex flex-col gap-3 p-3.5 sm:flex-row sm:items-start")}>
      <span aria-hidden className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px]", choice.tile)}>
        {choice.icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h3 className={cn("font-saveful-bold text-[14px] leading-[1.35]", INK)}>{choice.title}</h3>
        <p className={cn("font-saveful text-[12.5px] leading-[1.45]", MUTED)}>{choice.body}</p>
        {option.available ? (
          choice.note ? <p className={cn("rounded-[9px] bg-[#FFEBD6] px-3 py-2 font-saveful text-[12px] leading-[1.45]", INK)}>{choice.note}</p> : null
        ) : (
          option.reasons.map((reason) => (
            <p key={reason} className={cn("rounded-[9px] bg-[#FFEBD6] px-3 py-2 font-saveful-semibold text-[12px] leading-[1.45]", INK)}>
              {reason}
            </p>
          ))
        )}
      </div>
      <SmButton variant={choice.variant} className="h-9 sm:min-w-[190px]" disabled={!available} onClick={onStart}>
        {choice.button}
      </SmButton>
    </section>
  );
}

// ─── How much ──────────────────────────────────────────────────────────────────────────────────────

type Counting = "CARTON" | "UNIT";
type Amount = { all: boolean; counting: Counting; text: string };

/** Single products in one carton; null when the stock isn't packed in cartons. */
function perCarton(data: Leftover): number | null {
  if (data.unitsPerCarton) return data.unitsPerCarton;
  const { units, cartons } = data.leftOver;
  return cartons && units % cartons === 0 ? units / cartons : null;
}

function useAmount(data: Leftover) {
  const each = perCarton(data);
  const [amount, setAmount] = useState<Amount>({ all: true, counting: each ? "CARTON" : "UNIT", text: "" });
  const count = parseCount(amount.text);
  const left = data.leftOver.units;
  const size = amount.counting === "CARTON" && each ? each : 1;
  const units = amount.all ? left : count === null ? null : count * size;
  const problem = units === null || units < 1 ? T.quantityNeeded : units > left ? T.quantityMost(data.leftOver.label) : null;
  return { amount, setAmount, each, units: problem ? null : units, problem };
}

function AmountField({ data, state, tried }: { data: Leftover; state: ReturnType<typeof useAmount>; tried: boolean }) {
  const { amount, setAmount, each, problem } = state;
  return (
    <div className="flex flex-col gap-3">
      <RadioChips
        label={T.howMuch}
        options={[
          { key: "ALL" as const, label: T.all(data.leftOver.label) },
          { key: "PART" as const, label: T.part },
        ]}
        value={amount.all ? "ALL" : "PART"}
        onChange={(value) => setAmount({ ...amount, all: value === "ALL" })}
      />
      {amount.all ? null : (
        <SmField label={T.amount} required error={tried ? problem : null}>
          {(control) => (
            <span className="flex gap-2">
              <SmInput {...control} inputMode="numeric" value={amount.text} onChange={(event) => setAmount({ ...amount, text: event.target.value.replace(/\D/g, "").slice(0, 9) })} />
              {each ? (
                <SmSelect
                  aria-label={sellMoreCopy.listing.countIn}
                  className="w-[170px] shrink-0"
                  value={amount.counting}
                  onChange={(event) => setAmount({ ...amount, counting: event.target.value as Counting })}
                >
                  <option value="CARTON">{T.sellBy.CARTON}</option>
                  <option value="UNIT">{T.sellBy.UNIT}</option>
                </SmSelect>
              ) : null}
            </span>
          )}
        </SmField>
      )}
    </div>
  );
}

function Footer({ busy, onClose, children }: { busy: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <SmButton variant="secondary" disabled={busy} onClick={onClose}>
        {sellMoreCopy.back}
      </SmButton>
      {children}
    </>
  );
}
const text = cn("font-saveful text-[13px] leading-[1.5]", INK);
const problemText = "font-saveful text-[11.5px] leading-[1.4] text-[#B3261E]";

// ─── The four ways ─────────────────────────────────────────────────────────────────────────────────

function SellAgainDialog({ id, data, onRefused, onClose }: StepProps) {
  const ws = useSellMore();
  const router = useRouter();
  const amount = useAmount(data);
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const send = () => {
    setTried(true);
    if (amount.units === null) return;
    const body = { quantity: amount.units, split: amount.units < data.leftOver.units };
    void run("again", body, (key) => sellAgain(id, body, key), {
      onDone: (draft) => router.push(ws.href(`/list/${encodeURIComponent(draft.id)}`)),
      onError: onRefused,
    });
  };
  return (
    <SmDialog
      title={T.againTitle}
      subtitle={data.title}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <Footer busy={busy !== null} onClose={onClose}>
          <SmButton busy={busy !== null} onClick={send}>
            {T.againSave}
          </SmButton>
        </Footer>
      }
    >
      <p className={text}>{T.againBody}</p>
      <AmountField data={data} state={amount} tried={tried} />
      <ActionError error={error} />
    </SmDialog>
  );
}

function SaversDialog({ id, data, onDone, onRefused, onClose }: StepProps) {
  const ws = useSellMore();
  const router = useRouter();
  const each = perCarton(data);
  const option = data.options.find((item) => item.key === "SAVERS");
  // The site workspace works for its own site only.
  const sites = (option?.sites ?? ws.sites.map((site) => ({ id: site.siteId, name: site.name }))).filter((site) => !ws.siteOnly || site.id === ws.currentSite?.siteId);
  const [siteId, setSiteId] = useState<SiteId | null>(sites[0]?.id ?? null);
  const [counting, setCounting] = useState<Counting>("UNIT");
  const size = counting === "CARTON" && each ? each : 1;
  const most = Math.min(MAX_QUANTITY, Math.floor(data.leftOver.units / size));
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? String(most);
  const count = parseCount(value);
  const problem =
    count === null || count < 1 ? T.quantityNeeded : count * size > data.leftOver.units ? T.quantityMost(data.leftOver.label) : count > MAX_QUANTITY ? T.saversMost(numberText(MAX_QUANTITY)) : null;
  const [labels, setLabels] = useState(false);
  const [limit, setLimit] = useState(false);
  // Without the field, a refusal of the server asks for it.
  const [limitNeeded, setLimitNeeded] = useState(Boolean(data.resaleLimits?.length));
  const [tried, setTried] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const { run, busy, error } = useAction();

  const send = () => {
    setTried(true);
    setFailed(null);
    if (count === null || problem || siteId === null || !labels || (limitNeeded && !limit)) return;
    const body = { units: count * size, format: counting, siteId, retailLabelsConfirmed: true, ...(limitNeeded ? { resaleLimitConfirmed: true } : {}) };
    void run(
      "savers",
      body,
      async (key) => {
        const answer = await leftoverToSavers(id, body, key);
        try {
          return { draft: await startSaversListing(answer), message: null };
        } catch (err) {
          // Savers answers with its own codes.
          return { draft: null, message: saversErrorMessage(err) };
        }
      },
      {
        onDone: ({ draft, message }) => {
          if (!draft) setFailed(message);
          else if (ws.enterprise) onDone(T.saversSiteDraft);
          else router.push(bizPath(`/business/savers/list?draft=${encodeURIComponent(draft.id)}`));
        },
        onError: (e) => {
          if (e.code === "SELL_MORE_RESALE_LIMIT_REQUIRED") setLimitNeeded(true);
          return onRefused(e);
        },
      },
    );
  };
  return (
    <SmDialog
      title={T.saversTitle}
      subtitle={data.title}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <Footer busy={busy !== null} onClose={onClose}>
          <SmButton busy={busy !== null} onClick={send}>
            {ws.enterprise ? sellMoreCopy.save : T.saversOpen}
          </SmButton>
        </Footer>
      }
    >
      <p className={text}>{T.saversBody}</p>
      <SmField label={T.saversSite} required error={tried && siteId === null ? T.saversOne : null}>
        {(control) => (
          <SmSelect {...control} value={siteId ?? ""} onChange={(event) => setSiteId(Number(event.target.value) || null)}>
            {sites.length === 0 ? <option value="">–</option> : null}
            {sites.map((site) => (
              <option key={site.id} value={site.id}>
                {site.name}
              </option>
            ))}
          </SmSelect>
        )}
      </SmField>
      {each ? (
        <RadioChips
          label={T.saversFormat}
          options={[
            { key: "UNIT" as const, label: T.sellBy.UNIT ?? "" },
            { key: "CARTON" as const, label: T.sellBy.CARTON ?? "" },
          ]}
          value={counting}
          onChange={(next) => {
            setCounting(next);
            setTyped(null);
          }}
        />
      ) : null}
      <SmField label={T.howMuch} required error={tried ? problem : null} hint={`${T.quantityMost(data.leftOver.label)} ${T.saversMost(numberText(MAX_QUANTITY))}`}>
        {(control) => <SmInput {...control} inputMode="numeric" value={value} onChange={(event) => setTyped(event.target.value.replace(/\D/g, "").slice(0, 9))} />}
      </SmField>
      <SmCheckbox checked={labels} invalid={tried && !labels} onChange={setLabels}>
        {T.saversLabels}
      </SmCheckbox>
      {limitNeeded ? (
        <SmCheckbox checked={limit} invalid={tried && !limit} onChange={setLimit}>
          {T.saversLimit}
        </SmCheckbox>
      ) : null}
      {tried && (!labels || (limitNeeded && !limit)) ? (
        <p role="alert" className={problemText}>
          {T.saversTick}
        </p>
      ) : null}
      {failed ? (
        <p role="alert" className={problemText}>
          {failed}
        </p>
      ) : (
        <ActionError error={error} />
      )}
    </SmDialog>
  );
}

function DonateDialog({ id, data, onDone, onRefused, onClose }: StepProps) {
  const amount = useAmount(data);
  const zone = data.siteTimezone ?? browserZone();
  const today = localDateInZone(new Date(), zone);
  // Filled in from the product's weight until someone types their own.
  const [typed, setTyped] = useState<string | null>(null);
  const each = data.netWeightKg ?? (data.weightKg !== null && data.leftOver.units > 0 ? data.weightKg / data.leftOver.units : null);
  const suggested = each !== null && amount.units !== null ? String(Math.round(each * amount.units * 1000) / 1000) : "";
  const weight = typed ?? suggested;
  const weightKg = /^\d{1,7}([.,]\d{1,3})?$/.test(weight.trim()) ? Number(weight.trim().replace(",", ".")) : null;
  const [day, setDay] = useState("");
  const [from, setFrom] = useState("");
  const [by, setBy] = useState("");
  const [declared, setDeclared] = useState(false);
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const times = () => {
    if (!day || !from || !by) return { problem: T.pickupNeeded, value: null };
    if (from >= by) return { problem: T.pickupOrder, value: null };
    const value = { pickupFrom: zonedTimeToUtc(day, from, zone).toISOString(), pickupBy: zonedTimeToUtc(day, by, zone).toISOString() };
    return Date.parse(value.pickupBy) <= Date.now() ? { problem: T.pickupPast, value: null } : { problem: null, value };
  };
  const [pickupProblem, setPickupProblem] = useState<string | null>(null);
  const send = () => {
    setTried(true);
    const { problem, value } = times();
    setPickupProblem(problem);
    if (amount.units === null || !weightKg || !value || !declared) return;
    const body = { units: amount.units, weightKg, ...value, declarationAccepted: true };
    void run("donate", body, (key) => donateLeftover(id, body, key), { onDone: () => onDone(T.donated), onError: onRefused });
  };
  const change = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPickupProblem(null);
  };
  return (
    <SmDialog
      title={T.donateTitle}
      subtitle={data.title}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <Footer busy={busy !== null} onClose={onClose}>
          <SmButton variant="green" busy={busy !== null} onClick={send}>
            {T.donateSave}
          </SmButton>
        </Footer>
      }
    >
      <p className={text}>{T.donateBody}</p>
      <AmountField data={data} state={amount} tried={tried} />
      <SmField label={T.weight} required error={tried && !weightKg ? T.weightNeeded : null}>
        {(control) => <SmInput {...control} inputMode="decimal" value={weight} onChange={(event) => setTyped(event.target.value)} />}
      </SmField>
      <SmField label={T.pickupDay} required error={pickupProblem}>
        {(control) => <SmInput {...control} type="date" min={today} value={day} onChange={(event) => change(setDay)(event.target.value)} />}
      </SmField>
      <div className="grid grid-cols-2 gap-3">
        <SmField label={T.pickupFrom} required>
          {(control) => <SmInput {...control} type="time" value={from} onChange={(event) => change(setFrom)(event.target.value)} />}
        </SmField>
        <SmField label={T.pickupBy} required>
          {(control) => <SmInput {...control} type="time" value={by} onChange={(event) => change(setBy)(event.target.value)} />}
        </SmField>
      </div>
      <SmCheckbox checked={declared} invalid={tried && !declared} onChange={setDeclared}>
        {T.declaration}
      </SmCheckbox>
      {tried && !declared ? (
        <p role="alert" className={problemText}>
          {T.saversTick}
        </p>
      ) : null}
      <ActionError error={error} />
    </SmDialog>
  );
}

const OUTCOMES: RecordOutcome[] = ["ANIMAL_FEED", "COMPOST", "LANDFILL", "OTHER"];

function RecordDialog({ id, data, onDone, onRefused, onClose }: StepProps) {
  const [counts, setCounts] = useState<Record<RecordOutcome, string>>({ ANIMAL_FEED: "", COMPOST: "", LANDFILL: "", OTHER: "" });
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const entries = OUTCOMES.map((outcome) => ({ outcome, units: parseCount(counts[outcome]) ?? 0 })).filter((entry) => entry.units > 0);
  const total = entries.reduce((sum, entry) => sum + entry.units, 0);
  const left = data.leftOver.units;
  const send = () => {
    setTried(true);
    if (total === 0 || total > left) return;
    const body = { entries: entries.map((entry) => ({ ...entry, ...(note.trim() ? { note: note.trim() } : {}) })) };
    void run("record", body, (key) => recordLeftover(id, body, key), { onDone: () => onDone(T.recorded), onError: onRefused });
  };
  return (
    <SmDialog
      title={T.recordTitle}
      subtitle={data.title}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <Footer busy={busy !== null} onClose={onClose}>
          <SmButton busy={busy !== null} onClick={send}>
            {T.recordSave}
          </SmButton>
        </Footer>
      }
    >
      <p className={text}>{T.recordBody}</p>
      <div className="grid grid-cols-2 gap-3">
        {OUTCOMES.map((outcome) => (
          <SmField key={outcome} label={OUTCOME_LABEL[outcome]}>
            {(control) => (
              <SmInput
                {...control}
                inputMode="numeric"
                placeholder="0"
                value={counts[outcome]}
                onChange={(event) => setCounts({ ...counts, [outcome]: event.target.value.replace(/\D/g, "").slice(0, 9) })}
              />
            )}
          </SmField>
        ))}
      </div>
      <p
        role={tried && (total === 0 || total > left) ? "alert" : "status"}
        className={cn("font-saveful-semibold text-[12.5px]", total > left || (tried && total === 0) ? "text-[#B3261E]" : MUTED)}
      >
        {total > left ? T.quantityMost(formatCount("UNIT", left)) : tried && total === 0 ? T.recordNeeded : sellMoreCopy.sales.returnsLeft(formatCount("UNIT", left - total))}
      </p>
      <SmField label={`${T.recordNote} ${sellMoreCopy.optional}`}>
        {(control) => <SmInput {...control} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />}
      </SmField>
      <ActionError error={error} />
    </SmDialog>
  );
}
