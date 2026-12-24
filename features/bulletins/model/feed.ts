// The page of a class's bulletins: the pinned ones, then the rest by day, and what each card says.
import type { Bulletin, BulletinsState, Readers } from '../../../data-api/bulletins.ts';
import { readBulletins, readBulletinsState, readDeviceDay, readReaders } from '../../../data-api/bulletins.ts';
import { kept } from '../../../data-api/changes.ts';
import type { BulletinFileId, ClassId } from '../../../data-api/ids.ts';
import type { CardMenu } from './card.ts';
import { deleteMessage, menuOf } from './card.ts';

interface BulletinFileShown {
  readonly id: BulletinFileId;
  readonly name: string;
  /** "12 Pages" */
  readonly pages: string;
  /** How many of its pages show, small. */
  readonly pictures: number;
  /** "+2 more", or ''. */
  readonly more: string;
  /** What a picture is a page of. */
  readonly of: string;
}

export interface BulletinShown {
  readonly bulletin: Bulletin;
  /** "Reminder · Until Thu, Nov 19" */
  readonly label: string;
  readonly time: string;
  readonly files: readonly BulletinFileShown[];
  /** In place of who has seen it, for one no student has. */
  readonly problem: string;
  readonly menu: CardMenu;
  /** What to ask before it is deleted. */
  readonly deletes: string;
}

interface BulletinSection {
  readonly name: string;
  readonly isPinned: boolean;
  readonly cards: readonly BulletinShown[];
}

interface NoBulletins {
  readonly title: string;
  readonly hint: string;
}

export interface BulletinFeed {
  readonly sections: readonly BulletinSection[];
  /** In place of the bulletins. Null when there are some, and while they are on their way. */
  readonly empty: NoBulletins | null;
}

interface ReadersSaid {
  readonly withoutCard: string;
  readonly paused: string;
}

export interface BulletinsPage {
  readonly state: BulletinsState;
  /** Whether the class's Student Page is on, for the notice above the bulletins. */
  readonly isPageOn: boolean;
  /** Whether to offer View as Student, in every `state` (`Readers`). */
  readonly mayViewAsStudent: boolean;
  readonly readers: ReadersSaid;
  readonly feed: BulletinFeed;
}

const EMPTY: Readonly<Record<BulletinsState, NoBulletins | null>> = {
  here: { title: 'Nothing Posted Yet', hint: 'Write the first bulletin above.' },
  coming: null,
  failed: { title: 'Bulletins Didn’t Load', hint: 'Try again in a moment.' },
  missing: { title: 'Bulletins are not available yet.', hint: '' },
};

const PROBLEMS: Readonly<Record<Bulletin['state'], string>> = {
  posted: '',
  waiting: 'Not Sent Yet',
  stalled: 'Its file didn’t finish uploading. Delete it and post again.',
};

// en-CA writes "Sept", and en-US "AM".
const isoDay = new Intl.DateTimeFormat('sv-SE');
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long' });
const short = { weekday: 'short', month: 'short', day: 'numeric' } as const;
const shortDay = new Intl.DateTimeFormat('en-US', short);
const dayAndYear = new Intl.DateTimeFormat('en-US', { ...short, year: 'numeric' });
const clock = new Intl.DateTimeFormat('en-CA', { hour: 'numeric', minute: '2-digit' });

/** "Today", "Yesterday", the weekday for the last six days, then "Mon, Nov 9", with the year when it is not this one. */
function dayName(at: Date, today: string): string {
  const day = isoDay.format(at);
  const back = (Date.parse(today) - Date.parse(day)) / 86_400_000;
  if (back === 0) return 'Today';
  if (back === 1) return 'Yesterday';
  if (back > 1 && back < 7) return weekday.format(at);
  return (day.slice(0, 4) === today.slice(0, 4) ? shortDay : dayAndYear).format(at);
}

function labelOf({ kind, pinnedUntil, link, files }: Bulletin): string {
  if (kind === 'reminder')
    return pinnedUntil ? `Reminder · Until ${shortDay.format(new Date(`${pinnedUntil}T12:00`))}` : 'Reminder';
  return !link && files.length === 1 && files[0]?.kind === 'photo' ? 'Photo' : 'Announcement';
}

const PICTURES = 4;

const toFile = ({ id, kind, name, pages, hasPictures }: Bulletin['files'][number]): BulletinFileShown => ({
  id,
  name: kind === 'pdf' ? `PDF · ${name || 'PDF'}` : name || 'Photo',
  pages: `${pages} ${pages === 1 ? 'Page' : 'Pages'}`,
  pictures: hasPictures ? Math.min(PICTURES, pages) : 0,
  more: hasPictures && pages > PICTURES ? `+${pages - PICTURES} more` : '',
  of: name || 'the file',
});

function toCard(bulletin: Bulletin, day: string): BulletinShown {
  const time = clock.format(new Date(bulletin.posted));
  return {
    bulletin,
    label: labelOf(bulletin),
    time: day === 'Today' ? time : `${day} ${time}`,
    files: bulletin.files.map(toFile),
    problem: PROBLEMS[bulletin.state],
    menu: menuOf(bulletin),
    deletes: deleteMessage(bulletin),
  };
}

/** `bulletins` in the door's order. `today`: "2026-11-17". Those not sent yet show whether or not the others came. */
export function feedOf(state: BulletinsState, bulletins: readonly Bulletin[], today: string): BulletinFeed {
  const sections: { name: string; isPinned: boolean; cards: BulletinShown[] }[] = [];
  for (const bulletin of bulletins) {
    const { isPinned, posted } = bulletin;
    const day = dayName(new Date(posted), today);
    const name = isPinned ? 'Pinned' : day;
    if (sections.at(-1)?.name !== name) sections.push({ name, isPinned, cards: [] });
    sections.at(-1)?.cards.push(toCard(bulletin, day));
  }
  return { sections, empty: state === 'here' && bulletins.length ? null : EMPTY[state] };
}

/** '' for none. */
export const withoutCardWords = (count: number): string => (count ? `${count} Have No Card Yet` : '');

/** "4 Have No Card Yet", and "Ana Ruiz and Ben Lee Not Counted (Page Paused)". '' for none. */
export function readersWords(readers: Readers): ReadersSaid {
  const { withoutCard, paused, pausedNames } = readers;
  const isNamed = paused <= 2 && pausedNames.length === paused;
  return {
    withoutCard: withoutCardWords(withoutCard),
    paused: paused ? `${isNamed ? pausedNames.join(' and ') : paused} Not Counted (Page Paused)` : '',
  };
}

const pageOn = kept((classId: ClassId, today: string): BulletinsPage => {
  const [state, readers] = [readBulletinsState(classId), readReaders(classId)];
  const { isPageOn, mayViewAsStudent } = readers;
  return {
    state,
    isPageOn,
    mayViewAsStudent,
    readers: readersWords(readers),
    feed: feedOf(state, readBulletins(classId), today),
  };
});

/** Everything the page says of a class: one rule answers for the whole of it, on the web and on the Mac. */
export function readBulletinsPage(classId: ClassId): BulletinsPage {
  return pageOn(classId, readDeviceDay());
}

/** When one that came back was written: "12:17 p.m.", "yesterday at 12:17 p.m." or "Fri, May 1 at 12:17 p.m.". */
export function writtenAt(written: string, today: string): string {
  const at = new Date(written);
  if (Number.isNaN(at.getTime())) return '';
  const day = dayName(at, today);
  const time = clock.format(at);
  return day === 'Today' ? time : `${day === 'Yesterday' ? 'yesterday' : day} at ${time}`;
}
