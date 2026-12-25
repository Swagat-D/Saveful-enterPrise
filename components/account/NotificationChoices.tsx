"use client";

/**
 * Notifications for Savers and Sell More, on the Account page of every business and enterprise user and in Savers →
 * Settings. The same groups as the business app: one choice per group (push, email, both or off), and "Customise each
 * one" for the single types inside. One route holds both features (CONTRACT B.9, svforb api/SM10.md): Sell More is only
 * in the answer for people who sell or buy. A change shows at once and is put back if it can't be saved.
 *
 * Renders nothing while both features are off, or for people the server has no settings for (404).
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SaversNotice } from "@/components/savers/ui";
import { groupChannel, notificationCopy as C, saversGroups, sellMoreGroups, type NotificationGroup } from "@/lib/notificationGroups";
import { getSaversError } from "@/lib/savers/errors";
import { getNotificationPreferences, saveNotificationPreferences } from "@/lib/saversApi";
import { SAVERS_ENABLED } from "@/lib/saversFlag";
import type { NotificationChannel, NotificationPreferences } from "@/lib/saversTypes";
import { SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";
import { cn } from "@/lib/utils";

const CHANNELS: NotificationChannel[] = ["PUSH", "EMAIL", "BOTH", "OFF"];

const TONES = {
  savers: { text: "text-savers-blue", on: "border-savers-blue bg-savers-blue-tint text-savers-blue", ring: "focus-visible:ring-savers-blue/40" },
  sellMore: { text: "text-sell-more", on: "border-sell-more bg-sell-more-tint text-sell-more", ring: "focus-visible:ring-sell-more/40" },
} as const;
type Tone = (typeof TONES)[keyof typeof TONES];

type Channels = Record<string, NotificationChannel>;
type Change = (types: string[], channel: NotificationChannel) => void;

export function NotificationChoices({
  savers = true,
  frame = (choices) => choices,
}: {
  /** Growers have Sell More but not Savers. */
  savers?: boolean;
  /** Drawn around the choices, and left out together with them. */
  frame?: (choices: ReactNode) => ReactNode;
}) {
  const showSavers = SAVERS_ENABLED && savers;
  return showSavers || SELL_MORE_ENABLED ? <Choices showSavers={showSavers} frame={frame} /> : null;
}

const channelsOf = (p: NotificationPreferences): Channels => ({
  ...p.types,
  ...Object.fromEntries((p.sellMore ?? []).map((r) => [r.type, r.channel])),
});

const withChannels = (p: NotificationPreferences, next: Channels): NotificationPreferences => ({
  types: Object.fromEntries(Object.entries(p.types).map(([t, c]) => [t, next[t] ?? c])) as NotificationPreferences["types"],
  ...(p.sellMore ? { sellMore: p.sellMore.map((r) => (r.locked ? r : { ...r, channel: next[r.type] ?? r.channel })) } : {}),
});

