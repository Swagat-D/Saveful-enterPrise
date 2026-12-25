"use client";

/** Recalls on the marketplace: every one that was sent, who still has to answer, and sending one for a business. */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Search } from "lucide-react";
import { DashCell, DashTable, INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { count } from "@/components/savers/dashboard/shared";
import { AdminPage, ListTools, useAdminQuery } from "@/components/sell-more/admin/adminKit";
import {
  focusRing,
  InfoRows,
  Loaded,
  Pager,
  SmButton,
  SmEmpty,
  SmField,
  SmInput,
  SmLink,
  SmNotice,
  SmPill,
  SmSection,
  useDone,
} from "@/components/sell-more/kit";
import { RecallForm } from "@/components/sell-more/sell/NewRecallScreen";
import { SearchField } from "@/components/sell-more/sell/parts";
import { M17B, RecallView } from "@/components/sell-more/trade/RecallsScreen";
import { useLoad } from "@/components/sell-more/useLoad";
import { adminHref } from "@/lib/sell-more/admin";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { dayText, labelOf } from "@/lib/sell-more/format";
import {
  addSellMoreAdminRecallUpdate,
  createSellMoreAdminRecall,
  getSellMoreAdminRecall,
  getSellMoreBusiness,
  listSellMoreAdminRecalls,
  listSellMoreBusinesses,
  previewSellMoreAdminRecall,
} from "@/lib/sellMoreApi";
import type { AdminRecall } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.admin.recalls;
const R = sellMoreCopy.recalls;

export function RecallsTab() {
  const query = useAdminQuery("recalls");
  const id = query.get("recall");
  if (id) return <Recall id={id} />;
  return query.get("new") ? <NewRecall /> : <Recalls />;
}

function Recalls() {
  const query = useAdminQuery("recalls");
  const { q, page } = query;
  const state = useLoad(`admin-recalls|${q}|${page}`, () => listSellMoreAdminRecalls({ page, ...(q ? { q } : {}) }), { keepPrevious: true });
  return (
    <AdminPage
      section="recalls"
      actions={
        <SmLink variant="dangerOutline" icon={<AlertTriangle className="h-3.5 w-3.5" aria-hidden />} href={adminHref("recalls", { new: 1 })}>
          {T.newTitle}
        </SmLink>
      }
    >
      <ListTools>
        <SearchField className="basis-[260px]" value={q} label={T.search} onSearch={(next) => query.set({ q: next })} />
      </ListTools>
      <Loaded state={state} rows={6}>
        {(data) =>
          data.rows.length === 0 ? (
            <SmEmpty
              icon={<AlertTriangle className="h-5 w-5" />}
              title={T.emptyTitle}
              action={
                q ? (
                  <SmButton variant="outline" onClick={() => query.set({ q: null })}>
                    {sellMoreCopy.admin.listings.clear}
                  </SmButton>
                ) : null
              }
            >
              {q ? null : T.emptyBody}
            </SmEmpty>
          ) : (
            <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", state.loading && "opacity-60")}>
              <SmSection title={R.title}>
                <DashTable
                  testId="admin-recalls"
                  minWidth={780}
                  columns={[
                    { label: T.product, width: "28%" },
                    { label: T.seller, width: "20%" },
                    { label: T.reason, width: "26%" },
                    { label: T.sent, width: "11%" },
                    { label: T.confirmed, width: "15%", right: true },
                  ]}
                >
                  {data.rows.map((row) => {
                    const { done, total } = row.acknowledged;
                    return (
                      <tr key={row.id} className="hover:bg-[#FAF9F6]">
                        <DashCell lead>
                          <Link href={query.href({ recall: row.id })} title={row.productName} className={cn("rounded-[4px] text-sell-more hover:underline", focusRing)}>
                            {row.productName}
                          </Link>
                          <span className={cn("block truncate font-saveful text-[10.5px] first-letter:uppercase", MUTED)}>{R.batch(row.batchNumber)}</span>
                        </DashCell>
                        <DashCell>{row.sellerName}</DashCell>
                        <DashCell>
                          <span title={row.reason}>{row.reason}</span>
                        </DashCell>
                        <DashCell>{dayText(row.sentAt)}</DashCell>
                        <DashCell right>
                          <SmPill tone={total === 0 ? "grey" : done >= total ? "green" : "orange"}>{T.ofTotal(done, total)}</SmPill>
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

function Recall({ id }: { id: string }) {
  const query = useAdminQuery("recalls");
  const state = useLoad(`admin-recall|${id}`, () => getSellMoreAdminRecall(id));
  const [done, setDone] = useDone(9000);
  const back = { href: query.href({ recall: null, done: null }), label: R.back };
  const recall = state.data;
  const sent = query.get("done") === "sent" && recall ? (recall.acknowledged.total > 0 ? R.sentDone : R.recordedDone) : null;
  const message = done ?? sent;
  const waiting = recall ? recall.acknowledged.total - recall.acknowledged.done : 0;
  return (
    <AdminPage
      section="recalls"
      title={M17B.title}
      subtitle={recall ? `${recall.productName} · ${R.batch(recall.batchNumber)}` : undefined}
      crumbs={[{ label: recall?.productName ?? M17B.title }]}
      actions={
        <SmLink variant="secondary" href={back.href}>
          {R.back}
        </SmLink>
      }
    >
      <Loaded state={state} rows={6} back={back}>
        {(data) => (
          <>
            {message ? <SmNotice tone="success" title={message} /> : null}
            {waiting > 0 ? <SmNotice tone="warning" title={T.waiting} /> : null}
            <RecallView
              recall={data}
              reload={state.reload}
              orderHref={(orderId) => adminHref("orders", { order: orderId })}
              onDone={(_, text) => {
                setDone(text);
                void state.reload();
              }}
              admin={{ sendUpdate: addSellMoreAdminRecallUpdate, aside: <Aside recall={data} /> }}
            />
          </>
        )}
      </Loaded>
    </AdminPage>
  );
}

function Aside({ recall }: { recall: AdminRecall }) {
  const { result } = recall;
  return (
    <SmSection title={T.result}>
      <InfoRows
        rows={[
          {
            label: T.seller,
            value: (
              <Link href={adminHref("businesses", { business: recall.organisationId })} className={cn("rounded-[4px] text-sell-more hover:underline", focusRing)}>
                {recall.sellerName}
              </Link>
            ),
          },
          result ? { label: T.listingsRemoved, value: count(result.listingsRemoved) } : null,
          result ? { label: T.requestsClosed, value: count(result.requestsClosed) } : null,
          result ? { label: T.ordersCancelled, value: count(result.ordersCancelled) } : null,
          result?.savers ? { label: T.savers, value: labelOf(T.saversState, result.savers.state) } : null,
        ]}
      />
    </SmSection>
  );
}

// ─── For a business ────────────────────────────────────────────────────────────────────────────────

/** Business, then batch, then the same form its seller has. Every step is in the address, so Back works. */
function NewRecall() {
  const router = useRouter();
  const query = useAdminQuery("recalls");
  const org = Number(query.get("org"));
  const organisationId = Number.isInteger(org) && org > 0 ? org : null;
  const productId = query.get("product") ?? "";
  const batchNumber = query.get("batch") ?? "";
  const [editing, setEditing] = useState(false);
  const ready = organisationId !== null && Boolean(productId && batchNumber);
  // The name comes from the API, never from the address: an alert must not go out for the wrong business.
  const business = useLoad(organisationId === null ? null : `business|${organisationId}`, () => getSellMoreBusiness(organisationId ?? 0));
  const preview = useLoad(ready ? `admin-preview|${organisationId}|${productId}|${batchNumber}` : null, () =>
    previewSellMoreAdminRecall({ organisationId: organisationId ?? 0, productId, batchNumber }),
  );
  const missing = preview.error !== null && preview.data === null && (preview.error.status === 404 || preview.error.status === 400);
  const back = { href: adminHref("recalls"), label: R.back };
  return (
    <AdminPage
      section="recalls"
      title={T.newTitle}
      subtitle={T.newBody}
      crumbs={[{ label: T.newTitle }]}
      actions={
        <SmLink variant="secondary" href={back.href}>
          {R.back}
        </SmLink>
      }
    >
      {organisationId === null ? (
        <PickBusiness onPick={(id) => query.open({ org: id })} />
      ) : (
        <Loaded state={business} rows={3} back={{ href: adminHref("recalls", { new: 1 }), label: T.findBusiness }}>
          {(seller) => (
            <>
              <SmSection
                title={T.business}
                action={
                  <SmLink small variant="secondary" href={adminHref("recalls", { new: 1 })} label={T.findBusiness}>
                    {sellMoreCopy.change}
                  </SmLink>
                }
              >
                <p className={cn("break-words font-saveful-semibold text-[14px]", INK)}>{seller.name}</p>
              </SmSection>
              {!ready || missing || editing ? (
                <FindBatch
                  key={`${productId}|${batchNumber}`}
                  productId={productId}
                  batchNumber={batchNumber}
                  notFound={missing && !editing}
                  onFind={(next) => {
                    setEditing(false);
                    if (next.product === productId && next.batch === batchNumber) void preview.reload();
                    else query.set(next);
                  }}
                />
              ) : (
                <Loaded state={preview} rows={5} back={back}>
                  {(answer) => (
                    <RecallForm
                      key={`${organisationId}|${productId}|${batchNumber}`}
                      batch={{ productId, name: answer.productName ?? "", batchNumber: answer.batchNumber ?? batchNumber }}
                      preview={answer}
                      texts={{ legal: T.legal, foot: T.foot }}
                      change={
                        <SmButton small variant="outline" onClick={() => setEditing(true)}>
                          {T.changeBatch}
                        </SmButton>
                      }
                      send={(body, key) => createSellMoreAdminRecall({ ...body, organisationId }, key)}
                      onSent={(recall) => router.replace(adminHref("recalls", { recall: recall.id, done: "sent" }))}
                    />
                  )}
                </Loaded>
              )}
            </>
          )}
        </Loaded>
      )}
    </AdminPage>
  );
}

function PickBusiness({ onPick }: { onPick: (organisationId: number) => void }) {
  const [q, setQ] = useState("");
  const state = useLoad(q ? `pick|${q}` : null, () => listSellMoreBusinesses({ q, pageSize: 10 }), { keepPrevious: true });
  return (
    <SmSection title={T.business}>
      <div className="flex flex-col gap-3">
        <SearchField className="max-w-[480px]" value={q} label={T.findBusiness} onSearch={setQ} autoFocus />
        {q ? (
          <Loaded state={state} rows={3} inPanel>
            {(data) =>
              data.rows.length === 0 ? (
                <p role="status" className={cn("font-saveful text-[12.5px]", MUTED)}>
                  {T.noBusinesses}
                </p>
              ) : (
                <ul aria-label={T.business} className={cn("divide-y divide-[#E6E2DA] rounded-[10px] border", LINE)}>
                  {data.rows.map((row) => (
                    <li key={row.organisationId}>
                      <button
                        type="button"
                        onClick={() => onPick(row.organisationId)}
                        className={cn("flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left hover:bg-[#FAF9F6]", focusRing)}
                      >
                        <span className={cn("min-w-0 flex-1 break-words font-saveful-semibold text-[13px]", INK)}>{row.name}</span>
                        <span className={cn("shrink-0 font-saveful text-[11.5px]", MUTED)}>{labelOf(sellMoreCopy.admin.businesses.status, row.status)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )
            }
          </Loaded>
        ) : null}
      </div>
    </SmSection>
  );
}

function FindBatch({
  productId,
  batchNumber,
  notFound,
  onFind,
}: {
  productId: string;
  batchNumber: string;
  notFound: boolean;
  onFind: (next: { product: string; batch: string }) => void;
}) {
  const [product, setProduct] = useState(productId);
  const [batch, setBatch] = useState(batchNumber);
  const [tried, setTried] = useState(false);
  const next = { product: product.trim(), batch: batch.trim() };
  return (
    <SmSection title={T.find}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setTried(true);
          if (next.product && next.batch) onFind(next);
        }}
        className="flex flex-col gap-3.5"
      >
        {notFound ? <SmNotice tone="warning" title={T.notFound} /> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <SmField label={T.batch} required hint={T.batchHint} error={tried && !next.batch ? T.fieldNeeded : null}>
            {(control) => <SmInput {...control} maxLength={100} value={batch} onChange={(event) => setBatch(event.target.value)} />}
          </SmField>
          <SmField label={T.productId} required hint={T.productIdHint} error={tried && !next.product ? T.fieldNeeded : null}>
            {(control) => <SmInput {...control} maxLength={100} autoComplete="off" spellCheck={false} value={product} onChange={(event) => setProduct(event.target.value)} />}
          </SmField>
        </div>
        <div className="flex justify-end">
          <SmButton type="submit" icon={<Search className="h-3.5 w-3.5" aria-hidden />}>
            {T.find}
          </SmButton>
        </div>
      </form>
    </SmSection>
  );
}
