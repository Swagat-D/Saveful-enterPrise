/**
 * Preferred charities: copy and formatting shared by the schedule form, the picker,
 * the dashboard and the list. Strings follow docs/preferred-charities/SPEC.md §7.
 */
import type { CharityRef, CharitySummary, CollectorMode, Invitation, InvitationStatus, OpenToAllReason, PreferredError } from '@/lib/consolidated/types';

/** X7: the late-save warning shows when the list-by time is less than this away. */
export const PREFERRED_LATE_SAVE_MINUTES = 60;
/** BR3. */
export const MAX_PREFERRED_CHARITIES = 3;

export function formatDistanceKm(km: number | null | undefined): string | null {
  if (km == null || !Number.isFinite(km)) return null;
  const rounded = Math.round(km * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)} km`;
}

/** S2 row detail: "0.2 km, chilled food OK" / "0.2 km, no fridge" / "0.2 km" (X9). */
export function charityDetail(ref: Pick<CharityRef, 'distanceKm' | 'acceptsChilledFood'>): string {
  const distance = formatDistanceKm(ref.distanceKm);
  const chilled = ref.acceptsChilledFood === true ? 'chilled food OK' : ref.acceptsChilledFood === false ? 'no fridge' : null;
  return [distance, chilled].filter(Boolean).join(', ');
}

/** §7.1.9 BR12 notice. */
export function removedNotice(name: string, pointName: string): string {
  return `${name} was removed: they no longer collect from ${pointName}.`;
}

/** §7.4.1 pills. */
export function invitationPill(status: InvitationStatus): { label: string; tone: 'orange' | 'grey' | 'green' } | null {
  switch (status) {
    case 'PENDING':
      return { label: 'No reply yet', tone: 'orange' };
    case 'DECLINED':
      return { label: 'Not this time', tone: 'grey' };
    case 'ACCEPTED':
      return { label: 'Accepted', tone: 'green' };
    case 'WITHDRAWN':
      return { label: "Can't make it", tone: 'grey' };
    default:
      return null;
  }
}

/** §7.4.6: the OPENED_TO_ALL sentence, by reason. */
export function openedToAllSentence(reason: OpenToAllReason | null, opts: { listByTime: string; charityName?: string | null }): string {
  switch (reason) {
    case 'LIST_BY_TIME':
      return `No preferred charity accepted by ${opts.listByTime}, so it's open to all nearby charities.`;
    case 'ALL_DECLINED':
      return "Your preferred charities can't make it, so it's open to all nearby charities.";
    case 'HOST_OFFERED':
      return 'You offered it to all nearby charities.';
    case 'CHARITY_WITHDREW':
      return `${opts.charityName || 'Your charity'} can no longer collect, so it's open to all nearby charities.`;
    case 'NONE_ELIGIBLE':
      return "None of your preferred charities can collect any more, so it's open to all nearby charities.";
    default:
      return "It's open to all nearby charities.";
  }
}

/** The charity that withdrew, for the CHARITY_WITHDREW sentence. */
export function withdrawnCharityName(invitations: Invitation[]): string | null {
  return invitations.find((row) => row.status === 'WITHDRAWN')?.charity?.name ?? null;
}

/** §7.5 S8 chip and sub-line (AC11). null = no chip (CLOSED, or an older backend). */
/** Short line under "Open to all nearby charities" (S8 list, home cards). */
export function openedToAllSub(reason: OpenToAllReason | null | undefined): string {
  switch (reason) {
    case 'HOST_OFFERED':
      return 'You offered it to everyone';
    case 'ALL_DECLINED':
      return "Your preferred charities can't make it";
    case 'CHARITY_WITHDREW':
      return 'Your charity can no longer collect';
    case 'NONE_ELIGIBLE':
      return 'Your preferred charities can no longer collect';
    case 'LIST_BY_TIME':
      return 'No preferred charity accepted in time';
    default:
      return 'No preferred charity accepted';
  }
}

export function summaryChip(
  summary: CharitySummary | null,
  collectorMode: CollectorMode,
): { label: string; tone: 'green' | 'orange' | 'grey'; sub: string } | null {
  if (!summary) return null;
  switch (summary.stage) {
    case 'ACCEPTED':
    case 'EXCLUSIVE':
    case 'CLAIMED':
      if (!summary.charityName) return null;
      return {
        label: `${summary.charityName} will collect`,
        tone: 'green',
        sub: collectorMode === 'ANY_NEARBY' && summary.stage === 'CLAIMED' ? 'Claimed' : 'Accepted',
      };
    case 'WAITING':
      return {
        label: 'Waiting for a preferred charity',
        tone: 'orange',
        sub: summary.declined > 0 ? `${summary.asked} asked, ${summary.declined} can't make it` : `${summary.asked} asked`,
      };
    case 'ANY_NEARBY':
      return { label: 'Any nearby charity', tone: 'grey', sub: 'No preferred charity chosen' };
    case 'OPENED_TO_ALL':
      return { label: 'Any nearby charity', tone: 'grey', sub: openedToAllSub(summary.openedToAllReason) };
    default:
      return null;
  }
}

/** A friendly message for a PC_* error on the host side. */
export function preferredErrorMessage(error: PreferredError, known: CharityRef[] = []): string {
  switch (error.code) {
    case 'PC_CHARITIES_REQUIRED':
      return 'Choose at least one charity';
    case 'PC_TOO_MANY_CHARITIES':
      return `Choose up to ${MAX_PREFERRED_CHARITIES} charities.`;
    case 'PC_DUPLICATE_CHARITY_ORG':
      return 'Choose one site per charity.';
    case 'PC_CHARITY_NOT_ELIGIBLE': {
      const names = (error.siteIds || [])
        .map((id) => known.find((ref) => ref.siteId === id)?.name)
        .filter((name): name is string => Boolean(name));
      return names.length
        ? `${names.join(', ')} no longer ${names.length === 1 ? 'collects' : 'collect'} from this collection point. Choose charities again.`
        : 'A chosen charity no longer collects from this collection point. Choose charities again.';
    }
    case 'PC_LOCKED':
      return "Preferred charities can't be changed now. This collection has been published or offered to everyone.";
    default:
      return error.message || 'Please check your charities and try again.';
  }
}
