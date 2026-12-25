"use client";

/**
 * B00 Savers activation in the browser (PF2 task 1; CONTRACT B.1, B.10; api/S4 "Screen rules").
 * Copy from docs/savers/design/business-app/code/B00-Savers-Activation.html; states without a design use
 * lib/savers/copy.ts (drafts awaiting sign-off). Commission, the $10 example and the donation come from the API.
 * Payouts: `POST payout-link { target: "PORTAL" }` → Stripe → svforb `stripe-return` → this page with
 * `?result=RETURN|REFRESH` (REFRESH: the link expired, a new one is opened once; RETURN: poll every 3 s up to 30 s).
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/consolidated/Modal";
import { BackupCard } from "@/components/savers/BackupCard";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import {
  Checkbox,
  Field,
  SaversError,
  SaversLoading,
  SaversNotice,
  SaversPage,
  SaversSection,
  StatusPill,
  inputClass,
  type ChipTone,
} from "@/components/savers/ui";
import { getBusinessOrganisation } from "@/lib/businessApi";
import {
  sitesFromOrganisationPayload,
  type BusinessSiteRow,
} from "@/lib/businessHqSite";
import { bizPath } from "@/lib/businessPaths";
import { saversCopy } from "@/lib/savers/copy";
import {
  getSaversError,
  isWriteRefused,
  saversErrorMessage,
} from "@/lib/savers/errors";
import {
  activate,
  createPayoutLink,
  saveActivationSites,
  saveFoodSafety,
} from "@/lib/saversApi";
import { formatMoney, percent } from "@/lib/saversFormat";
import type { ActivationStepState, SaversActivation } from "@/lib/saversTypes";

export const PAYOUT_POLL_MS = 3_000;
export const PAYOUT_POLL_MAX_MS = 30_000;

/** Design text (B00 HTML). */
export const B00 = {
  title: "Start selling with Saveful Savers",
  // "The Coffee Co." already ends with a full stop: don't add a second one.
  subtitle: (org: string) =>
    `Set up once for ${org}${org.endsWith(".") ? "" : "."} It takes about 5 minutes.`,
  yourSetup: "Your setup",
  steps: {
    businessDetails: {
      title: "Business details",
      body: "From your Saveful for Business account",
    },
    payoutAccount: {
      title: "Payout account",
      body: "Add and verify your bank details with our payment provider",
    },
    foodSafety: {
      title: "Food safety declaration",
      body: "Confirm you follow local food safety rules",
    },
    sites: { title: "Sites selling on Savers" },
  },
  chip: { DONE: "Done", VERIFY: "Verify", TODO: "To do" } as Record<
    ActivationStepState,
    string
  >,
  pricingTitle: "How Savers pricing works",
  free: "Free to join and list. No monthly fee.",
  keeps: (pct: string) =>
    `Saveful keeps ${pct} of each completed sale, after the payment processing fee.`,
  paid: "You’re paid as soon as each customer collects.",
  example: (sale: string) => `Example: ${sale} sale`,
  youGet: (amount: string) => `You get ${amount}`,
  donation: (pct: string, recipient: string) =>
    `${pct} of Saveful’s commission is donated to ${recipient}. Your share doesn’t change.`,
  terms: "I agree to the Saveful Savers terms for businesses",
  termsHint:
    "Including commission, payouts, cancellations, no-shows and food safety.",
  activate: "Activate Saveful Savers",
  activateHelp:
    "You can activate once your payout account is verified and the box is ticked.",
};

const STEP_TONE: Record<ActivationStepState, ChipTone> = {
  DONE: "done",
  VERIFY: "verify",
  TODO: "todo",
};

