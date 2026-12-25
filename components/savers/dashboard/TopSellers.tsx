"use client";

/**
 * Top sellers (D01), on Overview and Listings: bags and items in one table, each marked with its type. "Bags & items"
 * is one request (`kind=ALL`, SG1); a server from before SG1 is asked once per kind instead.
 */
import { useCallback } from "react";
import { getSaversError } from "@/lib/savers/errors";
import { getTopSellers } from "@/lib/saversApi";
import type { InsightsQuery } from "@/lib/saversTypes";
import { mergeTopSellers, rowsWithKind, topSellerKinds, topSellersQuery, type TopSellerRow } from "@/lib/savers/dashboard";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { saversCopy } from "@/lib/savers/copy";
import { formatMoneyShort, percent } from "@/lib/saversFormat";
import { DashCell, DashSection, DashTable, KindPill, SectionLink } from "@/components/savers/dashboard/kit";
import { EmptyState, Panel, count, useDashboardData } from "@/components/savers/dashboard/shared";

async function loadTopSellers(query: InsightsQuery): Promise<TopSellerRow[]> {
  const kinds = topSellerKinds(query.kind);
  if (kinds.length > 1) {
    try {
      const marked = rowsWithKind((await getTopSellers({ ...query, kind: "ALL" })).rows);
      if (marked) return marked;
    } catch (err) {
      // 400 = a server that doesn't know `ALL`. Anything else is a real failure.
      if (getSaversError(err).status !== 400) throw err;
    }
  }
  return mergeTopSellers(
    await Promise.all(kinds.map(async (kind) => ({ kind, rows: (await getTopSellers(topSellersQuery(query, kind))).rows }))),
  );
}

export function TopSellersSection({
  query,
  queryKey,
  currency,
  limit,
  viewHref,
}: {
  query: InsightsQuery;
  queryKey: string;
  currency: string;
  /** Overview shows the first few and links to the Listings tab for the rest. */
  limit?: number;
  viewHref?: string;
}) {
  const copy = DASHBOARD_COPY.overview;
  const top = useDashboardData(queryKey, useCallback(() => loadTopSellers(query), [query]));
  return (
    <DashSection title={copy.topSellers} action={viewHref ? <SectionLink href={viewHref}>{copy.view}</SectionLink> : undefined}>
      <Panel state={top}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState>{saversCopy.insights.noRows}</EmptyState>
          ) : (
            <DashTable
              testId="top-sellers-table"
              minWidth={460}
              columns={[
                { label: copy.item, width: "36%" },
                { label: copy.type, width: "14%", right: true },
                { label: copy.sold, width: "14%", right: true },
                { label: copy.sales, width: "18%", right: true },
                { label: copy.sellThrough, width: "18%", right: true },
              ]}
            >
              {rows.slice(0, limit).map((row) => (
                <tr key={`${row.kind}-${row.rank}-${row.name}`}>
                  <DashCell lead>{row.name}</DashCell>
                  <DashCell right>
                    <KindPill kind={row.kind}>{copy.kinds[row.kind]}</KindPill>
                  </DashCell>
                  <DashCell right>{count(row.sold)}</DashCell>
                  <DashCell right>{formatMoneyShort(row.salesMinor, currency)}</DashCell>
                  <DashCell right>{percent(row.soldPct)}</DashCell>
                </tr>
              ))}
            </DashTable>
          )
        }
      </Panel>
    </DashSection>
  );
}
