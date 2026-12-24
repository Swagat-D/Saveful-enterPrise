"use client";

/**
 * B24 Customer issues in the browser (PF2 task 4; CONTRACT B.6). Copy from B24-Customer-Issues.html; strings
 * with no design come from lib/savers/copy.ts. Actions by status: OPEN → reply; AWAITING_BUSINESS → accept the
 * proposed refund (confirm) or reply; AWAITING_ADMIN → "Waiting for Saveful"; RESOLVED → read only.
 * The refund figure is shown as the API sends it (no percentage: that needs the order total, which isn't sent).
 */
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { UnderlineTabs } from "@/components/business/kit";
import { SaversNav } from "@/components/savers/SaversNav";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import {
  ConfirmDialog,
  SaversError,
  SaversLoading,
  SaversNotice,
  SaversPage,
  SaversSection,
  StatusPill,
  inputClass,
  useLoadEffect,
} from "@/components/savers/ui";
import { saversCopy } from "@/lib/savers/copy";
import { getSaversError, isWriteRefused, saversErrorCopy, saversErrorMessage } from "@/lib/savers/errors";
import { acceptIssueRefund, createIdempotencyKey, listIssues, replyToIssue } from "@/lib/saversApi";
import { formatInZone, formatMoney } from "@/lib/saversFormat";
import type { IssueStatusFilter, Paginated, SaversIssue } from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

/** Design text (B24). */
export const B24 = {
  title: "Customer issues",
  intro: "Saveful support handles each issue. Reply here; customer contact details stay private.",
  open: (n: number) => `Open (${n})`,
  resolved: "Resolved",
  needsReply: "Needs your reply",
  reported: (date: string) => `Reported ${date}`,
  yourReply: "Your reply",
  optional: "(optional)",
  accept: "Accept refund",
  send: "Send reply",
  fee: "If the refund is because of the food supplied, the processing fee is charged to your business.",
  recentlyResolved: "Recently resolved",
};