export function ActivationScreen() {
  const ws = useSaversWorkspace();
  const router = useRouter();
  const search = useSearchParams();
  const { activation, refresh, readOnly, setReadOnly } = ws;

  const [actionError, setActionError] = useState<string | null>(null);
  const [termsTicked, setTermsTicked] = useState(false);
  const [activating, setActivating] = useState(false);
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [payoutWaiting, setPayoutWaiting] = useState(false);
  const [dialog, setDialog] = useState<"food" | "sites" | null>(null);
  const pollTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (pollTimer.current) window.clearTimeout(pollTimer.current);
    },
    [],
  );

  const refreshAndPoll = useCallback(async () => {
    if (pollTimer.current) window.clearTimeout(pollTimer.current);
    setPayoutWaiting(false);
    const startedAt = Date.now();
    const tick = async () => {
      const next = await refresh();
      if (next?.steps.payoutAccount.state === "DONE") return;
      if (Date.now() - startedAt + PAYOUT_POLL_MS > PAYOUT_POLL_MAX_MS) {
        setPayoutWaiting(true);
        return;
      }
      pollTimer.current = window.setTimeout(() => void tick(), PAYOUT_POLL_MS);
    };
    await tick();
  }, [refresh]);

  const handleWriteError = useCallback(
    (err: unknown) => {
      if (isWriteRefused(err)) {
        setReadOnly(true);
        setActionError(null);
        return;
      }
      const e = getSaversError(err);
      if (
        e.code === "SAVERS_TERMS_REQUIRED" ||
        e.code === "SAVERS_PAYOUT_NOT_READY" ||
        (e.status === 400 && Array.isArray(e.details.incompleteSteps))
      ) {
        void refresh();
      }
      setActionError(saversErrorMessage(err));
    },
    [refresh, setReadOnly],
  );

  const openPayout = useCallback(async () => {
    setActionError(null);
    setPayoutBusy(true);
    try {
      // A new single-use link every time (never stored). Stripe sends the user back here.
      const { url } = await createPayoutLink({ target: "PORTAL" });
      window.location.assign(url);
    } catch (err) {
      handleWriteError(err);
      setPayoutBusy(false);
    }
  }, [handleWriteError]);

  // Back from Stripe: `?result=RETURN|REFRESH`. Handle once, then clean the URL.
  const handled = useRef(false);
  useEffect(() => {
    const result = search.get("result");
    if (handled.current || (result !== "RETURN" && result !== "REFRESH"))
      return;
    handled.current = true;
    router.replace(window.location.pathname + window.location.hash);
    // Started after the effect commits: both set state.
    void Promise.resolve().then(
      result === "REFRESH" ? openPayout : refreshAndPoll,
    );
  }, [search, router, openPayout, refreshAndPoll]);

  const onActivate = async () => {
    if (!activation || activating) return;
    setActionError(null);
    setActivating(true);
    try {
      const next = await activate({
        termsVersion: activation.termsVersion,
        accepted: true,
      });
      await refresh();
      if (next.status === "ACTIVE") router.push(ws.href("/listings"));
    } catch (err) {
      handleWriteError(err);
    } finally {
      setActivating(false);
    }
  };

  let body: ReactNode;
  if (ws.loading && !activation) {
    body = <SaversLoading rows={5} />;
  } else if (!activation) {
    body = (
      <SaversError
        message={
          ws.error ? saversErrorMessage(ws.error) : saversCopy.genericError
        }
        onRetry={() => void refresh()}
      />
    );
  } else if (activation.status === "SUSPENDED") {
    body = (
      <SaversNotice
        tone="danger"
        title={saversCopy.activation.suspendedTitle}
        body={saversCopy.activation.suspendedBody}
      />
    );
  } else {
    const a = activation;
    const termsCurrent = a.acceptedTermsVersion === a.termsVersion;
    const fullyActive = a.status === "ACTIVE" && termsCurrent;
    const canWrite = !readOnly;
    const selected = a.steps.sites.selected;
    const accountHref = bizPath("/business/account");
    body = (
      <>
        {readOnly ? (
          <SaversNotice tone="info" title={saversCopy.activation.readOnly} />
        ) : null}
        {actionError ? (
          <SaversNotice tone="danger" title={actionError} />
        ) : null}
        {fullyActive ? (
          <SaversNotice
            tone="success"
            title={saversCopy.activation.active}
            action={
              <Button href={ws.href("/listings")} size="sm">
                {saversCopy.activation.goToSavers}
              </Button>
            }
          />
        ) : null}

        <SaversSection title={B00.yourSetup} flush>
          <ol className="divide-y divide-[#EFEDE7]">
            <StepRow
              n={1}
              {...B00.steps.businessDetails}
              state={a.steps.businessDetails.state}
            >
              {a.steps.businessDetails.missing.map((key) => (
                <FixRow
                  key={key}
                  text={saversCopy.activation.businessMissing[key]}
                  action={
                    canWrite
                      ? {
                          label: saversCopy.activation.updateDetails,
                          href: accountHref,
                        }
                      : undefined
                  }
                />
              ))}
            </StepRow>
            <StepRow
              n={2}
              {...B00.steps.payoutAccount}
              state={a.steps.payoutAccount.state}
            >
              {a.steps.payoutAccount.state === "VERIFY" ? (
                <Note>{saversCopy.activation.payoutVerifying}</Note>
              ) : null}
              {payoutWaiting && a.steps.payoutAccount.state !== "DONE" ? (
                <Note>{saversCopy.activation.payoutWait}</Note>
              ) : null}
              {canWrite && a.steps.payoutAccount.state !== "DONE" ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="mt-2 w-fit"
                  disabled={payoutBusy}
                  onClick={() => void openPayout()}
                >
                  {a.steps.payoutAccount.state === "VERIFY"
                    ? saversCopy.activation.payoutContinue
                    : saversCopy.activation.payoutStart}
                </Button>
              ) : null}
            </StepRow>
            <StepRow
              n={3}
              {...B00.steps.foodSafety}
              state={a.steps.foodSafety.state}
            >
              {canWrite ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="mt-2 w-fit"
                  onClick={() => setDialog("food")}
                >
                  {saversCopy.activation.foodSafetyAction}
                </Button>
              ) : null}
            </StepRow>
            <StepRow
              n={4}
              title={B00.steps.sites.title}
              body={
                selected.length
                  ? selected.map((site) => site.name).join(", ")
                  : saversCopy.activation.sitesNone
              }
              state={a.steps.sites.state}
            >
              {selected.flatMap((site) =>
                site.missing.map((key) => (
                  <FixRow
                    key={`${site.siteId}-${key}`}
                    text={`${site.name}: ${saversCopy.activation.siteMissing[key]}`}
                    action={
                      canWrite && key !== "market" && key !== "saversOff"
                        ? {
                            label: saversCopy.activation.editSite,
                            href: accountHref,
                          }
                        : undefined
                    }
                  />
                )),
              )}
              {canWrite && ws.headOffice ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="mt-2 w-fit"
                  onClick={() => setDialog("sites")}
                >
                  {saversCopy.activation.sitesAction}
                </Button>
              ) : null}
            </StepRow>
          </ol>
        </SaversSection>

        <SaversSection title={B00.pricingTitle}>
          <ul className="space-y-2 font-saveful text-sm text-[#4F4E4A]">
            <li>{B00.free}</li>
            <li>{B00.keeps(percent(a.market.commissionBps / 100))}</li>
            <li>{B00.paid}</li>
          </ul>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-savers-blue-tint px-4 py-3">
            <span className="font-saveful text-sm text-[#0B3D78]">
              {B00.example(formatMoney(a.example.saleMinor, a.market.currency))}
            </span>
            <span className="font-saveful-bold text-base text-savers-blue">
              {B00.youGet(
                formatMoney(a.example.businessGetsMinor, a.market.currency),
              )}
            </span>
          </div>
          {a.market.donationEnabled && a.market.donationRecipientName ? (
            <p className="mt-3 rounded-xl bg-savers-green-tint px-4 py-3 font-saveful text-sm text-savers-green">
              {B00.donation(
                percent(a.market.donationShareBps / 100),
                a.market.donationRecipientName,
              )}
            </p>
          ) : null}
        </SaversSection>

        <BackupCard
          canWrite={canWrite}
          onRefused={() => setReadOnly(true)}
          frame={(card) => <SaversSection>{card}</SaversSection>}
        />

        {!fullyActive ? (
          <SaversSection>
            <Checkbox
              checked={termsTicked}
              onChange={setTermsTicked}
              label={B00.terms}
              hint={B00.termsHint}
              disabled={!canWrite}
            />
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-saveful text-xs text-[#6B6A65]">
                {B00.activateHelp}
              </p>
              <Button
                type="button"
                disabled={
                  !canWrite || !a.canActivate || !termsTicked || activating
                }
                onClick={() => void onActivate()}
              >
                {B00.activate}
              </Button>
            </div>
          </SaversSection>
        ) : null}

        <FoodSafetyDialog
          open={dialog === "food"}
          activation={a}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            void refresh();
          }}
          onError={handleWriteError}
        />
        {dialog === "sites" ? (
          <SitesDialog
            open
            activation={a}
            onClose={() => setDialog(null)}
            onSaved={() => {
              setDialog(null);
              void refresh();
            }}
            onError={handleWriteError}
          />
        ) : null}
      </>
    );
  }

  return (
    <SaversPage
      title={B00.title}
      subtitle={B00.subtitle(ws.orgName)}
      width="narrow"
    >
      {body}
    </SaversPage>
  );
}

