"use client";

/**
 * PF4 Refunds & issues: customer issue triage (propose, resolve), consumer flag review and "Issue a recall"
 * (CONTRACT §E PB2, S11c). Flags show `consumerRef` only; nothing else about the consumer.
 */
import { useCallback, useState } from "react";
import { TablePager, type PageSize } from "@/components/admin/AdminChrome";
import { DeskSection } from "@/components/savers/deskKit";
import { MarketSelect } from "@/components/savers/admin/frame";
import { Checkbox, Field, SaversError, SaversNotice, inputClass, useFlash, useLoadEffect } from "@/components/savers/ui";
import { ADMIN_COMMON, ADMIN_ISSUES as C } from "@/components/savers/admin/copy";
import {
  AdminTable,
  EmptyRow,
  LoadingRows,
  Pill,
  ReasonDialog,
  Td,
  adminDateTime,
  adminErrorMessage,
  humanise,
  right,
  rowButton,
} from "@/components/savers/admin/shared";
import { parseMoneyInput } from "@/lib/savers/listingForm";
import {
  createAdminRecall,
  listAdminBusinesses,
  listAdminFlags,
  listAdminIssues,
  proposeIssueRefund,
  resolveIssue,
  reviewFlag,
} from "@/lib/saversApi";
import { formatMoney } from "@/lib/saversFormat";
import type {
  AdminBusinessRow,
  AdminFlagRow,
  AdminFlagStatus,
  AdminIssueRow,
  IssueStatus,
  Paginated,
  RecallResponse,
} from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

const ISSUE_STATUSES = Object.keys(C.statuses) as IssueStatus[];

function issueTone(status: IssueStatus) {
  if (status === "RESOLVED") return "done" as const;
  if (status === "AWAITING_ADMIN") return "danger" as const;
  return "verify" as const;
}

export function IssuesTab() {
  const [flash, setFlash] = useFlash();
  const [recallOpen, setRecallOpen] = useState(false);
  return (
    <div className="space-y-3">
      {flash ? <SaversNotice tone="success" title={flash} /> : null}
      <IssuesSection onFlash={setFlash} onRecall={() => setRecallOpen(true)} />
      <FlagsSection onFlash={setFlash} />
      {recallOpen ? (
        <RecallDialog
          onClose={() => setRecallOpen(false)}
          onDone={(result) => {
            setRecallOpen(false);
            setFlash(C.recalled(result.affectedOrders, result.removedListings, result.cancelledOrders));
          }}
        />
      ) : null}
    </div>
  );
}

// ─── Issues ────────────────────────────────────────────────────────────────────────────────────────

