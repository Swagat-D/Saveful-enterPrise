"use client";

/** Listings on the marketplace, with "Remove", and the savings that buyers say look wrong, with "Hide" and "Keep". */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Flag, Tag } from "lucide-react";
import { DashCell, DashTable, INK, MUTED } from "@/components/savers/dashboard/kit";
import { AdminPage, DecisionDialog, ListTools, toolSelect, useAdminQuery } from "@/components/sell-more/admin/adminKit";
import {
  focusRing,
  InfoRows,
  Loaded,
  Pager,
  SmButton,
  SmCheckbox,
  SmEmpty,
  SmNotice,
  SmPill,
  SmSection,
  SmSelect,
  SubTabs,
  useDone,
  type SmTone,
} from "@/components/sell-more/kit";
import { listingTone } from "@/components/sell-more/sell/ListingsScreen";
import { SearchField } from "@/components/sell-more/sell/parts";
import { useLoad } from "@/components/sell-more/useLoad";
import { can } from "@/lib/sell-more/actions";
import { adminHref, recallHref } from "@/lib/sell-more/admin";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { dayText, PER_FORMAT, priceText } from "@/lib/sell-more/format";
import { listSavingFlags, listSellMoreAdminListings, removeSellMoreListing, resolveSavingFlag } from "@/lib/sellMoreApi";
import type { AdminListing, FlagStatus, SavingFlag } from "@/lib/sellMoreTypes";
import { percent } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.admin.listings;

export function ListingsTab() {
  const query = useAdminQuery("listings");
  const view = query.get("view") === "flags" ? "flags" : "listings";
  const tabs = (
    <SubTabs
      label={T.view}
      tabs={[
        { key: "listings", label: T.listings },
        { key: "flags", label: T.flags },
      ]}
      value={view}
      onChange={(next) => query.set({ view: next === "flags" ? "flags" : null, status: null, q: null, hidden: null })}
    />
  );
  return (
    <AdminPage section="listings">
      {view === "flags" ? <Flags tabs={tabs} /> : <Listings tabs={tabs} />}
    </AdminPage>
  );
}

