"use client";

/**
 * "Ask Saveful to switch on Sell More": only an enterprise Super Admin can switch modules, so every other business asks
 * for it with the request flow that already exists (`POST /billing/enterprise-enquiry`). That enquiry needs a location
 * band and has none for a small business: the lowest one is sent and the real number of sites is in the message.
 */
import { useEffect, useState, type FormEvent } from "react";
import { Modal } from "@/components/consolidated/Modal";
import { DeskIcon } from "@/components/savers/deskKit";
import { submitEnterpriseEnquiry } from "@/lib/businessApi";
import { useBusinessSession } from "@/lib/businessAuth";
import { getSetup } from "@/lib/sellMoreApi";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.ask;
const LOWEST_BAND = "BAND_10_25";
const WINDOWS = ["ASAP", "MORNING", "AFTERNOON", "ANY_TIME"] as const;
const MAX_NOTE = 1500;

const button =
  "inline-flex h-8 shrink-0 items-center justify-center rounded-[8px] border px-[13px] font-saveful-semibold text-[12.5px] outline-none transition focus-visible:ring-2 focus-visible:ring-sell-more/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";
const filled = cn(button, "border-sell-more bg-sell-more text-white hover:brightness-110");
const outlined = cn(button, "border-sell-more bg-white text-sell-more hover:bg-sell-more-tint");
const field =
  "w-full rounded-[8px] border border-[#CFC9BF] bg-white px-2.5 font-saveful text-sm text-[#1D1B20] outline-none focus:border-sell-more aria-[invalid=true]:border-savers-red";

/** The purple card on Your Plan. Hidden once the module is on, and until that is known. */
export function AskForSellMoreCard({ sites }: { sites: number | null }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let active = true;
    getSetup().then(
      (setup) => active && setShow(!setup.moduleOn),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);
  if (!show) return null;
  return (
    <section
      aria-labelledby="ask-sell-more"
      className="flex flex-col gap-3 rounded-2xl border border-sell-more-border bg-sell-more-tint p-4 sm:flex-row sm:items-center sm:p-5"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-sell-more text-white">
        <DeskIcon name="box" size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="ask-sell-more" className="font-saveful-bold text-sm text-[#1D1B20]">
          {T.title}
        </h2>
        <p className="mt-0.5 font-saveful text-sm text-gray-600">{T.body}</p>
      </div>
      <AskForSellMoreButton sites={sites} />
    </section>
  );
}

export function AskForSellMoreButton({ sites, variant = "filled" }: { sites: number | null; variant?: "filled" | "outlined" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={variant === "filled" ? filled : outlined}>
        {T.button}
      </button>
      {open ? <AskDialog sites={sites} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function AskDialog({ sites, onClose }: { sites: number | null; onClose: () => void }) {
  const user = useBusinessSession();
  const [mobile, setMobile] = useState(user?.phoneNumber ?? "");
  const [when, setWhen] = useState<string>("ANY_TIME");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!mobile.trim()) {
      setMissing(true);
      return;
    }
    setMissing(false);
    setError(null);
    setBusy(true);
    try {
      await submitEnterpriseEnquiry({
        // The API needs every name; an account can be missing one.
        firstName: user?.firstName || user?.name || user?.organization || "-",
        lastName: user?.lastName || "-",
        businessName: user?.organization || user?.name || "-",
        businessType: user?.venueType || user?.orgType || "OTHER",
        mobile: mobile.trim(),
        locationBand: LOWEST_BAND,
        contactWindow: when,
        message: [T.message(sites), note.trim()].filter(Boolean).join("\n"),
      });
      setSent(true);
    } catch {
      setError(T.failed);
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Modal visible onClose={onClose} title={T.sentTitle}>
        <p role="status" className="font-saveful text-sm text-gray-600">
          {T.sentBody}
        </p>
        <div className="mt-6 flex justify-end">
          <button type="button" autoFocus onClick={onClose} className={filled}>
            {T.done}
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal visible onClose={busy ? () => undefined : onClose} title={T.button} subtitle={T.dialogBody}>
      <form onSubmit={(event) => void send(event)} noValidate className="space-y-4">
        <dl className="grid gap-3 rounded-[10px] bg-[#F7F5F0] px-3 py-2.5 sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="font-saveful text-xs text-[#77727A]">{T.name}</dt>
            <dd className="break-words font-saveful-semibold text-sm text-[#1D1B20]">{user?.name || "–"}</dd>
          </div>
          <div className="min-w-0">
            <dt className="font-saveful text-xs text-[#77727A]">{T.business}</dt>
            <dd className="break-words font-saveful-semibold text-sm text-[#1D1B20]">{user?.organization || "–"}</dd>
          </div>
        </dl>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ask-mobile" className="font-saveful-semibold text-sm text-[#1D1B20]">
            {T.mobile}
          </label>
          <input
            id="ask-mobile"
            type="tel"
            autoComplete="tel"
            value={mobile}
            aria-invalid={missing || undefined}
            aria-describedby={missing ? "ask-mobile-error" : undefined}
            onChange={(event) => setMobile(event.target.value)}
            className={cn(field, "h-10")}
          />
          {missing ? (
            <p id="ask-mobile-error" role="alert" className="font-saveful text-xs text-savers-red">
              {T.mobileMissing}
            </p>
          ) : null}
        </div>
        <fieldset>
          <legend className="font-saveful-semibold text-sm text-[#1D1B20]">{T.when}</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {WINDOWS.map((key) => (
              <label key={key} className="flex cursor-pointer items-center gap-2 font-saveful text-sm text-[#1D1B20]">
                <input
                  type="radio"
                  name="ask-when"
                  value={key}
                  checked={when === key}
                  onChange={() => setWhen(key)}
                  className="h-4 w-4 accent-sell-more"
                />
                {T.windows[key]}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ask-note" className="font-saveful-semibold text-sm text-[#1D1B20]">
            {T.note}
          </label>
          <textarea
            id="ask-note"
            rows={3}
            maxLength={MAX_NOTE}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className={cn(field, "py-2")}
          />
        </div>
        {error ? (
          <p role="alert" className="font-saveful text-sm text-savers-red">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className={cn(button, "border-[#E6E2DA] bg-white text-[#1D1B20] hover:bg-[#F7F5F0]")}
          >
            {sellMoreCopy.cancel}
          </button>
          <button type="submit" disabled={busy} className={filled}>
            {busy ? T.sending : T.send}
          </button>
        </div>
      </form>
    </Modal>
  );
}