const PAGE_SIZE = 20;
/** Resolved issues shown under the open ones (B24). */
const RECENT_RESOLVED = 3;
// Dates show in the browser's zone: issues carry no site timezone.
const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export function IssuesScreen() {
  const ws = useSaversWorkspace();
  const siteId = ws.currentSite?.siteId;
  const [tab, setTab] = useState<IssueStatusFilter>("OPEN");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<SaversIssue> | null>(null);
  const [openTotal, setOpenTotal] = useState<number | null>(null);
  const [recent, setRecent] = useState<SaversIssue[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [forbidden, setForbidden] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  const load = useCallback(async () => {
    if (siteId == null) return;
    setData(null);
    setError(null);
    try {
      const res = await listIssues({ status: tab, siteId, page, pageSize: PAGE_SIZE });
      setData(res);
      if (tab === "OPEN") setOpenTotal(res.pagination.total);
      else {
        const open = await listIssues({ status: "OPEN", siteId, page: 1, pageSize: 1 });
        setOpenTotal(open.pagination.total);
      }
    } catch (err) {
      if (getSaversError(err).status === 403) setForbidden(true);
      else setError(err);
    }
  }, [siteId, tab, page]);

  useLoadEffect(load);

  const loadRecent = useCallback(async () => {
    if (siteId == null) return;
    setRecent([]);
    // Extra to the open issues: if it fails, the list above still works and reports its own errors.
    const res = await listIssues({ status: "RESOLVED", siteId, page: 1, pageSize: RECENT_RESOLVED }).catch(() => null);
    setRecent((res?.rows ?? []).filter((issue) => issue.status === "RESOLVED"));
  }, [siteId]);
  useLoadEffect(loadRecent);

  const replace = (issue: SaversIssue) =>
    setData((prev) => (prev ? { ...prev, rows: prev.rows.map((r) => (r.id === issue.id ? issue : r)) } : prev));

  const onFail = (e: unknown) => {
    if (isWriteRefused(e)) {
      ws.setReadOnly(true);
      setNotice({ tone: "danger", text: saversCopy.activation.readOnly });
      return;
    }
    const err = getSaversError(e);
    if (err.code === "SAVERS_ISSUE_NOT_ACTIONABLE") void load();
    setNotice({ tone: "danger", text: err.code ? saversErrorCopy(err.code, err.details) : saversErrorMessage(e) });
  };

  return (
    <SaversPage title={B24.title} subtitle={B24.intro}>
      <SaversNav />
      {forbidden ? (
        <SaversNotice tone="info" title={saversCopy.issues.notAllowed} />
      ) : (
        <>
          <UnderlineTabs<IssueStatusFilter>
            label={B24.title}
            tabs={[
              { key: "OPEN", label: B24.open(openTotal ?? 0) },
              { key: "RESOLVED", label: B24.resolved },
            ]}
            value={tab}
            onChange={(k) => {
              setTab(k);
              setPage(1);
              setNotice(null);
            }}
          />
          {notice ? <SaversNotice tone={notice.tone} title={notice.text} /> : null}
          {error ? (
            <SaversError message={saversErrorMessage(error)} onRetry={() => void load()} />
          ) : !data ? (
            <SaversLoading rows={3} />
          ) : data.rows.length === 0 ? (
            <SaversNotice tone="info" title={tab === "OPEN" ? saversCopy.issues.noneOpen : saversCopy.issues.noneResolved} />
          ) : tab === "OPEN" ? (
            <div className="flex flex-col gap-4">
              {data.rows.map((issue) => (
                <IssueCard
                  key={issue.id}
                  issue={issue}
                  readOnly={ws.readOnly}
                  onUpdated={(next, text) => {
                    replace(next);
                    setNotice({ tone: "success", text });
                  }}
                  onFail={onFail}
                />
              ))}
            </div>
          ) : (
            <ResolvedIssues issues={data.rows} />
          )}
          {data && data.pagination.totalPages > 1 ? (
            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                ‹
              </Button>
              <span className="font-saveful text-sm text-[#4F4E4A]">
                {page} / {data.pagination.totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage(page + 1)}
              >
                ›
              </Button>
            </div>
          ) : null}
          {tab === "OPEN" && data && recent.length > 0 ? <ResolvedIssues issues={recent} /> : null}
        </>
      )}
    </SaversPage>
  );
}

function ResolvedIssues({ issues }: { issues: SaversIssue[] }) {
  return (
    <SaversSection title={B24.recentlyResolved} flush>
      <ul className="divide-y divide-[#EFEDE7]">
        {issues.map((issue) => (
          <li key={issue.id} className="flex items-center gap-3 px-5 py-3.5">
            <span className="font-saveful-bold text-sm text-savers-blue">{issue.orderShortRef}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-saveful-semibold text-[15px] text-[#1A1A1B]">
                {saversCopy.issues.reasons[issue.reason] ?? issue.reason}
              </span>
              <span className="block font-saveful text-sm text-[#6B6A65]">
                {B24.reported(formatInZone(issue.reportedAt, localZone(), "date"))}
              </span>
            </span>
            <StatusPill tone="done">{B24.resolved}</StatusPill>
          </li>
        ))}
      </ul>
    </SaversSection>
  );
}

function IssueCard({
  issue,
  readOnly,
  onUpdated,
  onFail,
}: {
  issue: SaversIssue;
  readOnly: boolean;
  onUpdated: (issue: SaversIssue, text: string) => void;
  onFail: (e: unknown) => void;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<"reply" | "accept" | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [acceptKey] = useState(createIdempotencyKey);
  const canReply = !readOnly && (issue.status === "OPEN" || issue.status === "AWAITING_BUSINESS");
  const canAccept = !readOnly && issue.status === "AWAITING_BUSINESS" && issue.proposedRefundMinor !== null;
  const waiting = issue.status === "AWAITING_ADMIN";

  const reply = async () => {
    if (!message.trim() || busy) return;
    setBusy("reply");
    try {
      onUpdated(await replyToIssue(issue.id, { message: message.trim() }), saversCopy.issues.replied);
      setMessage("");
    } catch (e) {
      onFail(e);
    } finally {
      setBusy(null);
    }
  };

  const accept = async () => {
    if (busy) return;
    setBusy("accept");
    try {
      onUpdated(await acceptIssueRefund(issue.id, acceptKey), saversCopy.issues.accepted);
      setConfirmOpen(false);
    } catch (e) {
      setConfirmOpen(false);
      onFail(e);
    } finally {
      setBusy(null);
    }
  };

  const items = issue.lines.map((l) => `${l.name} × ${l.quantity}`).join(", ");
  const replyId = `issue-reply-${issue.id}`;

  return (
    <SaversSection>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusPill tone={waiting ? "todo" : "verify"}>{waiting ? saversCopy.issues.waiting : B24.needsReply}</StatusPill>
          <span className="font-saveful text-sm text-[#6B6A65]">
            {B24.reported(formatInZone(issue.reportedAt, localZone(), "date"))}
          </span>
        </div>
        <div>
          <p className="font-saveful-semibold text-[15px] text-[#1A1A1B]">
            <span className="text-savers-blue">{issue.orderShortRef}</span> {items}
          </p>
          <p className="font-saveful-bold text-base text-[#1A1A1B]">{saversCopy.issues.reasons[issue.reason] ?? issue.reason}</p>
          {issue.details ? <p className="mt-1 font-saveful text-sm text-[#4F4E4A]">“{issue.details}”</p> : null}
        </div>
        {issue.photoUrls.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {issue.photoUrls.map((url, i) => (
              <a key={url} href={url} target="_blank" rel="noreferrer" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element -- signed photo URLs from svforb */}
                <img src={url} alt={saversCopy.issues.photo(i + 1)} className="h-20 w-20 rounded-xl object-cover" />
              </a>
            ))}
          </div>
        ) : null}
        {issue.proposedRefundMinor !== null ? (
          <SaversNotice
            tone="warning"
            title={saversCopy.issues.suggested(formatMoney(issue.proposedRefundMinor, issue.currency))}
          />
        ) : null}
        {issue.businessReply ? (
          <div className="rounded-xl bg-[#FAF9F6] p-3">
            <p className="font-saveful-semibold text-xs uppercase tracking-wide text-[#6B6A65]">{saversCopy.issues.yourReplyLabel}</p>
            <p className="font-saveful text-sm text-[#1A1A1B]">{issue.businessReply}</p>
          </div>
        ) : null}
        {canReply ? (
          <div className="flex flex-col gap-2">
            <label htmlFor={replyId} className="font-saveful-semibold text-sm text-[#1A1A1B]">
              {B24.yourReply} <span className="font-saveful text-[#6B6A65]">{B24.optional}</span>
            </label>
            <textarea
              id={replyId}
              className={cn(inputClass, "min-h-20")}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              {canAccept ? (
                <Button type="button" disabled={busy !== null} onClick={() => setConfirmOpen(true)}>
                  {B24.accept}
                </Button>
              ) : null}
              <Button type="button" variant="secondary" disabled={busy !== null || !message.trim()} onClick={() => void reply()}>
                {B24.send}
              </Button>
            </div>
            {canAccept ? <p className="font-saveful text-xs text-[#6B6A65]">{B24.fee}</p> : null}
          </div>
        ) : null}
      </div>
      <ConfirmDialog
        open={confirmOpen}
        title={saversCopy.issues.acceptTitle}
        body={
          <>
            <p>{saversCopy.issues.acceptBody}</p>
            <p className="mt-2 text-xs text-[#6B6A65]">{B24.fee}</p>
          </>
        }
        confirmLabel={saversCopy.issues.acceptConfirm}
        busy={busy === "accept"}
        onConfirm={() => void accept()}
        onClose={() => setConfirmOpen(false)}
      />
    </SaversSection>
  );
}