function IssuesSection({ onFlash, onRecall }: { onFlash: (message: string) => void; onRecall: () => void }) {
  const [status, setStatus] = useState<IssueStatus | "">("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(25);
  const [data, setData] = useState<Paginated<AdminIssueRow> | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [dialog, setDialog] = useState<{ kind: "propose" | "resolve"; issue: AdminIssueRow } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await listAdminIssues({ status: status || undefined, page, pageSize }));
    } catch (err) {
      setError(err);
    }
  }, [status, page, pageSize]);
  useLoadEffect(load);

  const replace = (row: AdminIssueRow) =>
    setData((prev) => (prev ? { ...prev, rows: prev.rows.map((r) => (r.id === row.id ? row : r)) } : prev));

  return (
    <DeskSection
      title={C.issues}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <MarketSelect
            small
            label={ADMIN_COMMON.status}
            value={status}
            onChange={(value) => {
              setPage(1);
              setStatus(value as IssueStatus | "");
            }}
            options={[{ id: "", name: ADMIN_COMMON.allStatuses }, ...ISSUE_STATUSES.map((key) => ({ id: key, name: C.statuses[key] }))]}
          />
          <button type="button" className={cn(rowButton(true), "h-7")} onClick={onRecall}>
            {C.recall}
          </button>
        </div>
      }
    >
      {error ? (
        <div className="p-3">
          <SaversError message={adminErrorMessage(error)} onRetry={load} />
        </div>
      ) : (
        <>
          <AdminTable
            label={C.issues}
            head={[C.colOrder, C.colBusiness, C.colReason, C.colStatus, right(C.colRefundable), right(C.colProposed), C.colReply, C.colReported, right(C.colActions)]}
          >
            {!data ? (
              <LoadingRows span={9} />
            ) : data.rows.length === 0 ? (
              <EmptyRow span={9}>{ADMIN_COMMON.empty}</EmptyRow>
            ) : (
              data.rows.map((issue) => {
                const resolved = issue.status === "RESOLVED";
                return (
                  <tr key={issue.id}>
                    <Td strong className="whitespace-nowrap">
                      {issue.orderReference}
                    </Td>
                    <Td>
                      {issue.organisationName}
                      <span className="block text-xs text-[#77727A]">{issue.siteName}</span>
                    </Td>
                    <Td>
                      {C.reasons[issue.reason] ?? issue.reason}
                      {issue.details ? <span className="block text-xs text-[#77727A]">{issue.details}</span> : null}
                      {issue.photoUrls.map((url, index) => (
                        <a
                          key={url}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="mr-2 text-xs text-savers-blue underline"
                        >
                          {C.photo(index + 1)}
                        </a>
                      ))}
                    </Td>
                    <Td className="whitespace-nowrap">
                      <Pill tone={issueTone(issue.status)}>{C.statuses[issue.status] ?? issue.status}</Pill>
                    </Td>
                    <Td right>{formatMoney(issue.refundableMinor, issue.currency)}</Td>
                    <Td right>
                      {issue.proposedRefundMinor === null ? "–" : formatMoney(issue.proposedRefundMinor, issue.currency)}
                    </Td>
                    <Td className="max-w-[220px] break-words">{issue.businessReply ?? "–"}</Td>
                    <Td className="whitespace-nowrap">{adminDateTime(issue.reportedAt)}</Td>
                    <Td right>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          className={rowButton()}
                          disabled={resolved}
                          onClick={() => setDialog({ kind: "propose", issue })}
                        >
                          {C.propose}
                        </button>
                        <button
                          type="button"
                          className={rowButton()}
                          disabled={resolved}
                          onClick={() => setDialog({ kind: "resolve", issue })}
                        >
                          {C.resolve}
                        </button>
                      </div>
                    </Td>
                  </tr>
                );
              })
            )}
          </AdminTable>
          {data ? (
            <TablePager
              page={page}
              pageSize={pageSize}
              total={data.pagination.total}
              noun={C.noun}
              onPage={setPage}
              onPageSize={(size) => {
                setPage(1);
                setPageSize(size);
              }}
            />
          ) : null}
        </>
      )}
      {dialog?.kind === "propose" ? (
        <ProposeDialog
          issue={dialog.issue}
          onClose={() => setDialog(null)}
          onDone={(row) => {
            replace(row);
            setDialog(null);
            onFlash(C.proposed);
          }}
        />
      ) : null}
      {dialog?.kind === "resolve" ? (
        <ResolveDialog
          issue={dialog.issue}
          onClose={() => setDialog(null)}
          onDone={(row) => {
            replace(row);
            setDialog(null);
            onFlash(C.resolved);
          }}
        />
      ) : null}
    </DeskSection>
  );
}

function AmountField({
  id,
  label,
  value,
  onChange,
  max,
  invalid,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  max: string;
  invalid: boolean;
}) {
  return (
    <Field label={label} htmlFor={id} hint={C.amountHint(max)} error={invalid ? C.amountInvalid : null}>
      <input id={id} inputMode="decimal" className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

function ProposeDialog({
  issue,
  onClose,
  onDone,
}: {
  issue: AdminIssueRow;
  onClose: () => void;
  onDone: (row: AdminIssueRow) => void;
}) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refundMinor = parseMoneyInput(amount);
  const ok = refundMinor !== null && refundMinor > 0;

  const submit = async () => {
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await proposeIssueRefund(issue.id, { refundMinor, reason: reason.trim() }));
    } catch (err) {
      setError(adminErrorMessage(err, C.alreadyResolved));
      setBusy(false);
    }
  };

  return (
    <ReasonDialog
      title={C.proposeTitle}
      submitLabel={C.propose}
      reason={reason}
      onReason={setReason}
      canSubmit={ok}
      busy={busy}
      error={error}
      onSubmit={submit}
      onClose={onClose}
    >
      <AmountField
        id="admin-issue-propose"
        label={C.proposeAmount}
        value={amount}
        onChange={setAmount}
        max={formatMoney(issue.refundableMinor, issue.currency)}
        invalid={Boolean(amount) && !ok}
      />
    </ReasonDialog>
  );
}