function StepRow({
  n,
  title,
  body,
  state,
  children,
}: {
  n: number;
  title: string;
  body: string;
  state: ActivationStepState;
  children?: ReactNode;
}) {
  return (
    <li className="flex gap-4 px-5 py-4">
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-saveful-bold text-sm ${
          state === "DONE"
            ? "bg-savers-green-tint text-savers-green"
            : "bg-savers-blue-tint text-savers-blue"
        }`}
        aria-hidden
      >
        {state === "DONE" ? <CheckCircle2 className="h-4 w-4" /> : n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-saveful-semibold text-sm text-[#1A1A1B]">
              {title}
            </p>
            <p className="font-saveful text-sm text-[#6B6A65]">{body}</p>
          </div>
          <StatusPill tone={STEP_TONE[state]}>{B00.chip[state]}</StatusPill>
        </div>
        {children}
      </div>
    </li>
  );
}

function FixRow({
  text,
  action,
}: {
  text: string;
  action?: { label: string; href: string };
}) {
  return (
    <div className="mt-2 flex items-center justify-between gap-3 rounded-lg bg-savers-orange-tint px-3 py-2">
      <span className="font-saveful text-sm text-[#7A4B0C]">{text}</span>
      {action ? (
        <Link
          href={action.href}
          className="shrink-0 font-saveful-semibold text-sm text-savers-blue hover:underline"
        >
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="mt-1 font-saveful text-sm text-[#6B6A65]">{children}</p>;
}

/** B00 step 3 (no design): a registration number per state the selected sites are in, insurance, declaration. */
function FoodSafetyDialog({
  open,
  activation,
  onClose,
  onSaved,
  onError,
}: {
  open: boolean;
  activation: SaversActivation;
  onClose: () => void;
  onSaved: () => void;
  onError: (err: unknown) => void;
}) {
  const states = activation.steps.foodSafety.statesRequiringRegistration;
  const [numbers, setNumbers] = useState<Record<string, string>>({});
  const [insurance, setInsurance] = useState(false);
  const [declared, setDeclared] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const missing = states.filter((state) => !numbers[state]?.trim());
  const valid =
    states.length > 0 && missing.length === 0 && insurance && declared;

  const save = async () => {
    setTried(true);
    if (!valid) return;
    setBusy(true);
    try {
      await saveFoodSafety({
        foodRegistrations: states.map((state) => ({
          state,
          number: numbers[state].trim(),
        })),
        insuranceConfirmed: true,
        declarationText: saversCopy.foodSafety.declaration,
      });
      onSaved();
    } catch (err) {
      onError(err);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={open}
      onClose={onClose}
      title={B00.steps.foodSafety.title}
      subtitle={B00.steps.foodSafety.body}
    >
      {states.length === 0 ? (
        <p className="font-saveful text-sm text-[#4F4E4A]">
          {saversCopy.foodSafety.chooseSitesFirst}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {states.map((state) => (
            <Field
              key={state}
              label={saversCopy.foodSafety.registrationLabel(state)}
              required
              htmlFor={`reg-${state}`}
              error={
                tried && !numbers[state]?.trim()
                  ? saversCopy.foodSafety.registrationRequired
                  : null
              }
            >
              <input
                id={`reg-${state}`}
                className={inputClass}
                value={numbers[state] ?? ""}
                aria-invalid={tried && !numbers[state]?.trim()}
                onChange={(event) =>
                  setNumbers((current) => ({
                    ...current,
                    [state]: event.target.value,
                  }))
                }
              />
            </Field>
          ))}
          <Checkbox
            checked={insurance}
            onChange={setInsurance}
            label={saversCopy.foodSafety.insurance}
          />
          <Checkbox
            checked={declared}
            onChange={setDeclared}
            label={saversCopy.foodSafety.declaration}
          />
        </div>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          onClick={onClose}
          disabled={busy}
        >
          {saversCopy.products.cancel}
        </Button>
        <Button
          type="button"
          onClick={() => void save()}
          disabled={busy || states.length === 0 || (tried && !valid)}
        >
          {saversCopy.foodSafety.save}
        </Button>
      </div>
    </Modal>
  );
}

/** B00 step 4 (no design): which of the organisation's sites sell on Savers (`PUT /savers/activation/sites`). */
function SitesDialog({
  open,
  activation,
  onClose,
  onSaved,
  onError,
}: {
  open: boolean;
  activation: SaversActivation;
  onClose: () => void;
  onSaved: () => void;
  onError: (err: unknown) => void;
}) {
  const [sites, setSites] = useState<BusinessSiteRow[] | null>(null);
  // Mounted only while open, so the ticks start from the saved sites each time.
  const [chosen, setChosen] = useState<Set<number>>(
    () => new Set(activation.steps.sites.selected.map((site) => site.siteId)),
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let live = true;
    getBusinessOrganisation()
      .then((payload) => {
        if (live)
          setSites(
            sitesFromOrganisationPayload(payload).filter(
              (site) => !site.isVirtual && site.isActive !== false,
            ),
          );
      })
      .catch(() => {
        if (live) setSites([]);
      });
    return () => {
      live = false;
    };
  }, [open]);

  const save = async () => {
    setBusy(true);
    try {
      await saveActivationSites({ siteIds: [...chosen] });
      onSaved();
    } catch (err) {
      onError(err);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={open}
      onClose={onClose}
      title={B00.steps.sites.title}
      subtitle={saversCopy.sites.intro}
    >
      {sites === null ? (
        <SaversLoading rows={2} />
      ) : sites.length === 0 ? (
        <p className="font-saveful text-sm text-[#6B6A65]">
          {saversCopy.sites.none}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {sites.map((site) => (
            <Checkbox
              key={site.id}
              checked={chosen.has(site.id)}
              onChange={(on) =>
                setChosen((current) => {
                  const next = new Set(current);
                  if (on) next.add(site.id);
                  else next.delete(site.id);
                  return next;
                })
              }
              label={site.siteName}
              hint={site.address}
            />
          ))}
        </div>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          onClick={onClose}
          disabled={busy}
        >
          {saversCopy.products.cancel}
        </Button>
        <Button
          type="button"
          onClick={() => void save()}
          disabled={busy || sites === null}
        >
          {saversCopy.sites.save}
        </Button>
      </div>
    </Modal>
  );
}
