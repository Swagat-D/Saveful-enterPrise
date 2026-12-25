"use client";

/** D10 Saved searches: open one again, switch its alert, rename or delete it. */
import { useState } from "react";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import { card, INK, MUTED } from "@/components/savers/dashboard/kit";
import { SellMoreGate } from "@/components/sell-more/Gate";
import {
  ActionError,
  ConfirmStep,
  focusRing,
  Loaded,
  SmButton,
  SmDialog,
  SmEmpty,
  SmField,
  SmInput,
  SmLink,
  SmNotice,
  SmPage,
  useDone,
} from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { BuyTabs } from "@/components/sell-more/trade/BuyTabs";
import { useAction } from "@/components/sell-more/useAction";
import { useLoad } from "@/components/sell-more/useLoad";
import { enumLabel } from "@/lib/savers/taxonomy";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { DELIVERY_LABEL_BUYER, FORMAT_LABEL, labelOf, STATE_NAME } from "@/lib/sell-more/format";
import { fromSavedFilters, marketQueryString } from "@/lib/sell-more/marketFilters";
import { deleteSavedSearch, listSavedSearches, updateSavedSearch } from "@/lib/sellMoreApi";
import type { SavedSearch, SavedSearchFilters } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.savedSearches;
const NAME_MAX = 60;