function ResolveDialog({
  issue,
  onClose,
  onDone,
}: {
  issue: AdminIssueRow;
  onClose: () => void;
  onDone: (row: AdminIssueRow) => void;
}) {
  const [resolution, setResolution] = useState<"REFUND" | "NO_REFUND">("REFUND");
  const [amount, setAmount] = useState("");
  const [businessCaused, setBusinessCaused] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refundMinor = parseMoneyInput(amount);
  const amountOk = refundMinor !== null && refundMinor > 0;
  const ok = resolution === "NO_REFUND" || amountOk;

  const submit = async () => {
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const body =
        resolution === "REFUND" && refundMinor !== null
          ? { resolution, refundMinor, businessCaused, reason: reason.trim() }
          : { resolution, businessCaused, reason: reason.trim() };
      onDone(await resolveIssue(issue.id, body));
    } catch (err) {
      setError(adminErrorMessage(err, C.alreadyResolved));
      setBusy(false);
    }
  };

  return (
    <ReasonDialog
      title={C.resolveTitle}
      submitLabel={C.resolve}
      reason={reason}
      onReason={setReason}
      canSubmit={ok}
      busy={busy}
      error={error}
      onSubmit={submit}
      onClose={onClose}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-saveful-semibold text-sm text-[#1A1A1B]">{C.resolution}</legend>
        {(["REFUND", "NO_REFUND"] as const).map((value) => (
          <label key={value} className="flex items-center gap-2 font-saveful text-sm">
            <input
              type="radio"
              name="admin-issue-resolution"
              className="accent-[#0060C7]"
              checked={resolution === value}
              onChange={() => setResolution(value)}
            />
            {value === "REFUND" ? C.resolutionRefund : C.resolutionNoRefund}
          </label>
        ))}
      </fieldset>
      {resolution === "REFUND" ? (
        <AmountField
          id="admin-issue-resolve"
          label={C.refundAmount}
          value={amount}
          onChange={setAmount}
          max={formatMoney(issue.refundableMinor, issue.currency)}
          invalid={Boolean(amount) && !amountOk}
        />
      ) : null}
      <Checkbox
        checked={businessCaused}
        onChange={setBusinessCaused}
        label={ADMIN_COMMON.businessCaused}
        hint={ADMIN_COMMON.businessCausedHint}
      />
    </ReasonDialog>
  );
}

// ─── Flags ─────────────────────────────────────────────────────────────────────────────────────────

function FlagsSection({ onFlash }: { onFlash: (message: string) => void }) {
  const [status, setStatus] = useState<AdminFlagStatus>("OPEN");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(25);
  const [data, setData] = useState<Paginated<AdminFlagRow> | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [target, setTarget] = useState<AdminFlagRow | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await listAdminFlags({ status, page, pageSize }));
    } catch (err) {
      setError(err);
    }
  }, [status, page, pageSize]);
  useLoadEffect(load);

  return (
    <DeskSection
      title={C.flags}
      action={
        <MarketSelect
          small
          label={ADMIN_COMMON.status}
          value={status}
          onChange={(value) => {
            setPage(1);
            setStatus(value as AdminFlagStatus);
          }}
          options={(["OPEN", "REVIEWED"] as const).map((key) => ({ id: key, name: C.flagStatuses[key] }))}
        />
      }
    >
      {error ? (
        <div className="p-3">
          <SaversError message={adminErrorMessage(error)} onRetry={load} />
        </div>
      ) : (
        <>
          <AdminTable
            label={C.flags}
            head={[C.colConsumer, C.colReason, right(C.colCount), C.colStatus, C.colNote, C.colCreated, right(C.colActions)]}
          >
            {!data ? (
              <LoadingRows span={7} />
            ) : data.rows.length === 0 ? (
              <EmptyRow span={7}>{ADMIN_COMMON.empty}</EmptyRow>
            ) : (
              data.rows.map((flag) => (
                <tr key={flag.id}>
                  {/* consumerRef only (SPEC §13): never any other consumer detail. */}
                  <Td strong className="font-mono">
                    {flag.consumerRef ?? ADMIN_COMMON.anonymised}
                  </Td>
                  <Td>{humanise(flag.reason)}</Td>
                  <Td right>{flag.count}</Td>
                  <Td>
                    <Pill tone={flag.status === "OPEN" ? "verify" : "done"}>{C.flagStatuses[flag.status]}</Pill>
                  </Td>
                  <Td className="max-w-[220px] break-words">{flag.note ?? "–"}</Td>
                  <Td>{adminDateTime(flag.createdAt)}</Td>
                  <Td right>
                    <button
                      type="button"
                      className={rowButton()}
                      disabled={flag.status === "REVIEWED"}
                      onClick={() => setTarget(flag)}
                    >
                      {C.review}
                    </button>
                  </Td>
                </tr>
              ))
            )}
          </AdminTable>
          {data ? (
            <TablePager
              page={page}
              pageSize={pageSize}
              total={data.pagination.total}
              noun={C.flagsNoun}
              onPage={setPage}
              onPageSize={(size) => {
                setPage(1);
                setPageSize(size);
              }}
            />
          ) : null}
        </>
      )}
      {target ? (
        <ReviewDialog
          flag={target}
          onClose={() => setTarget(null)}
          onDone={(row) => {
            setData((prev) => (prev ? { ...prev, rows: prev.rows.map((r) => (r.id === row.id ? row : r)) } : prev));
            setTarget(null);
            onFlash(C.reviewed);
          }}
        />
      ) : null}
    </DeskSection>
  );
}