/** `tabs` switches between the two lists; it stands in the same bar as the list's own filters. */
function Listings({ tabs }: { tabs: ReactNode }) {
  const query = useAdminQuery("listings");
  const { q, page } = query;
  const asked = query.get("status") ?? "";
  const status = asked in T.status ? asked : "";
  const hidden = query.get("hidden") === "1";
  const state = useLoad(
    `admin-listings|${status}|${hidden}|${q}|${page}`,
    () => listSellMoreAdminListings({ page, ...(q ? { q } : {}), ...(status ? { status } : {}), ...(hidden ? { savingHidden: true } : {}) }),
    { keepPrevious: true },
  );
  const [target, setTarget] = useState<AdminListing | null>(null);
  const [done, setDone] = useDone(9000);
  const filtered = Boolean(q || status || hidden);
  return (
    <>
      <ListTools>
        {tabs}
        <SearchField className="basis-[240px]" value={q} label={T.search} onSearch={(next) => query.set({ q: next })} />
        <SmSelect aria-label={T.statusLabel} value={status} onChange={(event) => query.set({ status: event.target.value })} className={toolSelect}>
          <option value="">{T.allStatuses}</option>
          {Object.entries(T.status).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </SmSelect>
        <SmCheckbox checked={hidden} onChange={(next) => query.set({ hidden: next ? 1 : null })} className="px-1">
          {T.hiddenOnly}
        </SmCheckbox>
      </ListTools>
      {done ? <SmNotice tone="success" title={done} /> : null}
      <Loaded state={state} rows={6}>
        {(data) =>
          data.rows.length === 0 ? (
            <SmEmpty
              icon={<Tag className="h-5 w-5" />}
              title={T.emptyTitle}
              action={
                filtered ? (
                  <SmButton variant="outline" onClick={() => query.set({ q: null, status: null, hidden: null })}>
                    {T.clear}
                  </SmButton>
                ) : null
              }
            >
              {filtered ? T.emptyBody : null}
            </SmEmpty>
          ) : (
            <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", state.loading && "opacity-60")}>
              <SmSection title={T.listings}>
                <DashTable
                  testId="admin-listings"
                  minWidth={920}
                  columns={[
                    { label: T.listing, width: "22%" },
                    { label: T.seller, width: "16%" },
                    { label: T.available, width: "17%", right: true },
                    { label: T.saving, width: "10%", right: true },
                    { label: T.statusLabel, width: "11%" },
                    { label: T.ends, width: "8%" },
                    { label: T.actions, width: "16%", right: true, hideLabel: true },
                  ]}
                >
                  {data.rows.map((row) => (
                    <tr key={row.id} className="hover:bg-[#FAF9F6]">
                      <DashCell lead>
                        <span title={row.title}>{row.title}</span>
                        <span className={cn("block truncate font-saveful text-[10.5px]", MUTED)}>{T.batch(row.batchNumber)}</span>
                      </DashCell>
                      <DashCell>
                        <Link href={adminHref("businesses", { business: row.organisationId })} title={row.sellerName} className={cn("rounded-[4px] hover:underline", focusRing)}>
                          {row.sellerName}
                        </Link>
                        {row.nameHidden ? <span className={cn("block truncate text-[10.5px]", MUTED)}>{T.nameHidden}</span> : null}
                      </DashCell>
                      <DashCell right>{row.available.label}</DashCell>
                      <DashCell right>
                        <SavingCell row={row} />
                      </DashCell>
                      <DashCell>
                        <SmPill tone={listingTone(row.status)}>{row.statusLabel}</SmPill>
                      </DashCell>
                      <DashCell>{dayText(row.endsAt)}</DashCell>
                      <DashCell right>
                        <span className="inline-flex gap-1.5">
                          <Link
                            href={recallHref(row)}
                            aria-label={T.recallOf(row.title)}
                            className={cn("inline-flex h-7 items-center rounded-[7px] px-1.5 font-saveful-semibold text-[11.5px] text-[#5E5966] hover:underline", focusRing)}
                          >
                            {T.recall}
                          </Link>
                          {can(row, "REMOVE") ? (
                            <SmButton small variant="dangerOutline" aria-label={T.removeOf(row.title)} onClick={() => setTarget(row)}>
                              {T.remove}
                            </SmButton>
                          ) : null}
                        </span>
                      </DashCell>
                    </tr>
                  ))}
                </DashTable>
              </SmSection>
              <Pager pagination={data.pagination} onPage={(next) => query.set({ page: next })} />
            </div>
          )
        }
      </Loaded>
      {target ? (
        <DecisionDialog
          title={T.removeTitle}
          label={T.remove}
          tone="danger"
          seen
          sure={T.removeSure(target.title, target.sellerName)}
          send={(reason) => removeSellMoreListing(target.id, { reason })}
          onDone={() => {
            setTarget(null);
            setDone(T.removed);
            void state.reload();
          }}
          onStale={() => void state.reload()}
          onClose={() => setTarget(null)}
        >
          <p className={cn("font-saveful-semibold", INK)}>{`${target.title} · ${T.batch(target.batchNumber)}`}</p>
          <p>{T.removeBody}</p>
        </DecisionDialog>
      ) : null}
    </>
  );
}

function SavingCell({ row }: { row: AdminListing }) {
  const flags =
    row.flags > 0 ? (
      <Link href={adminHref("listings", { view: "flags" })} className={cn("rounded-[6px]", focusRing)}>
        <SmPill tone="orange">{T.openFlags(row.flags)}</SmPill>
      </Link>
    ) : null;
  return (
    <span className="inline-flex items-center justify-end gap-1.5">
      <span className={row.savingHidden ? "text-[#77727A] line-through" : undefined}>{row.savingPercent === null ? "–" : percent(row.savingPercent)}</span>
      {row.savingHidden ? <SmPill tone="grey">{T.savingHidden}</SmPill> : null}
      {flags}
    </span>
  );
}

const FLAG_TABS: FlagStatus[] = ["OPEN", "HIDDEN", "KEPT"];
const FLAG_TONE: Record<FlagStatus, SmTone> = { OPEN: "orange", HIDDEN: "red", KEPT: "green" };

function Flags({ tabs }: { tabs: ReactNode }) {
  const query = useAdminQuery("listings");
  const asked = query.get("status") as FlagStatus | null;
  const status: FlagStatus = asked && FLAG_TABS.includes(asked) ? asked : "OPEN";
  const { page } = query;
  const state = useLoad(`flags|${status}|${page}`, () => listSavingFlags({ status, page }), { keepPrevious: true });
  const [target, setTarget] = useState<{ flag: SavingFlag; decision: "HIDE" | "KEEP" } | null>(null);
  const [done, setDone] = useDone(9000);
  const hide = target?.decision === "HIDE";
  return (
    <>
      <ListTools>
        {tabs}
        <div className="ml-auto flex items-center gap-2">
          <span className={cn("font-saveful text-xs", MUTED)} aria-hidden>
            {T.statusLabel}
          </span>
          <SmSelect
            aria-label={T.statusLabel}
            value={status}
            onChange={(event) => query.set({ status: event.target.value === "OPEN" ? null : event.target.value })}
            className={toolSelect}
          >
            {FLAG_TABS.map((key) => (
              <option key={key} value={key}>
                {T.flagStatus[key]}
              </option>
            ))}
          </SmSelect>
        </div>
      </ListTools>
      {done ? <SmNotice tone="success" title={done} /> : null}
      <Loaded state={state} rows={4}>
        {(data) =>
          data.rows.length === 0 ? (
            <SmEmpty icon={<Flag className="h-5 w-5" />} title={T.flagEmptyTitle}>
              {T.flagEmptyBody}
            </SmEmpty>
          ) : (
            <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", state.loading && "opacity-60")}>
              <div className="grid gap-3 lg:grid-cols-2">
                {data.rows.map((flag) => (
                  <FlagCard key={flag.id} flag={flag} onDecide={(decision) => setTarget({ flag, decision })} />
                ))}
              </div>
              <Pager pagination={data.pagination} onPage={(next) => query.set({ page: next })} />
            </div>
          )
        }
      </Loaded>
      {target ? (
        <DecisionDialog
          title={hide ? T.hideTitle : T.keepTitle}
          label={hide ? T.hide : T.keep}
          tone={hide ? "danger" : "primary"}
          sure={hide ? T.hideSure(target.flag.title) : undefined}
          send={(reason) => resolveSavingFlag(target.flag.id, { decision: target.decision, reason })}
          onDone={() => {
            setTarget(null);
            setDone(hide ? T.hidden : T.kept);
            void state.reload();
          }}
          onStale={() => void state.reload()}
          onClose={() => setTarget(null)}
        >
          <p className={cn("font-saveful-semibold", INK)}>{target.flag.title}</p>
          <p>{hide ? T.hideBody : T.keepBody}</p>
        </DecisionDialog>
      ) : null}
    </>
  );
}

function FlagCard({ flag, onDecide }: { flag: SavingFlag; onDecide: (decision: "HIDE" | "KEEP") => void }) {
  const each = flag.format ? ` ${PER_FORMAT[flag.format]}` : "";
  const amount = (minor: number | null) => (minor === null ? "–" : `${priceText(minor, flag.currency)}${each}`);
  return (
    <SmSection title={flag.title} action={<SmPill tone={FLAG_TONE[flag.status] ?? "grey"}>{T.flagStatus[flag.status] ?? flag.status}</SmPill>}>
      <p className={cn("font-saveful text-[12px] leading-[1.45]", MUTED)}>{T.flaggedBy(flag.flaggedBy ?? flag.buyerName ?? T.unknownBuyer, dayText(flag.createdAt, { year: true }))}</p>
      <p className={cn("mt-1.5 whitespace-pre-wrap break-words rounded-[9px] bg-[#F7F5F0] px-3 py-2 font-saveful text-[12.5px] leading-[1.45]", flag.note ? INK : MUTED)}>
        {flag.note || T.noNote}
      </p>
      <div className="mt-1.5">
        <InfoRows
          rows={[
            {
              label: T.seller,
              value: (
                <Link href={adminHref("businesses", { business: flag.sellerOrganisationId })} className={cn("rounded-[4px] text-saveful-green hover:underline", focusRing)}>
                  {flag.sellerName ?? "–"}
                </Link>
              ),
            },
            { label: T.savingShown, value: flag.savingPercent === null ? "–" : percent(flag.savingPercent) },
            { label: T.price, value: amount(flag.priceMinor) },
            { label: T.compared, value: [amount(flag.comparisonMinor), flag.comparisonType ? T.comparison[flag.comparisonType] : null].filter(Boolean).join(", ") },
            flag.resolveReason ? { label: T.decided, value: flag.resolveReason } : null,
          ]}
        />
      </div>
      {can(flag, "HIDE") || can(flag, "KEEP") ? (
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {can(flag, "KEEP") ? (
            <SmButton small variant="secondary" onClick={() => onDecide("KEEP")}>
              {T.keep}
            </SmButton>
          ) : null}
          {can(flag, "HIDE") ? (
            <SmButton small variant="dangerOutline" onClick={() => onDecide("HIDE")}>
              {T.hide}
            </SmButton>
          ) : null}
        </div>
      ) : null}
    </SmSection>
  );
}
