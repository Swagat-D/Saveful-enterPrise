"use client";

/** Shared parts of Saveful's Sell More pages: the page frame with the D11 tabs, address filters, and the reason dialog. */
import { useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MarketFilters, MarketHeader } from "@/components/savers/admin/frame";
import { ActionError, SmButton, SmDialog, SmField, SmTextarea, type Crumb, type SmVariant } from "@/components/sell-more/kit";
import { useAction } from "@/components/sell-more/useAction";
import { ADMIN_TABS, adminHref, isReason, REASON_MAX, type AdminSection, type AdminTab } from "@/lib/sell-more/admin";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { isStale, type SellMoreError } from "@/lib/sell-more/errors";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.admin;
/** D09 and D11, verbatim. */
export const ADMIN = {
  crumb: "Sell More",
  tabs: {
    marketplace: "Marketplace",
    businesses: "Businesses",
    listings: "Listings",
    orders: "Orders",
    recalls: "Recalls",
    "fees-settings": "Fees & settings",
  } satisfies Record<AdminTab, string>,
  title: "Sell More marketplace",
};

/** Breadcrumb, header card and tab row. `crumbs` are the steps after "Sell More". */
export function AdminPage({
  section,
  title = ADMIN.title,
  subtitle = T.pageHint,
  crumbs = [],
  actions,
  children,
}: {
  section: AdminSection;
  title?: string;
  subtitle?: ReactNode;
  crumbs?: Crumb[];
  actions?: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const tab: AdminTab = section === "charges" ? "fees-settings" : section;
  const home = tab === "marketplace" && crumbs.length === 0;
  return (
    <>
      <MarketHeader
        tone="sellMore"
        crumbs={[
          { label: sellMoreCopy.dashboard, href: "/admin/dashboard" },
          home ? { label: ADMIN.crumb } : { label: ADMIN.crumb, href: adminHref() },
          ...(home ? [] : [crumbs.length ? { label: ADMIN.tabs[tab], href: adminHref(tab) } : { label: ADMIN.tabs[tab] }]),
          ...crumbs,
        ]}
        title={title}
        subtitle={subtitle}
        actions={actions}
        tabsLabel={T.tabsLabel}
        tabs={ADMIN_TABS.map((key) => ({ key, label: ADMIN.tabs[key] }))}
        tab={tab}
        onTab={(next) => router.push(adminHref(next))}
      />
      {children}
    </>
  );
}

type Changes = Record<string, string | number | null | undefined>;

/** Filters, page and open record of a tab, kept in the address. */
export function useAdminQuery(section: AdminSection) {
  const router = useRouter();
  const params = useSearchParams();
  /** The same view with changes; everything else in the address stays. */
  const href = (changes: Changes = {}) => {
    const next: Changes = Object.fromEntries(params.entries());
    return adminHref(section, { ...next, ...changes });
  };
  return {
    q: params.get("q") ?? "",
    page: Math.max(1, Number(params.get("page")) || 1),
    get: (key: string) => params.get(key),
    href,
    /** Changes a filter: anything but turning the page starts at the first page again. */
    set: (changes: Changes) => router.replace(href({ page: null, ...changes }), { scroll: false }),
    open: (changes: Changes) => router.push(href(changes)),
  };
}

/**
 * Every admin write: what happens, why (3–500 characters), and for anything that moves money or takes something away a
 * second screen that repeats it. The reason stays when going back. Mount it only while open.
 */
export function DecisionDialog<R>({
  title,
  children,
  label,
  sure,
  tone = "primary",
  seen = false,
  ready = true,
  onBlocked,
  body,
  send,
  onDone,
  onStale,
  onClose,
}: {
  title: string;
  /** What the action does, and any extra fields. */
  children?: ReactNode;
  /** The action's own word, on the last button. */
  label: string;
  /** Text of the second confirmation; leave out for actions that take nothing away. */
  sure?: ReactNode;
  tone?: Extract<SmVariant, "primary" | "green" | "danger">;
  /** The business reads the reason too. */
  seen?: boolean;
  /** The extra fields are filled in correctly. */
  ready?: boolean;
  onBlocked?: () => void;
  /** The extra fields, so changed input counts as a new attempt. */
  body?: unknown;
  send: (reason: string, key: string) => Promise<R>;
  onDone: (result: R) => void;
  /** The record moved on in the meantime: load it again behind the dialog. */
  onStale?: () => void;
  onClose: () => void;
}) {
  const C = T.decide;
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const { run, busy, error, clearError } = useAction();
  const working = busy !== null;
  const submit = () =>
    void run("decide", [label, reason.trim(), body ?? null], (key) => send(reason.trim(), key), {
      onDone,
      onError: (e) => {
        if (isStale(e)) onStale?.();
      },
    });
  const next = () => {
    if (working) return;
    setTried(true);
    clearError();
    if (!ready) onBlocked?.();
    if (!ready || !isReason(reason)) return;
    if (sure) setAsking(true);
    else submit();
  };
  if (asking) {
    return (
      <SmDialog
        key="sure"
        title={C.sureTitle}
        busy={working}
        onClose={onClose}
        footer={
          <>
            <SmButton
              variant="secondary"
              disabled={working}
              onClick={() => {
                clearError();
                setAsking(false);
              }}
            >
              {sellMoreCopy.back}
            </SmButton>
            <SmButton variant={tone} busy={working} onClick={submit}>
              {label}
            </SmButton>
          </>
        }
      >
        <div className="break-words font-saveful text-[13px] leading-[1.5] text-[#1D1B20]">{sure}</div>
        <p className="break-words rounded-[9px] bg-[#F7F5F0] px-3 py-2 font-saveful text-[12px] leading-[1.45] text-[#4F4E4A]">
          <span className="font-saveful-semibold">{`${C.yourReason}: `}</span>
          {reason.trim()}
        </p>
        <WriteError error={error} />
      </SmDialog>
    );
  }
  return (
    <SmDialog
      key="reason"
      title={title}
      busy={working}
      onClose={onClose}
      footer={
        <>
          <SmButton variant="secondary" disabled={working} onClick={onClose}>
            {sellMoreCopy.cancel}
          </SmButton>
          <SmButton variant={sure ? "primary" : tone} busy={working} onClick={next}>
            {sure ? C.next : label}
          </SmButton>
        </>
      }
    >
      {children ? <div className="flex flex-col gap-3 break-words font-saveful text-[13px] leading-[1.5] text-[#4F4E4A]">{children}</div> : null}
      <SmField label={C.reason} hint={seen ? C.reasonHintSent : C.reasonHint} error={tried && !isReason(reason) ? C.reasonNeeded : null}>
        {(control) => <SmTextarea {...control} rows={3} maxLength={REASON_MAX} value={reason} onChange={(event) => setReason(event.target.value)} />}
      </SmField>
      <WriteError error={error} />
    </SmDialog>
  );
}

/** svforb refuses some admin values with a plain 400, without a code of CONTRACT §D: say that instead of "went wrong". */
export function WriteError({ error }: { error: SellMoreError | null }) {
  if (error && !error.code && error.status === 400) {
    return (
      <p role="alert" className="font-saveful text-[12px] leading-[1.45] text-[#B3261E]">
        {T.decide.refused}
      </p>
    );
  }
  return <ActionError error={error} />;
}

/** Tabs in the filter bar: as high as its fields, and the chosen one outlined instead of filled with a tint. */
const barTabs = cn(
  "[&_[role=tablist]]:gap-1.5 [&_[role=tablist]]:self-center [&_[role=tablist]]:rounded-none [&_[role=tablist]]:border-0 [&_[role=tablist]]:p-0",
  "[&_[role=tab]]:h-9 [&_[role=tab]]:rounded-[8px] [&_[role=tab]]:border [&_[role=tab]]:border-transparent [&_[role=tab]]:py-0 [&_[role=tab]]:text-[13px]",
  "[&_[role=tab][aria-selected=true]]:border-sell-more [&_[role=tab][aria-selected=true]]:bg-white",
);

/** The bar of filters above a list. */
export function ListTools({ children }: { children: ReactNode }) {
  return (
    <div className={barTabs}>
      <MarketFilters>{children}</MarketFilters>
    </div>
  );
}

/** Selects of the filter row: as wide as their text. */
export const toolSelect = "h-9 w-auto max-w-[240px]";
