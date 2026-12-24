"use client";

/** PF4 Listings: search every business's listings and remove one with a reason (CONTRACT §E PB2). */
import { useCallback, useState } from "react";
import { FilterSelect, TablePager, type PageSize } from "@/components/admin/AdminChrome";
import { DeskSection } from "@/components/savers/deskKit";
import { Checkbox, SaversError, SaversNotice, useFlash, useLoadEffect } from "@/components/savers/ui";
import { ADMIN_COMMON, ADMIN_LISTINGS as C } from "@/components/savers/admin/copy";
import {
  AdminTable,
  EmptyRow,
  ReasonDialog,
  Td,
  adminDateTime,
  adminErrorMessage,
  humanise,
  rowButton,
  searchInputClass,
} from "@/components/savers/admin/shared";
import { listAdminListings, removeAdminListing } from "@/lib/saversApi";
import { formatMoney } from "@/lib/saversFormat";
import type { AdminListingRow, ListingStatus, Paginated } from "@/lib/saversTypes";

const STATUSES: ListingStatus[] = ["DRAFT", "SCHEDULED", "LIVE", "PAUSED", "SOLD_OUT", "ENDED", "WITHDRAWN", "REMOVED"];
const FINISHED = new Set<ListingStatus>(["ENDED", "WITHDRAWN", "REMOVED"]);

export function ListingsTab() {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<ListingStatus | "">("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(25);
  const [data, setData] = useState<Paginated<AdminListingRow> | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [target, setTarget] = useState<AdminListingRow | null>(null);
  const [flash, setFlash] = useFlash();

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await listAdminListings({ q: q || undefined, status: status || undefined, page, pageSize }));
    } catch (err) {
      setError(err);
    }
  }, [q, status, page, pageSize]);
  useLoadEffect(load);

  const replace = (row: AdminListingRow) =>
    setData((prev) => (prev ? { ...prev, rows: prev.rows.map((r) => (r.id === row.id ? row : r)) } : prev));

  return (
    <div className="space-y-3">
      {flash ? <SaversNotice tone="success" title={flash} /> : null}
      <form
        className="grid gap-3 sm:grid-cols-[1fr_220px_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setQ(search.trim());
        }}
      >
        <label className="block">
          <span className="mb-1.5 block font-saveful text-[11px] uppercase tracking-[0.12em] text-gray-500">{ADMIN_COMMON.search}</span>
          <input
            type="search"
            className={searchInputClass}
            placeholder={C.searchPlaceholder}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <FilterSelect
          label={ADMIN_COMMON.status}
          value={status}
          onChange={(value) => {
            setPage(1);
            setStatus(value as ListingStatus | "");
          }}
          options={[{ id: "", name: ADMIN_COMMON.allStatuses }, ...STATUSES.map((key) => ({ id: key, name: humanise(key) }))]}
        />
        <button type="submit" className={rowButton()}>
          {ADMIN_COMMON.search}
        </button>
      </form>
      {error ? (
        <SaversError message={adminErrorMessage(error)} onRetry={load} />
      ) : (
        <DeskSection title={C.section}>
          <AdminTable
            label={C.section}
            head={[C.colListing, C.colBusiness, C.colSite, C.colStatus, C.colWindow, C.colSold, C.colRemaining, C.colPrice, C.colActions]}
          >
            {!data ? (
              <EmptyRow span={9}>…</EmptyRow>
            ) : data.rows.length === 0 ? (
              <EmptyRow span={9}>{ADMIN_COMMON.empty}</EmptyRow>
            ) : (
              data.rows.map((row) => (
                <tr key={row.id}>
                  <Td strong>
                    {row.name}
                    <span className="block font-saveful text-[11px] text-gray-500">{humanise(row.kind)}</span>
                  </Td>
                  <Td>{row.organisationName}</Td>
                  <Td>{row.siteName}</Td>
                  <Td>
                    {humanise(row.status)}
                    {row.pausedReason ? <span className="block text-[11px] text-gray-500">{humanise(row.pausedReason)}</span> : null}
                  </Td>
                  <Td>{adminDateTime(row.collectionStart)}</Td>
                  <Td>
                    {row.quantitySold} / {row.quantityTotal}
                  </Td>
                  <Td>{row.remaining}</Td>
                  <Td>{formatMoney(row.saverPriceMinor, row.currency)}</Td>
                  <Td>
                    <button
                      type="button"
                      className={rowButton(true)}
                      disabled={FINISHED.has(row.status)}
                      onClick={() => setTarget(row)}
                    >
                      {C.remove}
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
        <RemoveDialog
          row={target}
          onClose={() => setTarget(null)}
          onDone={(row, cancelled) => {
            replace(row);
            setTarget(null);
            setFlash(C.removed(cancelled));
          }}
        />
      ) : null}
    </div>
  );
}

function RemoveDialog({
  row,
  onClose,
  onDone,
}: {
  row: AdminListingRow;
  onClose: () => void;
  onDone: (row: AdminListingRow, cancelledOrders: number) => void;
}) {
  const [reason, setReason] = useState("");
  const [businessCaused, setBusinessCaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await removeAdminListing(row.id, { reason: reason.trim(), businessCaused });
      onDone(result.listing, result.cancelledOrders);
    } catch (err) {
      setError(adminErrorMessage(err, C.alreadyEnded));
      setBusy(false);
    }
  };

  return (
    <ReasonDialog
      title={C.removeTitle(row.name)}
      body={C.removeBody}
      submitLabel={C.remove}
      danger
      reason={reason}
      onReason={setReason}
      busy={busy}
      error={error}
      onSubmit={submit}
      onClose={onClose}
    >
      <Checkbox
        checked={businessCaused}
        onChange={setBusinessCaused}
        label={ADMIN_COMMON.businessCaused}
        hint={ADMIN_COMMON.businessCausedHint}
      />
    </ReasonDialog>
  );
}
