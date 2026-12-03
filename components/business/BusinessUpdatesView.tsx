"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Star,
  UserRound,
  X,
} from "lucide-react";
import { LISTING_ICONS, ListingIcon, foodItemIcon } from "@/components/business/ListingIcon";
import { PostPickupSurveyModal } from "@/components/business/PostPickupSurveyModal";
import { PortalPageHeader, PortalPageShell } from "@/components/ui/Portal";
import { Button } from "@/components/ui/button";
import { CardGridSkeleton, EmptyPanel, Segmented, surface } from "@/components/business/kit";
import { ConsolidatedUpdatesSection } from "@/components/consolidated/HomeCards";
import { listBusinessListings, listWorkspaceSiteListings } from "@/lib/businessApi";
import { useBusinessSession } from "@/lib/businessAuth";
import { estimateMealsSaved, listingsFromPayload } from "@/lib/businessListings";
import {
  formatCollectedDate,
  formatCollectionDate,
  formatCollectionTimeRange,
  mapListingsToRestaurantUpdates,
  parseStarRating,
  prettyStatus,
  type RestaurantUpdate,
  type UpdateAudience,
} from "@/lib/businessUpdates";
import { cn } from "@/lib/utils";
import { bizPath } from "@/lib/businessPaths";

type UpdateFilter = "all" | "people" | "animals";

type UpdateTheme = {
  accent: string;
  statusBg: string;
  lightBg: string;
  categoryLabel: string;
  categoryIcon: string;
  border: string;
};

const PEOPLE_THEME: UpdateTheme = {
  accent: "#2D5F4F",
  statusBg: "#EEF5F1",
  lightBg: "#F6FAF7",
  categoryLabel: "For people",
  categoryIcon: LISTING_ICONS.people,
  border: "#E7E4DC",
};

const ANIMAL_THEME: UpdateTheme = {
  accent: "#B65C1A",
  statusBg: "#FDF1E4",
  lightBg: "#FFFAF4",
  categoryLabel: "For animals",
  categoryIcon: LISTING_ICONS.animals,
  border: "#E7E4DC",
};

/** Sentence-case pill; status meaning always carries its label. */
function Badge({ tone, icon, children }: { tone: "blue" | "green" | "amber" | "neutral" | "orange"; icon?: ReactNode; children: ReactNode }) {
  const tones = {
    blue: "bg-[#EAF1FD] text-[#2457C5]",
    green: "bg-[#EAF4EE] text-[#1F6B43]",
    amber: "bg-[#FBF3E2] text-[#8A5A06]",
    orange: "bg-[#FDF1E4] text-[#B65C1A]",
    neutral: "bg-[#F1F0EB] text-[#4F4E4A]",
  } as const;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-saveful-semibold text-xs", tones[tone])}>
      {icon}
      {children}
    </span>
  );
}

function AudienceBadge({ theme, audience }: { theme: UpdateTheme; audience: UpdateAudience }) {
  return (
    <Badge tone={audience === "animals" ? "orange" : "neutral"} icon={<ListingIcon src={theme.categoryIcon} className="h-3.5 w-3.5" />}>
      {theme.categoryLabel}
    </Badge>
  );
}

function getTheme(audience: UpdateAudience): UpdateTheme {
  return audience === "animals" ? ANIMAL_THEME : PEOPLE_THEME;
}

function RatingSummary({
  rating,
  label = "Your rating",
  note,
  variant = "star",
  color = "#F99C46",
}: {
  rating?: number | null;
  label?: string;
  note?: string | null;
  variant?: "star" | "apple";
  color?: string;
}) {
  const value = parseStarRating(rating);
  if (value == null) return null;

  return (
    <div className="space-y-0.5">
      <p className="font-saveful text-[11px] uppercase tracking-[0.04em] text-gray-500">{label}</p>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) =>
          variant === "apple" ? (
            <span key={n} className={cn("text-sm", n <= value ? "opacity-100" : "opacity-30")}>
              🍎
            </span>
          ) : (
            <Star
              key={n}
              className={cn("h-3.5 w-3.5", n <= value ? "fill-current" : "")}
              style={{ color }}
            />
          ),
        )}
        <span className="ml-1 font-saveful-semibold text-xs" style={{ color }}>
          {value}/5
        </span>
      </div>
      {note ? <p className="font-saveful text-xs text-gray-500">{note}</p> : null}
    </div>
  );
}