function Choices({ showSavers, frame }: { showSavers: boolean; frame: (choices: ReactNode) => ReactNode }) {
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [failed, setFailed] = useState<"load" | "hidden" | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  /** What the server has, per type: a failed save goes back to this. */
  const saved = useRef<Channels>({});
  /** The newest click per type: an older answer must not undo it. */
  const latest = useRef<Record<string, number>>({});
  /** One save at a time, so the last click is also the last one the server gets. */
  const queue = useRef<Promise<void>>(Promise.resolve());

  const load = useCallback(
    () =>
      getNotificationPreferences().then(
        (answer) => {
          saved.current = channelsOf(answer);
          setPrefs(answer);
          setFailed(null);
        },
        // 404: not for this person. Anything else can be tried again.
        (error) => setFailed(getSaversError(error).status === 404 ? "hidden" : "load"),
      ),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  if (failed === "hidden") return null;
  if (failed === "load") {
    return frame(
      <SaversNotice
        tone="danger"
        title={C.loadFailed}
        action={
          <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
            {C.retry}
          </Button>
        }
      />,
    );
  }
  if (!prefs) {
    return frame(
      <div aria-busy="true" className="space-y-3 py-2">
        {[0, 1, 2].map((row) => (
          <span key={row} className="block h-10 animate-pulse rounded-lg bg-[#F1F0EB]" />
        ))}
      </div>,
    );
  }

  const change: Change = (types, channel) => {
    const shown = channelsOf(prefs);
    const changed = types.filter((t) => shown[t] !== channel);
    if (!changed.length) return;
    const mine = changed.map((t) => (latest.current[t] = (latest.current[t] ?? 0) + 1));
    const put = (next: Channels) => setPrefs((p) => (p ? withChannels(p, next) : p));
    const next: Channels = Object.fromEntries(changed.map((t) => [t, channel]));
    put(next);
    setSaveFailed(false);
    queue.current = queue.current.then(async () => {
      try {
        await saveNotificationPreferences({ types: next });
        Object.assign(saved.current, next);
      } catch {
        const back = changed.filter((t, i) => latest.current[t] === mine[i]);
        if (!back.length) return;
        put(Object.fromEntries(back.map((t) => [t, saved.current[t] ?? "PUSH"])));
        setSaveFailed(true);
      }
    });
  };

  const section = { open, onOpen: (key: string) => setOpen((k) => (k === key ? null : key)), onChange: change };
  const sellMore = SELL_MORE_ENABLED ? sellMoreGroups(prefs) : [];
  if (!showSavers && !sellMore.length) return null;
  return frame(
    <div className="@container space-y-4" data-testid="notification-choices">
      <p className="font-saveful text-sm text-[#6B6A65]">{C.intro}</p>
      {saveFailed ? <SaversNotice tone="danger" title={C.saveFailed} /> : null}
      <div className={cn("grid gap-5", showSavers && sellMore.length > 0 && "items-start @3xl:grid-cols-2")}>
        {showSavers ? <Section title={C.savers} tone={TONES.savers} groups={saversGroups(prefs)} {...section} /> : null}
        {sellMore.length ? <Section title={C.sellMore} tone={TONES.sellMore} groups={sellMore} {...section} /> : null}
      </div>
    </div>,
  );
}

function Section({
  title,
  tone,
  groups,
  open,
  onOpen,
  onChange,
}: {
  title: string;
  tone: Tone;
  groups: NotificationGroup[];
  open: string | null;
  onOpen: (key: string) => void;
  onChange: Change;
}) {
  return (
    <section className="min-w-0">
      <h3 className={cn("font-saveful-bold text-base", tone.text)}>{title}</h3>
      <ul className="mt-2 divide-y divide-[#EFEDE7] overflow-hidden rounded-xl border border-[#E6E2DA] bg-white">
        {groups.map((group) => (
          <li key={group.key}>
            <GroupRow group={group} tone={tone} open={open === group.key} onOpen={() => onOpen(group.key)} onChange={onChange} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function GroupRow({
  group,
  tone,
  open,
  onOpen,
  onChange,
}: {
  group: NotificationGroup;
  tone: Tone;
  open: boolean;
  onOpen: () => void;
  onChange: Change;
}) {
  const id = useId();
  const channel = groupChannel(group.rows);
  const value = group.locked ? C.always : channel ? C.channels[channel] : C.custom;
  const Icon = group.icon;
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onOpen}
        className={cn(
          "flex w-full items-center gap-3 px-4 py-3 text-left outline-none transition hover:bg-[#FAF9F5] focus-visible:ring-2 focus-visible:ring-inset",
          tone.ring,
        )}
      >
        <Icon className={cn("h-[22px] w-[22px] shrink-0", tone.text)} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-saveful-semibold text-[15px] text-[#1A1A1B]">{group.title}</span>
          <span className="block font-saveful text-[13px] leading-snug text-[#6B6A65]">{group.about}</span>
        </span>
        <span className={cn("shrink-0 font-saveful-semibold text-sm", channel === "OFF" || group.locked ? "text-[#6B6A65]" : tone.text)}>
          {value}
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-[#8A8984] transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <div id={id} hidden={!open} className="px-4 pb-4">
        {open ? <Details group={group} channel={channel} tone={tone} onChange={onChange} /> : null}
      </div>
    </>
  );
}

function Details({
  group,
  channel,
  tone,
  onChange,
}: {
  group: NotificationGroup;
  channel: NotificationChannel | null;
  tone: Tone;
  onChange: Change;
}) {
  const [single, setSingle] = useState(false);
  if (group.locked) {
    return (
      <>
        <p className="font-saveful text-[13px] text-[#6B6A65]">{C.alwaysNote}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 font-saveful text-sm text-[#1A1A1B]">
          {group.rows.map((r) => (
            <li key={r.type}>{r.label}</li>
          ))}
        </ul>
      </>
    );
  }
  return (
    <div className="space-y-3">
      <Channel label={group.title} value={channel} tone={tone} onPick={(next) => onChange(group.rows.map((r) => r.type), next)} />
      {channel ? null : <p className="font-saveful text-[13px] text-[#6B6A65]">{C.customNote}</p>}
      {group.rows.length > 1 ? (
        <button
          type="button"
          aria-expanded={single}
          onClick={() => setSingle((s) => !s)}
          className={cn("rounded py-1 font-saveful-semibold text-sm outline-none hover:underline focus-visible:ring-2", tone.text, tone.ring)}
        >
          {single ? C.hide : C.customise}
        </button>
      ) : null}
      {single ? (
        <ul className="divide-y divide-[#EFEDE7] border-t border-[#EFEDE7]">
          {group.rows.map((r) => (
            <li key={r.type} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <span className="font-saveful text-sm text-[#1A1A1B]">{r.label}</span>
              <Channel label={r.label} value={r.channel} tone={tone} onPick={(next) => onChange([r.type], next)} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Channel({
  label,
  value,
  tone,
  onPick,
}: {
  label: string;
  value: NotificationChannel | null;
  tone: Tone;
  onPick: (channel: NotificationChannel) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {CHANNELS.map((channel) => {
        const on = channel === value;
        return (
          <button
            key={channel}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(channel)}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 font-saveful-semibold text-[13px] outline-none transition focus-visible:ring-2",
              tone.ring,
              on ? tone.on : "border-[#DAD7CF] bg-white text-[#4F4E4A] hover:border-[#BDB9AF]",
            )}
          >
            {C.channels[channel]}
            {on ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
          </button>
        );
      })}
    </div>
  );
}
