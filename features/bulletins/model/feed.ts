// The page of a class's bulletins: the pinned ones, then the rest by day, and what each card says.
import type { Bulletin, BulletinsState, Readers } from '../../../data-api/bulletins.ts';

export interface Card extends Pick<
  Bulletin,
  'id' | 'kind' | 'words' | 'link' | 'state' | 'seen' | 'reactions' | 'work'
> {
  /** "Reminder · Until Thu, Nov 19" */
  readonly label: string;
  readonly time: string;
  readonly files: readonly { readonly name: string; readonly pages: string }[];
  /** In place of who has seen it, for one no student has. */
  readonly problem: string;
}

interface Section {
  readonly name: string;
  readonly isPinned: boolean;
  readonly cards: readonly Card[];
}

interface Empty {
  readonly title: string;
  readonly hint: string;
}

export interface Feed {
  readonly sections: readonly Section[];
  /** In place of the bulletins. Null when there are some, and while they are on their way. */
  readonly empty: Empty | null;
}

const EMPTY: Readonly<Record<BulletinsState, Empty | null>> = {
  here: { title: 'Nothing posted yet.', hint: 'Write the first bulletin above.' },
  coming: null,
  failed: { title: 'Bulletins could not be read.', hint: 'Try again in a moment.' },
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

const toFile = ({ kind, name, pages }: Bulletin['files'][number]): Card['files'][number] => ({
  name: kind === 'pdf' ? `PDF · ${name || 'PDF'}` : name || 'Photo',
  pages: `${pages} ${pages === 1 ? 'page' : 'pages'}`,
});

function toCard(bulletin: Bulletin, day: string): Card {
  const { id, kind, words, link, state, seen, reactions, work, files, posted } = bulletin;
  const time = clock.format(new Date(posted));
  return {
    id,
    kind,
    words,
    link,
    state,
    seen,
    reactions,
    work,
    label: labelOf(bulletin),
    time: day === 'Today' ? time : `${day} ${time}`,
    files: files.map(toFile),
    problem: PROBLEMS[state],
  };
}

/** `bulletins` in the door's order. `today`: "2026-11-17". */
export function feedOf(state: BulletinsState, bulletins: readonly Bulletin[], today: string): Feed {
  if (state !== 'here' || !bulletins.length) return { sections: [], empty: EMPTY[state] };
  const sections: { name: string; isPinned: boolean; cards: Card[] }[] = [];
  for (const bulletin of bulletins) {
    const { isPinned, posted } = bulletin;
    const day = dayName(new Date(posted), today);
    const name = isPinned ? 'Pinned' : day;
    if (sections.at(-1)?.name !== name) sections.push({ name, isPinned, cards: [] });
    sections.at(-1)?.cards.push(toCard(bulletin, day));
  }
  return { sections, empty: null };
}

/** "4 Have No Card Yet", and "Ana Ruiz and Ben Lee Not Counted (Page Paused)". '' for none. */
export function readersWords({ withoutCard, paused, pausedNames }: Readers) {
  const isNamed = paused <= 2 && pausedNames.length === paused;
  return {
    withoutCard: withoutCard ? `${withoutCard} Have No Card Yet` : '',
    paused: paused ? `${isNamed ? pausedNames.join(' and ') : paused} Not Counted (Page Paused)` : '',
  };
}