function CardHeadline({ primary, secondary }: { primary: string; secondary: string }) {
  return (
    <div className="min-w-0">
      <h3 className="font-saveful-semibold text-base leading-snug text-[#1A1A1B]">{primary}</h3>
      <p className="font-saveful text-[13px] leading-snug text-[#6B6A65]">{secondary}</p>
    </div>
  );
}

function DetailTile({
  theme,
  icon,
  label,
  value,
  sub,
}: {
  theme: UpdateTheme;
  icon: string;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-xl bg-[#F6F5F1] px-3 py-2.5">
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px]"
        style={{ backgroundColor: theme.statusBg }}
      >
        <ListingIcon src={icon} className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="font-saveful text-xs text-[#6B6A65]">{label}</p>
        <p className="truncate font-saveful-semibold text-sm leading-tight text-[#1A1A1B]">{value}</p>
        {sub ? <p className="truncate font-saveful text-xs text-[#6B6A65]">{sub}</p> : null}
      </div>
    </div>
  );
}

function cardWeight(item: RestaurantUpdate) {
  if (item.cardType === "feedback") return 2;
  if (item.cardType === "claimed") return 6;
  const rated = item.providerRating != null || item.claimantRating != null;
  const needsRate = Boolean(item.needsProviderFeedback);
  return 3 + (rated ? 2 : 0) + (needsRate ? 1 : 0);
}

function packUpdateColumns(items: RestaurantUpdate[]) {
  const columns: [RestaurantUpdate[], RestaurantUpdate[]] = [[], []];
  const heights = [0, 0];
  for (const item of items) {
    const target = heights[0] <= heights[1] ? 0 : 1;
    columns[target].push(item);
    heights[target] += cardWeight(item);
  }
  return columns;
}

function cardShell(theme: UpdateTheme, audience: UpdateAudience, children: ReactNode) {
  return (
    <article className={cn(surface, "overflow-hidden")} data-audience={audience} style={{ borderColor: theme.border }}>
      <div className="flex flex-col gap-3.5 p-4 sm:p-5">{children}</div>
    </article>
  );
}

