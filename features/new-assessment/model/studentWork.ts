// Student Work: what students are asked to send, how long, how late, and what they get back.
import type { HandInAsked, WorkKind, WorkOffer } from '../../../data-api/workAsked.ts';
import { KINDS } from '../../../data-api/workAsked.ts';
import type { AssessmentDraft } from './draft.ts';

const NAMES: Readonly<Record<WorkKind, string>> = {
  photos: 'Photos',
  files: 'Files',
  writing: 'Text Editor',
  recording: 'Recording',
  link: 'Link',
};

export interface KindTick {
  readonly id: WorkKind;
  readonly name: string;
  readonly isOn: boolean;
  /** It can be turned on or off now. The last one on can't be taken off. */
  readonly canChange: boolean;
}

export function kindTicks({ kinds }: HandInAsked, offer: WorkOffer): readonly KindTick[] {
  const isKept = (id: WorkKind) => id === 'photos' || id === 'writing';
  return KINDS.filter(id => offer.hasRecording || (id !== 'recording' && id !== 'link')).map(id => {
    const isOn = kinds.includes(id);
    const isLast = isOn && kinds.length === 1;
    const isAlone = offer.hasEachKind || (!isKept(id) && (id !== 'link' || kinds.includes('recording')));
    return { id, name: NAMES[id], isOn, canChange: !isLast && isAlone };
  });
}

export function withKind(work: HandInAsked, id: WorkKind, offer: WorkOffer): HandInAsked {
  const tick = kindTicks(work, offer).find(one => one.id === id);
  if (!tick?.canChange) return work;
  // An older server keeps a link only beside a recording.
  const isGone = (kind: WorkKind) => kind === id || (id === 'recording' && kind === 'link' && !offer.hasEachKind);
  const kinds = tick.isOn
    ? work.kinds.filter(kind => !isGone(kind))
    : KINDS.filter(k => k === id || work.kinds.includes(k));
  return { ...work, kinds };
}

const FIRST_MINUTES = 8;
const MOST_MINUTES = 600;
const FIRST_GROUP = 3;
const MOST_GROUP = 99;

/** One press of − or +: none is below the least, and the first number is a usual one. */
function stepped(count: number | null, by: -1 | 1, least: number, first: number, most: number): number | null {
  if (count === null) return by > 0 ? first : null;
  return count + by < least ? null : Math.min(most, count + by);
}

/** A number typed among other words. 0 for none. */
function numberIn(text: string, digits: number): number {
  return Number(text.replace(/\D/g, '').slice(0, digits));
}

export const withMinutesStep = (work: HandInAsked, by: -1 | 1): HandInAsked => ({
  ...work,
  minutes: stepped(work.minutes, by, 1, FIRST_MINUTES, MOST_MINUTES),
});

export const withMinutesTyped = (work: HandInAsked, text: string): HandInAsked => ({
  ...work,
  minutes: Math.min(MOST_MINUTES, numberIn(text, 3)) || null,
});

export const minutesWords = ({ minutes }: HandInAsked): string => (minutes === null ? 'No Limit' : `${minutes} Min`);

export const withMostStep = (work: HandInAsked, by: -1 | 1): HandInAsked => ({
  ...work,
  ownMost: stepped(work.ownMost, by, 2, FIRST_GROUP, MOST_GROUP),
});

export function withMostTyped(work: HandInAsked, text: string): HandInAsked {
  const most = numberIn(text, 2);
  return { ...work, ownMost: most >= 2 ? most : null };
}

export const mostWords = ({ ownMost }: HandInAsked): string => (ownMost === null ? 'Any Number' : `Up To ${ownMost}`);

/** The Assignment Close Date: a day closes it then, and none leaves it open. */
export const withClose = (work: HandInAsked, until: string): HandInAsked => ({
  ...work,
  until,
  late: until ? 'until' : 'keep',
});

/** A close date before the due date holds the save: the server would leave the work open without a word. */
export const isCloseEarly = ({ work, due }: Pick<AssessmentDraft, 'work' | 'due'>): boolean =>
  Boolean(due && work.takes && work.takesLate && work.late === 'until' && work.until && work.until < due);

/** The ways in on the student's card, in the order their page has them: a recording first, else the camera. */
export function peekButtons({ takes, kinds }: HandInAsked): readonly WorkKind[] {
  if (!takes) return [];
  const has = (kind: WorkKind) => kinds.includes(kind);
  const canChoose = kinds.some(kind => kind !== 'link');
  return [
    ...(has('recording') ? (['recording'] as const) : has('photos') ? (['photos'] as const) : []),
    ...(canChoose ? (['files'] as const) : []),
    ...(has('photos') && has('recording') ? (['photos'] as const) : []),
    ...(has('writing') ? (['writing'] as const) : []),
    ...(has('link') ? (['link'] as const) : []),
  ];
}

/** "Due Mon, Nov 9" */
export function dueWords(due: string): string {
  const day = new Date(`${due}T12:00:00Z`);
  const words = { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' } as const;
  return `Due ${day.toLocaleDateString('en-CA', words)}`;
}
