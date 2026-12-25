"use client";

/** Businesses on Sell More: who waits for approval, everything needed to decide, and approve, turn down or suspend. */
import { useState, type ReactNode } from "react";
import { Building2, CheckCircle2, CircleAlert, CircleDashed } from "lucide-react";
import { DashCell, DashTable, INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { count } from "@/components/savers/dashboard/shared";
import { AdminPage, DecisionDialog, ListTools, useAdminQuery } from "@/components/sell-more/admin/adminKit";
import { InfoRows, Loaded, Pager, SmButton, SmEmpty, SmLink, SmNotice, SmPill, SmSection, SubTabs, useDone, type SmTone } from "@/components/sell-more/kit";
import { SearchField } from "@/components/sell-more/sell/parts";
import { useLoad } from "@/components/sell-more/useLoad";
import { enumLabel } from "@/lib/savers/taxonomy";
import { can } from "@/lib/sell-more/actions";
import { DEFAULT_MARKET, firstDay, marketDay, organisationHref } from "@/lib/sell-more/admin";
import { formatAbn } from "@/lib/sell-more/abn";
import { BUSINESS_TYPE_LABELS, sellMoreCopy } from "@/lib/sell-more/copy";
import { dayText, labelOf, STATE_NAME } from "@/lib/sell-more/format";
import {
  decideSellMoreBusiness,
  getSellMoreBusiness,
  getSellMoreMarket,
  listFeeOverrides,
  listSellMoreBusinesses,
  saveOrgSellMoreTerms,
  type BusinessDecision,
} from "@/lib/sellMoreApi";
import type { AdminBusiness, AdminBusinessRow, SetupStatus } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.admin.businesses;
const STEPS = sellMoreCopy.setup.steps;
type StatusTab = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED" | "ALL";
const TABS: StatusTab[] = ["PENDING", "APPROVED", "REJECTED", "SUSPENDED", "ALL"];

const TONE: Record<SetupStatus, SmTone> = { NONE: "grey", PENDING: "orange", APPROVED: "green", REJECTED: "red", SUSPENDED: "red" };
const rolesText = (roles: AdminBusinessRow["roles"]) => (roles.seller && roles.buyer ? T.sellAndBuy : roles.seller ? T.sell : roles.buyer ? T.buy : "–");
/** An approved buyer whose selling part still waits for a decision. */
const sellingWaits = (row: AdminBusinessRow) => row.status === "APPROVED" && can(row, "APPROVE");

export function BusinessesTab() {
  const query = useAdminQuery("businesses");
  const id = Number(query.get("business"));
  return Number.isInteger(id) && id > 0 ? <Business id={id} /> : <Businesses />;
}

function Businesses() {
  const query = useAdminQuery("businesses");
  const asked = query.get("status") as StatusTab | null;
  const tab: StatusTab = asked && TABS.includes(asked) ? asked : "PENDING";
  const { q, page } = query;
  const state = useLoad(
    `businesses|${tab}|${q}|${page}`,
    () => listSellMoreBusinesses({ page, ...(q ? { q } : {}), ...(tab === "ALL" ? {} : { status: tab }) }),
    { keepPrevious: true },
  );
  const counts = state.data?.counts;
  return (
    <AdminPage section="businesses">
      <ListTools>
        <SubTabs
          label={T.statusLabel}
          tabs={TABS.map((key) => ({ key, label: key !== "ALL" && counts ? `${T.tabs[key]} (${count(counts[key] ?? 0)})` : (T.tabs[key] ?? key) }))}
          value={tab}
          onChange={(next) => query.set({ status: next === "PENDING" ? null : next })}
        />
        <SearchField className="basis-[220px]" value={q} label={T.search} onSearch={(next) => query.set({ q: next })} />
      </ListTools>
      <Loaded state={state} rows={6}>
        {(data) =>
          data.rows.length === 0 ? (
            <SmEmpty
              icon={<Building2 className="h-5 w-5" />}
              title={tab === "PENDING" && !q ? T.emptyWaitingTitle : T.emptyTitle}
              action={
                tab !== "ALL" ? (
                  <SmButton variant="outline" onClick={() => query.set({ status: "ALL" })}>
                    {T.showAll}
                  </SmButton>
                ) : null
              }
            >
              {tab === "PENDING" && !q ? T.emptyWaitingBody : T.emptyBody}
            </SmEmpty>
          ) : (
            <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", state.loading && "opacity-60")}>
              <SmSection title={T.tabs[tab] ?? T.business}>
                <DashTable
                  testId="businesses"
                  minWidth={820}
                  columns={[
                    { label: T.business, width: "26%" },
                    { label: T.abn, width: "15%" },
                    { label: T.type, width: "14%" },
                    { label: T.roles, width: "13%" },
                    { label: T.sent, width: "11%" },
                    { label: T.statusLabel, width: "11%" },
                    { label: T.review, width: "10%", right: true, hideLabel: true },
                  ]}
                >
                  {data.rows.map((row) => {
                    const waits = can(row, "APPROVE");
                    return (
                      <tr key={row.organisationId} className="hover:bg-[#FAF9F6]">
                        <DashCell lead>
                          <span title={row.name}>{row.name}</span>
                          {sellingWaits(row) ? <span className={cn("block truncate font-saveful text-[10.5px]", MUTED)}>{T.wantsToSell}</span> : null}
                        </DashCell>
                        <DashCell>{row.abn ? <Abn row={row} /> : "–"}</DashCell>
                        <DashCell>{labelOf(BUSINESS_TYPE_LABELS, row.businessType)}</DashCell>
                        <DashCell>{rolesText(row.roles)}</DashCell>
                        <DashCell>{dayText(row.submittedAt)}</DashCell>
                        <DashCell>
                          <SmPill tone={sellingWaits(row) ? "orange" : (TONE[row.status] ?? "grey")}>{sellingWaits(row) ? T.status.PENDING : labelOf(T.status, row.status)}</SmPill>
                        </DashCell>
                        <DashCell right>
                          <SmLink small variant={waits ? "primary" : "secondary"} href={query.href({ business: row.organisationId })} label={T.reviewOf(row.name)}>
                            {waits ? T.review : T.open}
                          </SmLink>
                        </DashCell>
                      </tr>
                    );
                  })}
                </DashTable>
              </SmSection>
              <Pager pagination={data.pagination} onPage={(next) => query.set({ page: next })} />
            </div>
          )
        }
      </Loaded>
    </AdminPage>
  );
}

/** "51 824 753 556", with a mark when it isn't valid. */
function Abn({ row }: { row: Pick<AdminBusinessRow, "abn" | "abnValid"> }) {
  const text = formatAbn(row.abn) || row.abn;
  return (
    <span className="inline-flex max-w-full items-center gap-1.5">
      <span className="truncate">{text}</span>
      {row.abnValid ? null : <CircleAlert className="h-3.5 w-3.5 shrink-0 text-[#B3261E]" aria-label={T.abnInvalid} />}
    </span>
  );
}

function Business({ id }: { id: number }) {
  const query = useAdminQuery("businesses");
  const state = useLoad(`business|${id}`, () => getSellMoreBusiness(id));
  const [done, setDone] = useDone(9000);
  const back = { href: query.href({ business: null }), label: T.back };
  return (
    <AdminPage
      section="businesses"
      title={state.data?.name ?? T.business}
      subtitle={state.data ? [labelOf(BUSINESS_TYPE_LABELS, state.data.businessType), rolesText(state.data.roles)].filter((part) => part !== "–").join(" · ") : undefined}
      crumbs={[{ label: state.data?.name ?? T.business }]}
      actions={
        <>
          <SmLink variant="secondary" href={back.href}>
            {T.back}
          </SmLink>
          <SmLink variant="secondary" href={organisationHref(id)}>
            {T.organisation}
          </SmLink>
        </>
      }
    >
      {done ? <SmNotice tone="success" title={done} /> : null}
      <Loaded state={state} rows={6} back={back}>
        {(business) => (
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <Details business={business} />
              <Sites business={business} />
            </div>
            <div className="flex w-full shrink-0 flex-col gap-3 lg:w-[340px]">
              <Decision
                business={business}
                reload={() => void state.reload()}
                onDone={(next, message) => {
                  state.setData(next);
                  setDone(message);
                }}
              />
              <Steps business={business} />
              {business.roles.seller ? <FeePayment business={business} onDone={setDone} /> : null}
              <SmSection title={T.activity}>
                <InfoRows
                  rows={[
                    { label: T.live, value: count(business.liveListings) },
                    { label: T.openOrders, value: count(business.openOrders) },
                    { label: T.cancelled, value: <span className={business.cancelledOrders > 0 ? "text-[#9A4A00]" : undefined}>{count(business.cancelledOrders)}</span> },
                    { label: T.module, value: business.moduleOn ? sellMoreCopy.yes : sellMoreCopy.no },
                    { label: T.fees, value: business.feesOverdue ? <span className="text-[#B3261E]">{T.feesOverdue}</span> : T.feesOk },
                  ]}
                />
              </SmSection>
            </div>
          </div>
        )}
      </Loaded>
    </AdminPage>
  );
}

function Details({ business }: { business: AdminBusiness }) {
  const { contactPhone, contactEmail } = business;
  return (
    <>
      <SmSection title={T.details}>
        <InfoRows
          rows={[
            {
              label: T.abn,
              value: business.abn ? (
                <span className="inline-flex flex-wrap items-center justify-end gap-2">
                  {formatAbn(business.abn)}
                  <SmPill tone={business.abnValid ? "green" : "red"}>{business.abnValid ? T.abnValid : T.abnInvalid}</SmPill>
                </span>
              ) : (
                "–"
              ),
            },
            { label: T.gst, value: business.gstRegistered === null ? T.unknown : business.gstRegistered ? sellMoreCopy.yes : sellMoreCopy.no },
            { label: T.type, value: labelOf(BUSINESS_TYPE_LABELS, business.businessType) },
            { label: T.roles, value: rolesText(business.roles) },
            business.organisationType ? { label: T.kind, value: enumLabel(business.organisationType) } : null,
            { label: T.since, value: dayText(business.createdAt, { year: true }) },
            { label: T.sent, value: dayText(business.submittedAt, { year: true }) },
          ]}
        />
      </SmSection>
      <SmSection title={T.contact}>
        <InfoRows
          rows={[
            { label: sellMoreCopy.setup.contactName, value: business.contactName ?? "–" },
            {
              label: sellMoreCopy.setup.contactPhone,
              value: contactPhone ? (
                <a href={`tel:${contactPhone.replace(/[^\d+]/g, "")}`} className="text-sell-more hover:underline">
                  {contactPhone}
                </a>
              ) : (
                "–"
              ),
            },
            {
              label: sellMoreCopy.setup.contactEmail,
              value: contactEmail ? (
                <a href={`mailto:${contactEmail}`} className="break-all text-sell-more hover:underline">
                  {contactEmail}
                </a>
              ) : (
                "–"
              ),
            },
          ]}
        />
      </SmSection>
      <SmSection title={T.registrations}>
        {business.foodRegistrations.length ? (
          <InfoRows rows={business.foodRegistrations.map((item) => ({ label: labelOf(STATE_NAME, item.state), value: item.number }))} />
        ) : (
          <p className={cn("font-saveful text-[12px]", MUTED)}>{T.noRegistrations}</p>
        )}
      </SmSection>
    </>
  );
}

function Sites({ business }: { business: AdminBusiness }) {
  return (
    <SmSection title={T.sites}>
      {business.sites.length === 0 ? (
        <p className={cn("font-saveful text-[12px]", MUTED)}>{T.noSites}</p>
      ) : (
        <ul className="flex flex-col">
          {business.sites.map((site) => (
            <li key={site.siteId} className={cn("flex items-start justify-between gap-3 border-t py-2 first:border-t-0", LINE)}>
              <span className="min-w-0">
                <span className={cn("block break-words font-saveful-semibold text-[12.5px] leading-[1.4]", INK)}>{site.name}</span>
                {site.address ? <span className={cn("block break-words font-saveful text-[11.5px] leading-[1.4]", MUTED)}>{site.address}</span> : null}
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                {site.active ? null : <SmPill tone="grey">{T.inactive}</SmPill>}
                <SmPill tone={site.state ? "purple" : "orange"}>{site.state ?? T.noState}</SmPill>
              </span>
            </li>
          ))}
        </ul>
      )}
    </SmSection>
  );
}

function Steps({ business }: { business: AdminBusiness }) {
  return (
    <SmSection title={T.steps}>
      <ul className="flex flex-col gap-2 pb-2">
        {business.steps
          .filter((step) => step.state !== "NOT_NEEDED")
          .map((step) => {
            const done = step.state === "DONE";
            const Icon = done ? CheckCircle2 : CircleDashed;
            return (
              <li key={step.key} className="flex items-start gap-2">
                <Icon className={cn("mt-px h-4 w-4 shrink-0", done ? "text-saveful-green" : "text-[#9A4A00]")} aria-hidden />
                <span className={cn("min-w-0 flex-1 font-saveful text-[12.5px] leading-[1.4]", INK)}>{STEPS[step.key]?.title ?? enumLabel(step.key)}</span>
                <span className={cn("shrink-0 font-saveful text-[11.5px] leading-[1.5]", done ? "text-saveful-green" : "text-[#9A4A00]")}>{sellMoreCopy.setup.chip[step.state]}</span>
              </li>
            );
          })}
      </ul>
      <InfoRows
        rows={[
          { label: T.card, value: business.card ? T.cardEnding(business.card.last4) : T.noCard },
          { label: T.terms, value: business.termsAcceptedAt ? T.termsVersion(business.termsVersion ?? "–", dayText(business.termsAcceptedAt, { year: true })) : T.notAccepted },
        ]}
      />
    </SmSection>
  );
}

/** Card or monthly invoice (R-SM-FEE-09). An invoiced seller can publish without saving a card in the portal. */
function FeePayment({ business, onDone }: { business: AdminBusiness; onDone: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const { organisationId, name } = business;
  const state = useLoad(`fee-payment|${organisationId}`, async () => {
    const [market, overrides] = await Promise.all([getSellMoreMarket(DEFAULT_MARKET), listFeeOverrides()]);
    return { market, own: overrides.find((row) => row.organisationId === organisationId) ?? null };
  });
  return (
    <SmSection title={T.fees}>
      <Loaded state={state} rows={1}>
        {({ market, own }) => {
          const invoiced = own?.terms?.invoicedMonthly ?? false;
          const from = firstDay(market);
          const day = dayText(from, { year: true });
          return (
            <div className="flex flex-col gap-2">
              <InfoRows rows={[{ label: T.paysBy, value: invoiced ? T.byInvoice : T.byCard }]} />
              {own?.nextChangeAt ? <p className={cn("font-saveful text-[12px] leading-[1.45]", MUTED)}>{T.feeChange(marketDay(own.nextChangeAt, market.timezone))}</p> : null}
              <SmButton variant="secondary" className="h-9 w-full" onClick={() => setOpen(true)}>
                {invoiced ? T.toCard : T.toInvoice}
              </SmButton>
              {open ? (
                <DecisionDialog
                  title={invoiced ? T.toCardTitle(name) : T.toInvoiceTitle(name)}
                  label={invoiced ? T.toCard : T.toInvoice}
                  body={{ invoicedMonthly: !invoiced, from }}
                  send={(reason) => saveOrgSellMoreTerms(organisationId, { invoicedMonthly: !invoiced, effectiveFrom: from, reason })}
                  onDone={() => {
                    setOpen(false);
                    onDone(invoiced ? T.toCardDone(name, day) : T.toInvoiceDone(name, day));
                    void state.reload();
                  }}
                  onClose={() => setOpen(false)}
                >
                  <p>{invoiced ? T.toCardBody(day) : T.toInvoiceBody(day)}</p>
                </DecisionDialog>
              ) : null}
            </div>
          );
        }}
      </Loaded>
    </SmSection>
  );
}

function Decision({
  business,
  onDone,
  reload,
}: {
  business: AdminBusiness;
  onDone: (next: AdminBusiness, message: string) => void;
  reload: () => void;
}) {
  const [open, setOpen] = useState<BusinessDecision | null>(null);
  const { name } = business;
  const waits = sellingWaits(business);
  const warnings = [
    ...(business.abnValid ? [] : [T.warnAbn]),
    ...business.steps.filter((step) => step.state === "TO_DO").map((step) => T.warnStep((STEPS[step.key]?.title ?? enumLabel(step.key)).toLowerCase())),
  ];
  const dialogs: Record<BusinessDecision, { title: string; body: ReactNode; label: string; tone: "green" | "danger" | "primary"; sure?: string; seen: boolean; message: string }> = {
    approve: {
      title: T.approveTitle(name),
      body: (
        <>
          <p>{T.approveBody}</p>
          {warnings.length ? (
            <SmNotice tone="warning" title={T.approveWarn}>
              <ul className="list-disc pl-4">
                {warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </SmNotice>
          ) : null}
        </>
      ),
      label: T.approve,
      tone: "green",
      seen: false,
      message: T.approved(name),
    },
    reject: { title: T.rejectTitle(name), body: T.rejectBody, label: T.reject, tone: "danger", sure: T.rejectSure, seen: true, message: T.rejected(name) },
    suspend: {
      title: T.suspendTitle(name),
      body: T.suspendBody,
      label: T.suspend,
      tone: "danger",
      sure: T.suspendSure(business.liveListings, business.openOrders),
      seen: true,
      message: T.suspended(name),
    },
    unsuspend: { title: T.unsuspendTitle(name), body: T.unsuspendBody, label: T.unsuspend, tone: "primary", seen: false, message: T.unsuspended(name) },
  };
  const dialog = open ? dialogs[open] : null;
  const any = can(business, "APPROVE") || can(business, "REJECT") || can(business, "SUSPEND") || can(business, "UNSUSPEND");
  return (
    <SmSection title={T.decision}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SmPill tone={TONE[business.status] ?? "grey"}>{labelOf(T.status, business.status)}</SmPill>
          {waits ? <SmPill tone="orange">{T.wantsToSell}</SmPill> : null}
        </div>
        {business.reviewedAt ? <p className={cn("font-saveful text-[12px] leading-[1.45]", MUTED)}>{T.reviewed(dayText(business.reviewedAt, { year: true }), business.reviewedBy || null)}</p> : null}
        {business.reason ? (
          <p className={cn("break-words rounded-[9px] bg-[#F7F5F0] px-3 py-2 font-saveful text-[12px] leading-[1.45]", INK)}>
            <span className="font-saveful-semibold">{`${T.lastReason}: `}</span>
            {business.reason}
          </p>
        ) : null}
        {any ? (
          <div className="flex flex-col gap-2">
            {can(business, "APPROVE") ? (
              <SmButton variant="green" className="h-9 w-full" onClick={() => setOpen("approve")}>
                {T.approve}
              </SmButton>
            ) : null}
            {can(business, "UNSUSPEND") ? (
              <SmButton className="h-9 w-full" onClick={() => setOpen("unsuspend")}>
                {T.unsuspend}
              </SmButton>
            ) : null}
            {can(business, "REJECT") ? (
              <SmButton variant="secondary" className="h-9 w-full" onClick={() => setOpen("reject")}>
                {T.reject}
              </SmButton>
            ) : null}
            {can(business, "SUSPEND") ? (
              <SmButton variant="dangerOutline" className="h-9 w-full" onClick={() => setOpen("suspend")}>
                {T.suspend}
              </SmButton>
            ) : null}
          </div>
        ) : (
          <p className={cn("font-saveful text-[12px] leading-[1.45]", MUTED)}>{T.noDecision}</p>
        )}
      </div>
      {dialog && open ? (
        <DecisionDialog
          title={dialog.title}
          label={dialog.label}
          tone={dialog.tone}
          sure={dialog.sure}
          seen={dialog.seen}
          send={(reason) => decideSellMoreBusiness(business.organisationId, open, { reason })}
          onDone={(next) => {
            setOpen(null);
            onDone(next, dialog.message);
          }}
          onStale={reload}
          onClose={() => setOpen(null)}
        >
          {dialog.body}
        </DecisionDialog>
      ) : null}
    </SmSection>
  );
}
