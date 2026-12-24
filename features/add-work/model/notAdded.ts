// What a student's row and the foot say after Add Work, once the server has answered (Colin approved each line, Dec 23
// 2026: any change needs his yes again). shared/work-refused-words.ts, for today's app, is to have the same.
import type { WhyNotAdded } from '../../../data-api/sendWork.ts';

export interface NotAdded {
  readonly why: WhyNotAdded;
  /** For too_many_pages: how many more would fit. */
  readonly room: number;
}

const MOST = 'Not added. A piece of work can have 30 pages at most, and';
const students = (count: number): string => (count === 1 ? '1 student' : `${count} students`);

/** These stop the class, or everything: said once at the foot, not on each row. */
export const isFull = ({ why }: NotAdded): boolean => why === 'class_full' || why === 'storage_full';

/** '' when the foot says it. */
export function rowWords({ why, room }: NotAdded, first: string): string {
  switch (why) {
    case 'class_full':
    case 'storage_full':
      return '';
    case 'already_sent':
      return `Not added. Work from ${first} came in first.`;
    case 'on_paper':
      return `Not added. ${first}'s work is in on paper. Choose Replace Them to use these pages.`;
    case 'uploading':
      return `Not added. ${first}'s earlier work is still uploading. Try again when it's in.`;
    case 'nothing_sent':
      return 'Not added. The work these pages were for is gone. Try again to add them as new work.';
    case 'not_found':
      return `Not added. ${first} is no longer in this class.`;
    case 'too_many_pages':
      return room > 0
        ? `${MOST} there is room for ${room} more. Remove some files, then try again.`
        : `${MOST} ${first}'s has 30 already.`;
    case 'not_saved':
      return "Not added. The photos couldn't be saved.";
  }
}

/** Those whose row has Try Again. The others have something to choose first. */
export const mayTryAgain = ({ why, room }: NotAdded): boolean =>
  why === 'not_saved' || why === 'uploading' || why === 'nothing_sent' || (why === 'too_many_pages' && room > 0);

const FULL = {
  class_full:
    "This class has no room for more photos. To make room, use Unsubmit in the Grader on work you no longer need. It deletes that work's photos for good. Then try again.",
  storage_full: 'This computer is full. Free some space, then try again.',
} as const;

export const stillWords = (going: number): string => `${going} still being added.`;

/** "Added work for 3 students. 4 still being added. Not added for 2. Each row says why." */
export function footWords(added: number, going: number, refused: readonly NotAdded[]): string {
  const said: string[] = [];
  if (added) said.push(`Added work for ${students(added)}.`);
  if (going) said.push(added ? stillWords(going) : `Adding work for ${students(going)}.`);
  const onRows = refused.filter(each => !isFull(each)).length;
  if (onRows) {
    said.push(`Not added for ${said.length ? onRows : students(onRows)}.`);
    said.push(onRows === 1 ? 'The row says why.' : 'Each row says why.');
  }
  for (const why of ['class_full', 'storage_full'] as const) {
    const count = refused.filter(each => each.why === why).length;
    if (count) said.push(`Not added for ${students(count)}. ${FULL[why]}`);
  }
  return said.join(' ');
}