function ReviewDialog({
  flag,
  onClose,
  onDone,
}: {
  flag: AdminFlagRow;
  onClose: () => void;
  onDone: (row: AdminFlagRow) => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await reviewFlag(flag.id, { note: note.trim() }));
    } catch (err) {
      setError(adminErrorMessage(err, C.alreadyReviewed));
      setBusy(false);
    }
  };

  return (
    <ReasonDialog
      title={C.reviewTitle}
      body={
        <>
          {C.reviewBody}
          <span className="mt-1 block font-mono text-xs text-gray-600">{flag.consumerRef ?? ADMIN_COMMON.anonymised}</span>
        </>
      }
      submitLabel={C.review}
      reason={note}
      onReason={setNote}
      reasonLabel={C.noteLabel}
      busy={busy}
      error={error}
      onSubmit={submit}
      onClose={onClose}
    />
  );
}

// ─── Recall ────────────────────────────────────────────────────────────────────────────────────────

function RecallDialog({ onClose, onDone }: { onClose: () => void; onDone: (result: RecallResponse) => void }) {
  const [businesses, setBusinesses] = useState<AdminBusinessRow[]>([]);
  const [organisationId, setOrganisationId] = useState("");
  const [productId, setProductId] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [instructions, setInstructions] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBusinesses = useCallback(async () => {
    try {
      const result = await listAdminBusinesses({ pageSize: 100 });
      setBusinesses(result.rows);
    } catch (err) {
      setError(adminErrorMessage(err));
    }
  }, []);
  useLoadEffect(loadBusinesses);

  const ready = Boolean(organisationId) && Boolean(batchNumber.trim()) && Boolean(instructions.trim());

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const result = await createAdminRecall({
        organisationId: Number(organisationId),
        batchNumber: batchNumber.trim(),
        ...(productId.trim() ? { productId: productId.trim() } : {}),
        reason: reason.trim(),
        instructions: instructions.trim(),
      });
      onDone(result);
    } catch (err) {
      const message = adminErrorMessage(err);
      setError(message === ADMIN_COMMON.notFound ? C.unknownOrganisation : message);
      setBusy(false);
    }
  };

  return (
    <ReasonDialog
      title={C.recallTitle}
      body={C.recallBody}
      submitLabel={C.recallSubmit}
      danger
      reason={reason}
      onReason={setReason}
      reasonLabel={C.recallReason}
      canSubmit={ready}
      busy={busy}
      error={error}
      onSubmit={submit}
      onClose={onClose}
    >
      <Field label={C.organisation} htmlFor="admin-recall-org" required>
        <select
          id="admin-recall-org"
          className={inputClass}
          value={organisationId}
          onChange={(event) => setOrganisationId(event.target.value)}
        >
          <option value="">{C.chooseOrganisation}</option>
          {businesses.map((business) => (
            <option key={business.orgId} value={business.orgId}>
              {business.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label={C.productId} optional={C.productIdOptional} htmlFor="admin-recall-product">
        <input id="admin-recall-product" className={inputClass} value={productId} onChange={(e) => setProductId(e.target.value)} />
      </Field>
      <Field label={C.batch} htmlFor="admin-recall-batch" required>
        <input id="admin-recall-batch" className={inputClass} value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} />
      </Field>
      <Field label={C.instructions} htmlFor="admin-recall-instructions" required>
        <textarea
          id="admin-recall-instructions"
          rows={3}
          className="w-full rounded-lg border border-[#DAD7CF] bg-white px-3 py-2 font-saveful text-sm outline-none focus:border-savers-blue"
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
        />
      </Field>
    </ReasonDialog>
  );
}
