// What a card and the edit window say of the follow-ups under a note, and what one being written may hold.
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import type { FollowUp, FollowUpKind, FollowUpWords } from '../../../data-api/followUps.ts';
import type { FollowUpId } from '../../../data-api/ids.ts';

export interface FollowUpNamed {
  readonly id: FollowUpKind;
  readonly name: string;
}

export const FOLLOW_UPS = [
  { id: 'called_home', name: 'Called Home' },
  { id: 'spoke_with_student', name: 'Spoke With Student' },
  { id: 'still_happening', name: 'Still Happening' },
  { id: 'resolved', name: 'Resolved' },
] as const satisfies readonly FollowUpNamed[];

interface FollowUpShown {
  readonly id: FollowUpId;
  readonly kind: FollowUpKind | null;
  /** "Called Home", or '' with none. */
  readonly name: string;
  /** "Nov 15", with the year when it is not this one. */
  readonly day: string;
  /** '' while the note's own words wait for Show. */
  readonly text: string;
}

export interface FollowUpsShown {
  /** "2 Follow-Ups · Last Nov 15". '' for none. */
  readonly summary: string;
  /** The oldest first. */
  readonly list: readonly FollowUpShown[];
  /** A Concern with a Resolved follow-up. */
  readonly isResolved: boolean;
}

const dated = (more: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric', ...more });
const [short, shortYear] = [dated({}), dated({ year: 'numeric' })];
const [full, fullYear] = [dated({ weekday: 'short' }), dated({ weekday: 'short', year: 'numeric' })];

const written = (day: string, today: string, [near, far]: readonly [Intl.DateTimeFormat, Intl.DateTimeFormat]) => {
  const at = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(at.getTime())) return '';
  return (day.slice(0, 4) === today.slice(0, 4) ? near : far).format(at);
};

/** "Fri, Oct 16", with the year when it is not this one. */
export const longDay = (day: string, today: string): string => written(day, today, [full, fullYear]);

export function followUpsShown(
  { followUps, type }: Pick<ClassObservation, 'followUps' | 'type'>,
  isCovered: boolean,
  today: string,
): FollowUpsShown {
  const list = followUps.map(({ id, kind, text, day }: FollowUp) => ({
    id,
    kind,
    name: FOLLOW_UPS.find(each => each.id === kind)?.name ?? '',
    day: written(day, today, [short, shortYear]),
    text: isCovered ? '' : text,
  }));
  const last = list.at(-1);
  return {
    summary: last ? `${list.length} ${list.length === 1 ? 'Follow-Up' : 'Follow-Ups'} · Last ${last.day}` : '',
    list,
    isResolved: type === 'concern' && followUps.some(({ kind }) => kind === 'resolved'),
  };
}

/** One needs a choice, or words. */
export const saysSomething = ({ kind, text }: FollowUpWords): boolean => kind !== null || text.trim() !== '';

interface DeleteAsked {
  readonly title: string;
  readonly message: string;
}

/** What to ask before a note with follow-ups is deleted. Null when it has none, and nothing is asked. */
export function deleteQuestion(count: number): DeleteAsked | null {
  if (!count) return null;
  const isOne = count === 1;
  return {
    title: `Delete this observation and its ${isOne ? 'follow-up' : `${count} follow-ups`}?`,
    message: isOne ? 'Its follow-up is deleted with it.' : 'Its follow-ups are deleted with it.',
  };
}