export function BusinessUpdatesView() {
  const user = useBusinessSession();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [updates, setUpdates] = useState<RestaurantUpdate[]>([]);
  const [updateFilter, setUpdateFilter] = useState<UpdateFilter>("all");
  const [modalVisible, setModalVisible] = useState(false);
  const [detailsModalVisible, setDetailsModalVisible] = useState(false);
  const [impactModalVisible, setImpactModalVisible] = useState(false);
  const [selectedItems, setSelectedItems] = useState<{ name: string; qty: string }[]>([]);
  const [selectedImpact, setSelectedImpact] = useState<RestaurantUpdate | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedClaimId, setSelectedClaimId] = useState<number | null>(null);
  const [selectedPartnerName, setSelectedPartnerName] = useState("your partner");
  const [selectedSurveyItems, setSelectedSurveyItems] = useState<
    { id: string; name: string; quantity: number }[]
  >([]);
  const [initialAnswer, setInitialAnswer] = useState<"yes" | "no" | null>(null);
  const [surveyCompletedIds, setSurveyCompletedIds] = useState<string[]>([]);

  const loadUpdates = useCallback(async () => {
    if (!user) return;
    setLoadError(null);
    try {
      const payload =
        user.workspace === "site"
          ? await listWorkspaceSiteListings(user.organisationId, user.siteId)
          : await listBusinessListings(user.organisationId);
      setUpdates(mapListingsToRestaurantUpdates(listingsFromPayload(payload)));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load your updates. Try again.");
      setUpdates([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadUpdates();
  }, [loadUpdates]);

  const peopleCount = useMemo(() => updates.filter((item) => item.audience === "people").length, [updates]);
  const animalCount = useMemo(() => updates.filter((item) => item.audience === "animals").length, [updates]);

  const actionCount = useMemo(
    () => updates.filter((item) => item.cardType === "feedback" || (item.cardType === "collected" && item.needsProviderFeedback)).length,
    [updates],
  );

  const filteredUpdates = useMemo(() => {
    if (updateFilter === "people") return updates.filter((item) => item.audience === "people");
    if (updateFilter === "animals") return updates.filter((item) => item.audience === "animals");
    return updates;
  }, [updates, updateFilter]);

  const sections = useMemo(() => {
    return (["TODAY", "YESTERDAY", "EARLIER"] as const)
      .map((title) => ({ title, data: filteredUpdates.filter((item) => item.section === title) }))
      .filter((section) => section.data.length > 0);
  }, [filteredUpdates]);

  const openProviderSurvey = (item: RestaurantUpdate, answer: "yes" | "no" | null = null) => {
    setSelectedId(item.id);
    setSelectedClaimId(item.claimId);
    setSelectedPartnerName(item.claimerName || "your partner");
    setSelectedSurveyItems(
      (item.items || []).map((food, index) => ({
        id: String(index),
        name: food.name,
        quantity: Number.parseFloat(String(food.qty).replace(/[^\d.]/g, "")) || 0,
      })),
    );
    setInitialAnswer(answer);
    setModalVisible(true);
  };

  const contactHref = (kind: "tel" | "sms", phone?: string | null) => {
    if (!phone) return null;
    return kind === "tel" ? `tel:${phone.replace(/[^+\d]/g, "")}` : `sms:${phone}`;
  };

  const renderClaimedCard = (item: RestaurantUpdate) => {
    const theme = getTheme(item.audience);
    const statusLabel = prettyStatus(item.assigneeStatus || "");
    const claimerLabel = item.audience === "animals" ? "Farmer" : "Charity";
    const assigneeLabel = item.assigneeLabel ?? "Driver";
    const hasCollectionWindow = Boolean(item.pickupFrom && item.pickupTo);
    const claimerCall = contactHref("tel", item.claimerPhone);
    const claimerMsg = contactHref("sms", item.claimerPhone);
    const assigneeCall = contactHref("tel", item.assigneePhone);
    const assigneeMsg = contactHref("sms", item.assigneePhone);

    return cardShell(
      theme,
      item.audience,
      <>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="blue" icon={<span className="h-1.5 w-1.5 rounded-full bg-current" />}>Claimed</Badge>
          <AudienceBadge theme={theme} audience={item.audience} />
          {statusLabel ? <Badge tone="neutral">{statusLabel}</Badge> : null}
        </div>

        <CardHeadline primary={item.claimerName ?? "Someone"} secondary="claimed your listing" />

        <div className="space-y-1">
          {item.location ? (
            <p className="flex items-start gap-1.5 font-saveful text-[13px] text-gray-500">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: theme.accent }} />
              <span className="min-w-0 leading-snug">{item.location}</span>
            </p>
          ) : null}
          <p className="flex items-center gap-1.5 font-saveful text-[13px] text-gray-500">
            {item.assigneeLabel === "Farmer" ? (
              <UserRound className="h-3.5 w-3.5 shrink-0" style={{ color: theme.accent }} />
            ) : (
              <Navigation className="h-3.5 w-3.5 shrink-0" style={{ color: theme.accent }} />
            )}
            <span className="truncate">
              {item.assigneeName ? `${item.assigneeLabel}: ${item.assigneeName}` : `${item.assigneeLabel} not assigned yet`}
            </span>
          </p>
        </div>

        <div className="h-px bg-[#ECE9E1]" />

        <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
            <DetailTile
              theme={theme}
              icon={LISTING_ICONS.calendar}
              label="Collection"
              value={hasCollectionWindow ? formatCollectionDate(item.pickupFrom!) : "Window TBC"}
              sub={hasCollectionWindow ? formatCollectionTimeRange(item.pickupFrom!, item.pickupTo!) : undefined}
            />
            <DetailTile theme={theme} icon={LISTING_ICONS.items} label="Quantity" value={`${item.quantityKg} kg`} />
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedItems(item.items || []);
              setDetailsModalVisible(true);
            }}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#D6D2C8] bg-white px-3 py-2.5 font-saveful-semibold text-sm text-[#1A1A1B] transition hover:bg-[#F6F5F1] sm:w-[8.5rem] sm:shrink-0"
          >
            View items
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>

        <div className="h-px bg-[#ECE9E1]" />

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <p className="font-saveful text-xs text-[#6B6A65]">{claimerLabel}</p>
            <div className="mt-1.5 flex gap-1.5">
              <ContactAction href={claimerCall} label="Call" accent={theme.accent} icon={<Phone className="h-3.5 w-3.5" />} />
              <ContactAction href={claimerMsg} label="Message" accent={theme.accent} icon={<MessageCircle className="h-3.5 w-3.5" />} />
            </div>
          </div>
          <div className="min-w-0 border-t border-[#ECE9E1] pt-3 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
            <p className="font-saveful text-xs text-[#6B6A65]">{assigneeLabel}</p>
            <div className="mt-1.5 flex gap-1.5">
              <ContactAction href={assigneeCall} label="Call" accent={theme.accent} icon={<Phone className="h-3.5 w-3.5" />} />
              <ContactAction href={assigneeMsg} label="Message" accent={theme.accent} icon={<MessageCircle className="h-3.5 w-3.5" />} />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-[#F3F7FE] px-3 py-2.5 text-[#2457C5]">
          <Clock3 className="h-4 w-4 shrink-0" />
          <p className="font-saveful-semibold text-sm">Claimed — waiting for pickup</p>
        </div>
      </>,
    );
  };

  const renderFeedbackCard = (item: RestaurantUpdate) => {
    const theme = getTheme(item.audience);
    const completed = surveyCompletedIds.includes(item.id);

    return cardShell(
      theme,
      item.audience,
      <>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="amber" icon={<span className="h-1.5 w-1.5 rounded-full bg-current" />}>Action needed</Badge>
          <AudienceBadge theme={theme} audience={item.audience} />
        </div>
        <CardHeadline
          primary={item.claimerName}
          secondary="collected your listing — please rate this collection"
        />
        <button
          type="button"
          disabled={completed}
          onClick={() => openProviderSurvey(item, "yes")}
          className="h-10 w-full rounded-xl bg-saveful-green font-saveful-semibold text-sm text-white transition hover:brightness-110 disabled:opacity-50"
        >
          Rate this collection
        </button>
      </>,
    );
  };

  const renderCollectedCard = (item: RestaurantUpdate) => {
    const theme = getTheme(item.audience);
    const meals = item.mealsCreated ?? estimateMealsSaved(item.quantityKg || 0);
    const co2 = item.co2Avoided ?? Math.round((item.quantityKg || 0) * 4);
    const impactValue = item.audience === "animals" ? `${co2} kg` : String(meals);
    const impactLabel = item.audience === "animals" ? "CO₂ avoided" : "Meals created";
    const impactIcon = item.audience === "animals" ? LISTING_ICONS.leaf : LISTING_ICONS.meals;
    const askForRating =
      Boolean(item.needsProviderFeedback) &&
      !surveyCompletedIds.includes(item.id) &&
      !surveyCompletedIds.includes(`feedback-${item.claimId}`);

    return cardShell(
      theme,
      item.audience,
      <>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="green" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>Collected</Badge>
          <AudienceBadge theme={theme} audience={item.audience} />
        </div>

        <CardHeadline primary="Listing collected" secondary="Your surplus was picked up successfully" />

        {item.providerRating != null || item.claimantRating != null ? (
          <div className="space-y-1.5">
            <RatingSummary rating={item.providerRating} variant="star" label="Your rating" note={item.ratingNote} color={theme.accent} />
            <RatingSummary rating={item.claimantRating} variant="apple" label="Partner rating" />
          </div>
        ) : null}

        <div className="h-px bg-[#ECE9E1]" />

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <DetailTile
            theme={theme}
            icon={LISTING_ICONS.calendar}
            label="Collected on"
            value={item.collectedDate ? formatCollectedDate(item.collectedDate) : "—"}
          />
          <DetailTile
            theme={theme}
            icon={LISTING_ICONS.items}
            label={item.audience === "animals" ? "Feed" : "Food"}
            value={`${item.quantityKg} kg`}
          />
          <div
            className="col-span-2 flex min-w-0 items-center gap-2.5 rounded-xl px-3 py-2.5 sm:col-span-1"
            style={{ backgroundColor: theme.statusBg }}
          >
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px]"
              style={{ backgroundColor: theme.statusBg }}
            >
              <ListingIcon src={impactIcon} className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="font-saveful text-xs" style={{ color: theme.accent }}>
                {impactLabel}
              </p>
              <p className="truncate font-saveful-bold text-sm" style={{ color: theme.accent }}>
                {impactValue}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {askForRating ? (
            <button
              type="button"
              onClick={() => openProviderSurvey(item, "yes")}
              className="h-10 w-full rounded-xl bg-saveful-green font-saveful-semibold text-sm text-white transition hover:brightness-110"
            >
              Rate this collection
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setSelectedImpact(item);
              setImpactModalVisible(true);
            }}
            className="inline-flex items-center gap-1 font-saveful-semibold text-sm text-saveful-green hover:underline"
          >
            Impact details
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </>,
    );
  };

  const renderCard = (item: RestaurantUpdate) => {
    if (item.cardType === "feedback") return renderFeedbackCard(item);
    if (item.cardType === "collected") return renderCollectedCard(item);
    return renderClaimedCard(item);
  };

  return (
    <PortalPageShell>
      <PortalPageHeader
        title="Updates"
        description="Claims, pickups and collections for your listings, newest first."
        actions={
          <Button variant="secondary" href={bizPath("/business/listings")}>
            View listings
          </Button>
        }
      />

      <ConsolidatedUpdatesSection />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="font-saveful text-[13px] text-[#6B6A65]">
          {loading && updates.length === 0
            ? "Loading updates…"
            : `${filteredUpdates.length} ${filteredUpdates.length === 1 ? "update" : "updates"}${actionCount ? ` · ${actionCount} need${actionCount === 1 ? "s" : ""} your rating` : ""}`}
        </p>
        <Segmented
          label="Audience"
          className="self-start sm:self-auto"
          value={updateFilter}
          onChange={setUpdateFilter}
          options={[
            { key: "all", label: "Everyone", count: updates.length },
            { key: "people", label: "For people", count: peopleCount, icon: <ListingIcon src={PEOPLE_THEME.categoryIcon} className="h-3.5 w-3.5" /> },
            { key: "animals", label: "For animals", count: animalCount, icon: <ListingIcon src={ANIMAL_THEME.categoryIcon} className="h-3.5 w-3.5" /> },
          ]}
        />
      </div>

      {loading && updates.length === 0 ? (
        <CardGridSkeleton />
      ) : sections.length === 0 ? (
        <EmptyPanel
          icon={<Bell className="h-5 w-5" />}
          title={loadError ? "We couldn't load your updates" : "No updates yet"}
          body={loadError ?? "When charities or farms claim and collect your listings, each step shows up here."}
          action={
            loadError ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setLoading(true);
                  void loadUpdates();
                }}
              >
                Try again
              </Button>
            ) : (
              <Button href={bizPath("/business/listings/new")}>List surplus</Button>
            )
          }
        />
      ) : (
        <div className="w-full space-y-7">
          {sections.map((section) => (
            <section key={section.title} className="w-full space-y-2.5">
              <h2 className="flex items-center gap-2 font-saveful-semibold text-sm text-[#1A1A1B]">
                {section.title === "TODAY" ? "Today" : section.title === "YESTERDAY" ? "Yesterday" : "Earlier"}
                <span className="font-saveful text-[13px] text-[#8A877F]">{section.data.length}</span>
              </h2>
              <div>
                <div className="space-y-4 md:hidden">
                  {section.data.map((item) => (
                    <div key={item.id}>{renderCard(item)}</div>
                  ))}
                </div>
                <div className="hidden md:grid md:grid-cols-2 md:items-start md:gap-4">
                  {packUpdateColumns(section.data).map((column, index) => (
                    <div key={column[0]?.id ?? index} className="space-y-4">
                      {column.map((item) => (
                        <div key={item.id}>{renderCard(item)}</div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}

      <PostPickupSurveyModal
        visible={modalVisible}
        onClose={() => {
          setModalVisible(false);
          setInitialAnswer(null);
        }}
        selectedId={selectedId}
        claimId={selectedClaimId}
        partnerName={selectedPartnerName}
        items={selectedSurveyItems}
        initialAnswer={initialAnswer}
        onComplete={(id) => {
          setSurveyCompletedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
          setModalVisible(false);
          setInitialAnswer(null);
          void loadUpdates();
        }}
      />

      {detailsModalVisible ? (
        <UpdatesPortalSheet title="Food Items" onClose={() => setDetailsModalVisible(false)}>
          {selectedItems.length ? (
            <ul>
              {selectedItems.map((food, index) => (
                <li
                  key={`${food.name}-${index}`}
                  className="flex items-center gap-3 border-b border-[#F3F0E8] py-2.5 last:border-0"
                >
                  <ListingIcon src={foodItemIcon(food.name)} className="h-7 w-7 shrink-0" />
                  <p className="min-w-0 flex-1 font-saveful-semibold text-sm text-gray-900">{food.name}</p>
                  <p className="font-saveful-semibold text-sm text-gray-600">{food.qty}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center font-saveful text-sm text-gray-500">No items available</p>
          )}
        </UpdatesPortalSheet>
      ) : null}

      {impactModalVisible && selectedImpact ? (
        <ImpactDetailsModal item={selectedImpact} onClose={() => setImpactModalVisible(false)} />
      ) : null}
    </PortalPageShell>
  );
}

function ContactAction({
  href,
  label,
  accent,
  icon,
}: {
  href: string | null;
  label: string;
  accent: string;
  icon: ReactNode;
}) {
  const className =
    "inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 font-saveful-semibold text-[13px] transition";
  if (!href) {
    return (
      <span title="No number shared yet" className={cn(className, "cursor-not-allowed border-[#ECE9E1] bg-[#FBFAF7] text-[#A8A49A]")}>
        {icon}
        {label}
      </span>
    );
  }
  return (
    <a href={href} className={cn(className, "border-[#D6D2C8] bg-white hover:bg-[#F6F5F1]")} style={{ color: accent }}>
      {icon}
      {label}
    </a>
  );
}

function UpdatesPortalSheet({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  if (!mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="relative max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white px-5 pb-6 pt-3 shadow-2xl sm:rounded-2xl sm:px-6 sm:pb-5 sm:pt-5"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E8E2D6] sm:hidden" />
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-saveful-bold text-lg text-gray-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EBEBEB] text-gray-700 hover:bg-[#E0E0E0]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="h-px bg-[#EDE8DC]" />
        <div className="mt-3">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

function ImpactDetailsModal({ item, onClose }: { item: RestaurantUpdate; onClose: () => void }) {
  const theme = getTheme(item.audience);
  const meals = item.mealsCreated ?? estimateMealsSaved(item.quantityKg);
  const co2 = item.co2Avoided ?? Math.round(item.quantityKg * 4);

  return (
    <UpdatesPortalSheet title="Impact Details" onClose={onClose}>
        <div className="space-y-3.5">
          <div className="inline-flex items-center gap-2 rounded-xl px-3 py-2" style={{ backgroundColor: theme.statusBg }}>
            <ListingIcon src={theme.categoryIcon} className="h-4 w-4" />
            <span className="font-saveful-semibold text-sm" style={{ color: theme.accent }}>
              {theme.categoryLabel}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <p className="font-saveful text-sm text-gray-500">Quantity rescued</p>
            <p className="font-saveful-semibold text-sm text-gray-900">{item.quantityKg} kg</p>
          </div>
          <div className="flex items-center justify-between">
            <p className="font-saveful text-sm text-gray-500">Date collected</p>
            <p className="font-saveful-semibold text-sm text-gray-900">
              {item.collectedDate ? formatCollectedDate(item.collectedDate) : "—"}
            </p>
          </div>
          {item.providerRating != null || item.claimantRating != null ? (
            <div className="space-y-2">
              <RatingSummary rating={item.providerRating} variant="star" label="Your rating" note={item.ratingNote} color={theme.accent} />
              <RatingSummary rating={item.claimantRating} variant="apple" label="Partner rating" />
            </div>
          ) : null}
          <div className="rounded-xl border px-4 py-3" style={{ backgroundColor: theme.lightBg, borderColor: `${theme.accent}40` }}>
            <p className="font-saveful-semibold text-xl" style={{ color: theme.accent }}>
              {item.audience === "people" ? `${meals} meals` : `${co2} kg CO₂`}
            </p>
            <p className="font-saveful text-[11px] uppercase tracking-[0.5px]" style={{ color: theme.accent }}>
              {item.audience === "people" ? "Created from your donation" : "Of emissions avoided"}
            </p>
          </div>
        </div>
    </UpdatesPortalSheet>
  );
}
