"use client";

/** PF4 Businesses: activation queue + suspend / unsuspend with a reason (CONTRACT §E PB2). */
import { useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";
import { TablePager, type PageSize } from "@/components/admin/AdminChrome";
import { DeskSection } from "@/components/savers/deskKit";
import { MarketFilters, MarketSearch, MarketSelect } from "@/components/savers/admin/frame";
import { SaversError, SaversNotice, useFlash, useLoadEffect } from "@/components/savers/ui";
import { ADMIN_BUSINESSES as C, ADMIN_COMMON } from "@/components/savers/admin/copy";
import {
  AdminTable,
  EmptyRow,
  LoadingRows,
  Pill,
  ReasonDialog,
  Td,
  adminDate,
  adminErrorMessage,
  right,
  rowButton,
} from "@/components/savers/admin/shared";
import { listAdminBusinesses, suspendBusiness, unsuspendBusiness } from "@/lib/saversApi";
import type { ActivationStatus, AdminBusinessRow, Paginated } from "@/lib/saversTypes";

const STATUS_KEYS = Object.keys(C.statuses) as ActivationStatus[];

function statusTone(status: ActivationStatus) {
  if (status === "ACTIVE") return "done" as const;
  if (status === "SUSPENDED") return "danger" as const;
  if (status === "PENDING_VERIFICATION") return "verify" as const;
  return "todo" as const;
}

export function BusinessesTab() {
  const params = useSearchParams();
  const [status, setStatus] = useState(() => params.get("status") ?? "");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(25);
  const [data, setData] = useState<Paginated<AdminBusinessRow> | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [target, setTarget] = useState<AdminBusinessRow | null>(null);
  const [flash, setFlash] = useFlash();

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await listAdminBusinesses({ status: status || undefined, q: q || undefined, page, pageSize }));
    } catch (err) {
      setError(err);
    }
  }, [status, q, page, pageSize]);
  useLoadEffect(load);

  const replace = (row: AdminBusinessRow) =>
    setData((prev) => (prev ? { ...prev, rows: prev.rows.map((r) => (r.orgId === row.orgId ? row : r)) } : prev));

  return (
    <div className="space-y-3">
      {flash ? <SaversNotice tone="success" title={flash} /> : null}
      <MarketFilters
        onSubmit={() => {
          setPage(1);
          setQ(search.trim());
        }}
      >
        <MarketSearch label={ADMIN_COMMON.search} placeholder={C.searchPlaceholder} value={search} onChange={setSearch} />
        <MarketSelect
          label={ADMIN_COMMON.status}
          value={status}
          onChange={(value) => {
            setPage(1);
            setStatus(value);
          }}
          options={[{ id: "", name: ADMIN_COMMON.allStatuses }, ...STATUS_KEYS.map((key) => ({ id: key, name: C.statuses[key] }))]}
        />
        <button type="submit" className={rowButton()}>
          {ADMIN_COMMON.search}
        </button>
      </MarketFilters>
      {error ? (
        <SaversError message={adminErrorMessage(error)} onRetry={load} />
      ) : (
        <DeskSection title={C.section}>
          <AdminTable
            label={C.section}
            head={[C.colBusiness, C.colStatus, C.colActivated, right(C.colSites), right(C.colLive), C.colSuspended, right(C.colActions)]}
          >
            {!data ? (
              <LoadingRows span={7} />
            ) : data.rows.length === 0 ? (
              <EmptyRow span={7}>{ADMIN_COMMON.empty}</EmptyRow>
            ) : (
              data.rows.map((row) => (
                <tr key={row.orgId}>
                  <Td strong>{row.name}</Td>
                  <Td>
                    <Pill tone={statusTone(row.status)}>{C.statuses[row.status] ?? row.status}</Pill>
                  </Td>
                  <Td>{adminDate(row.activatedAt)}</Td>
                  <Td right>{row.sites}</Td>
                  <Td right>{row.liveListings}</Td>
                  <Td>{row.suspendedAt ? `${adminDate(row.suspendedAt)} · ${row.suspendedReason ?? ""}` : "–"}</Td>
                  <Td right>
                    <button
                      type="button"
                      className={rowButton(row.status !== "SUSPENDED")}
                      onClick={() => setTarget(row)}
                    >
                      {row.status === "SUSPENDED" ? C.unsuspend : C.suspend}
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
              noun={C.noun}
              onPage={setPage}
              onPageSize={(size) => {
                setPage(1);
                setPageSize(size);
              }}
            />
          ) : null}
        </DeskSection>
      )}
      {target ? (
        <SuspendDialog
          row={target}
          onClose={() => setTarget(null)}
          onDone={(row, message) => {
            replace(row);
            setTarget(null);
            setFlash(message);
          }}
        />
      ) : null}
    </div>
  );
}

function SuspendDialog({
  row,
  onClose,
  onDone,
}: {
  row: AdminBusinessRow;
  onClose: () => void;
  onDone: (row: AdminBusinessRow, message: string) => void;
}) {
  const unsuspend = row.status === "SUSPENDED";
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const body = { reason: reason.trim() };
      const result = unsuspend ? await unsuspendBusiness(row.orgId, body) : await suspendBusiness(row.orgId, body);
      const { listingsChanged, ...next } = result;
      onDone(next, unsuspend ? C.unsuspended(listingsChanged) : C.suspended(listingsChanged));
    } catch (err) {
      setError(adminErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <ReasonDialog
      title={unsuspend ? C.unsuspendTitle(row.name) : C.suspendTitle(row.name)}
      body={unsuspend ? C.unsuspendBody : C.suspendBody}
      submitLabel={unsuspend ? C.unsuspend : C.suspend}
      danger={!unsuspend}
      reason={reason}
      onReason={setReason}
      busy={busy}
      error={error}
      onSubmit={submit}
      onClose={onClose}
    />
  );
}
