// The list of who has seen a bulletin, and whom Remind reaches.
import type { WhoHasSeen } from '../../../data-api/bulletinSeen.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { withoutCardWords } from './feed.ts';

export interface SeenHead {
  readonly seen: number;
  readonly all: number;
  readonly words: string;
  /** Of 100. */
  readonly percent: number;
}

export function seenHead({ seen, notSeen }: WhoHasSeen): SeenHead {
  const all = seen.length + notSeen.length;
  return {
    seen: seen.length,
    all,
    words: notSeen.length ? 'have seen it' : 'Everyone who can see it has seen it',
    percent: all ? Math.round((100 * seen.length) / all) : 0,
  };
}

/** The names picked that have still not seen it. */
export const stillPicked = ({ notSeen }: WhoHasSeen, picked: readonly StudentId[]): readonly StudentId[] =>
  picked.filter(id => notSeen.some(each => each.id === id));

/** "Remind All 8", "Remind Them" for one alone, or "Remind 3 Students" once names are picked. */
export function remindWords(notSeen: number, picked: number): string {
  if (picked) return picked === 1 ? 'Remind 1 Student' : `Remind ${picked} Students`;
  return notSeen === 1 ? 'Remind Them' : `Remind All ${notSeen}`;
}

/** "2 students are not counted (page paused)." '' for none. */
export function pausedWords(paused: number): string {
  if (!paused) return '';
  return `${paused === 1 ? '1 student is' : `${paused} students are`} not counted (page paused).`;
}

interface SeenShown {
  readonly head: SeenHead;
  /** With two or more, Remind can be for the names picked alone. */
  readonly mayPick: boolean;
  /** Those of the names picked that have still not seen it. */
  readonly picked: readonly StudentId[];
  /** What Remind's button says. */
  readonly remind: string;
  /** '' for none, as with the next. */
  readonly paused: string;
  readonly withoutCard: string;
}

/** What the list says round its names. */
export function seenShown(who: WhoHasSeen, picked: readonly StudentId[]): SeenShown {
  const still = stillPicked(who, picked);
  return {
    head: seenHead(who),
    mayPick: who.notSeen.length > 1,
    picked: still,
    remind: remindWords(who.notSeen.length, still.length),
    paused: pausedWords(who.paused),
    withoutCard: withoutCardWords(who.withoutCard),
  };
}