/** "“yoghurt” · Dairy · within 100 km · Carton": the search in words. */
export function describeSearch(filters: SavedSearchFilters | null | undefined): string {
  const f = fromSavedFilters(filters);
  const parts = [
    f.q ? `“${f.q}”` : "",
    ...f.category.map((key) => enumLabel(key)),
    f.distanceKm ? sellMoreCopy.buy.withinOf(f.distanceKm, null) : "",
    f.state ? labelOf(STATE_NAME, f.state) : "",
    ...f.format.map((key) => labelOf(FORMAT_LABEL, key)),
    ...f.storage.map((key) => enumLabel(key)),
    ...f.delivery.map((key) => labelOf(DELIVERY_LABEL_BUYER, key)),
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : T.everything;
}

export function SavedSearchesScreen() {
  const ws = useSellMore();
  const state = useLoad(ws.setup ? "saved-searches" : null, listSavedSearches);
  const [renaming, setRenaming] = useState<SavedSearch | null>(null);
  const [deleting, setDeleting] = useState<SavedSearch | null>(null);
  const [done, setDone] = useDone();
  const { run, busy, error, clearError } = useAction();
  const list = state.data ?? [];
  const replace = (next: SavedSearch) => state.setData(list.map((item) => (item.id === next.id ? next : item)));

  return (
    <SmPage
      crumbs={[{ label: sellMoreCopy.dashboard, href: ws.homeHref }, { label: sellMoreCopy.nav.label, href: ws.href() }, { label: T.title }]}
      title={T.title}
      subtitle={T.subtitle}
    >
      <BuyTabs value="saved-searches" />
      <SellMoreGate need="buy">
        {done ? <SmNotice tone="success" title={done} /> : null}
        {!renaming && !deleting ? <ActionError error={error} /> : null}
        <Loaded state={state}>
          {(searches) =>
            searches.length === 0 ? (
              <SmEmpty icon={<Bookmark className="h-5 w-5" />} title={T.empty} action={<SmLink href={ws.href("/market")}>{sellMoreCopy.purchases.find}</SmLink>}>
                {T.emptyBody}
              </SmEmpty>
            ) : (
              <ul className={cn(card, "divide-y divide-[#E6E2DA] overflow-hidden")}>
                {searches.map((search) => {
                  const href = ws.href(`/market${marketQueryString(fromSavedFilters(search.filters))}`);
                  return (
                    <li key={search.id} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-3.5 py-3">
                      <div className="min-w-0 flex-1 basis-[220px]">
                        <Link href={href} className={cn("break-words rounded-[4px] font-saveful-semibold text-[13.5px] leading-[1.35] hover:underline", INK, focusRing)}>
                          {search.name}
                        </Link>
                        <p className={cn("mt-0.5 break-words font-saveful text-[11.5px] leading-[1.4]", MUTED)}>{describeSearch(search.filters)}</p>
                      </div>
                      <AlertSwitch
                        name={search.name}
                        on={search.alert}
                        disabled={busy !== null || ws.viewOnly}
                        onChange={(alert) =>
                          void run(`alert-${search.id}`, { alert }, () => updateSavedSearch(search.id, { alert }), {
                            onDone: (next) => replace(next?.id ? next : { ...search, alert }),
                          })
                        }
                      />
                      <div className="flex flex-wrap gap-2">
                        <SmLink small variant="outline" href={href} label={`${T.openSearch}, ${search.name}`}>
                          {T.openSearch}
                        </SmLink>
                        {ws.viewOnly ? null : (
                          <>
                            <SmButton
                              small
                              variant="secondary"
                              aria-label={`${T.rename}, ${search.name}`}
                              onClick={() => {
                                clearError();
                                setRenaming(search);
                              }}
                            >
                              {T.rename}
                            </SmButton>
                            <SmButton
                              small
                              variant="secondary"
                              aria-label={`${T.delete}, ${search.name}`}
                              onClick={() => {
                                clearError();
                                setDeleting(search);
                              }}
                            >
                              {T.delete}
                            </SmButton>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )
          }
        </Loaded>
        {renaming ? (
          <RenameDialog
            search={renaming}
            onClose={() => setRenaming(null)}
            onDone={(next) => {
              setRenaming(null);
              replace(next);
              setDone(T.renamed);
            }}
          />
        ) : null}
        {deleting ? (
          <ConfirmStep
            title={T.deleteTitle(deleting.name)}
            confirmLabel={T.delete}
            tone="danger"
            busy={busy !== null}
            error={error}
            onClose={() => setDeleting(null)}
            onConfirm={() =>
              void run("delete", deleting.id, () => deleteSavedSearch(deleting.id), {
                onDone: () => {
                  state.setData(list.filter((item) => item.id !== deleting.id));
                  setDeleting(null);
                  setDone(T.deleted);
                },
              })
            }
          >
            {T.deleteBody}
          </ConfirmStep>
        ) : null}
      </SellMoreGate>
    </SmPage>
  );
}

function AlertSwitch({ name, on, disabled, onChange }: { name: string; on: boolean; disabled: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`${T.alert}, ${name}`}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn("inline-flex items-center gap-2 rounded-[8px] px-1 py-1 font-saveful text-[12px] disabled:cursor-not-allowed disabled:opacity-60", INK, focusRing)}
    >
      <span aria-hidden className={cn("relative h-[18px] w-8 rounded-full transition-colors motion-reduce:transition-none", on ? "bg-sell-more" : "bg-[#CFC9BF]")}>
        <span className={cn("absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white transition-all motion-reduce:transition-none", on ? "left-4" : "left-0.5")} />
      </span>
      {`${T.alert}: ${on ? T.alertOn : T.alertOff}`}
    </button>
  );
}

function RenameDialog({ search, onClose, onDone }: { search: SavedSearch; onClose: () => void; onDone: (next: SavedSearch) => void }) {
  const [name, setName] = useState(search.name);
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const save = () => {
    setTried(true);
    const text = name.trim();
    if (!text) return;
    void run("rename", { name: text }, () => updateSavedSearch(search.id, { name: text }), {
      onDone: (next) => onDone(next?.id ? next : { ...search, name: text }),
    });
  };
  return (
    <SmDialog
      title={T.renameTitle}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <SmButton variant="secondary" disabled={busy !== null} onClick={onClose}>
            {sellMoreCopy.cancel}
          </SmButton>
          <SmButton busy={busy !== null} onClick={save}>
            {sellMoreCopy.save}
          </SmButton>
        </>
      }
    >
      <SmField label={sellMoreCopy.buy.searchName} required error={tried && !name.trim() ? sellMoreCopy.required : null}>
        {(control) => <SmInput {...control} maxLength={NAME_MAX} value={name} onChange={(event) => setName(event.target.value)} />}
      </SmField>
      <ActionError error={error} />
    </SmDialog>
  );
}
