// The box a bulletin is written in: what it holds, what typing, choosing and leaving do to it, and what it says. Each
// class has its own.
import type { NewBulletinFile } from '../../../data-api/bulletinFiles.ts';
import { MOST_BULLETIN_PAGES } from '../../../data-api/bulletinFiles.ts';
import type { BulletinWords, Editable, Returned } from '../../../data-api/bulletinPosts.ts';
import {
  keptBulletinWords,
  MOST_BULLETIN_WORDS,
  problemWith,
  readEditable,
  readFirstLastDay,
  readLinkableWork,
} from '../../../data-api/bulletinPosts.ts';
import { kept } from '../../../data-api/changes.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { AssessmentId, BulletinFileId, BulletinId, ClassId } from '../../../data-api/ids.ts';
import { isSame } from '../../../data-api/same.ts';
import { writtenAt } from './feed.ts';

export interface Box {
  readonly isOpen: boolean;
  readonly words: BulletinWords;
  readonly files: readonly NewBulletinFile[];
  /** How many chosen files are still being made into pages. It can't be posted without them. */
  readonly making: number;
  /** The bulletin it changes. Null for a new one. */
  readonly editing: BulletinId | null;
  /** Files of that one taken off, which go at Save. */
  readonly removed: readonly BulletinFileId[];
  /** Why the last thing asked of it was not done. */
  readonly note: string;
  /** On its way with its files: it takes no change until then. */
  readonly isBusy: boolean;
  /** The one half written when Edit was pressed on another. It is back when the edit ends. */
  readonly aside: Box | null;
}

const NO_WORDS: BulletinWords = {
  kind: 'announcement',
  text: '',
  hasLink: false,
  link: '',
  linkName: '',
  until: '',
  workId: null,
  reactionsOn: false,
};

const BLANK: Box = {
  isOpen: false,
  words: NO_WORDS,
  files: [],
  making: 0,
  editing: null,
  removed: [],
  note: '',
  isBusy: false,
  aside: null,
};

/** As the page first opens on a class: what a reload left half written is back. */
export function firstBox(classId: ClassId): Box {
  const words = keptBulletinWords(classId);
  return words ? { ...BLANK, words, isOpen: true } : BLANK;
}

const holdsWords = ({ text, link }: BulletinWords): boolean => text.trim() !== '' || link.trim() !== '';

/** Nothing would be lost by putting something else in it. */
export const isBlank = ({ editing, words, files, making }: Box): boolean =>
  !editing && !holdsWords(words) && !files.length && !making;

/** What to keep on the device: an edit's bulletin is already posted. */
export const wordsToKeep = (box: Box): BulletinWords | null => {
  const { words } = box.aside ?? box;
  return box.editing && !box.aside ? null : holdsWords(words) ? words : null;
};

export const withWords = (box: Box, more: Partial<BulletinWords>): Box => ({
  ...box,
  words: { ...box.words, ...more },
});

/** Posted, saved or cancelled: blank and shut, or what an edit set aside. */
export const ended = (box: Box): Box => box.aside ?? BLANK;

/** Filled with everything a bulletin has. */
export function editingOf(box: Box, id: BulletinId, { words }: Editable): Box {
  const half = box.editing ? box.aside : isBlank(box) ? null : { ...box, note: '' };
  return { ...BLANK, isOpen: true, words, editing: id, aside: half };
}

/** Whether Cancel loses something, so it offers Undo. */
export function losesWork(classId: ClassId, box: Box): boolean {
  if (!box.editing) return !isBlank(box);
  const was = readEditable(classId, box.editing);
  const linkShut = { hasLink: false };
  const isSameWords = was !== null && isSame({ ...box.words, ...linkShut }, { ...was.words, ...linkShut });
  return box.files.length > 0 || box.removed.length > 0 || !isSameWords;
}

/** Filled with one that came back. `isTold`: it came by itself, so the box says why it is here. */
export const returnedInto = ({ words, written, why }: Returned, today: string, isTold: boolean): Box => ({
  ...BLANK,
  isOpen: true,
  words,
  note: isTold
    ? `Your bulletin from ${writtenAt(written, today)} wasn’t posted, so its words are back in the box.${why && ` ${why}`}`
    : '',
});

/** The line under the box for one that waits to be put back. */
export const returnedWords = ({ written, why }: Returned, today: string): string =>
  `Your bulletin from ${writtenAt(written, today)} wasn’t posted.${why && ` ${why}`}`;

export interface FileInBox {
  /** Of a new one. */
  readonly key: string;
  /** Of one it already has. */
  readonly id: BulletinFileId | null;
  readonly name: string;
  /** "3 Pages" */
  readonly pages: string;
}

export interface BoxShown {
  readonly className: string;
  /** "1900 of 2000", near the most and past it. '' before. */
  readonly count: string;
  readonly isOver: boolean;
  /** What keeps it from being posted, once there is something in it. */
  readonly problem: string;
  readonly canPost: boolean;
  readonly files: readonly FileInBox[];
  /** A new photo, which may show a face. */
  readonly hasNewPhoto: boolean;
  /** A reminder that has been unpinned has no last day. */
  readonly hasLastDay: boolean;
  readonly firstLastDay: string;
  readonly work: readonly { readonly id: AssessmentId | 'none'; readonly name: string }[];
}

const pagesWords = (pages: number): string => `${pages} ${pages === 1 ? 'Page' : 'Pages'}`;

/** What the box has room for no more of. */
export const fits = (classId: ClassId, box: Box, pages: number): boolean =>
  keptFiles(classId, box).reduce((sum, file) => sum + file.pages, pages) +
    box.files.reduce((sum, file) => sum + file.pages, 0) <=
  MOST_BULLETIN_PAGES;

function keptFiles(classId: ClassId, { editing, removed }: Box): Editable['files'] {
  const was = editing && readEditable(classId, editing);
  return was ? was.files.filter(({ id }) => !removed.includes(id)) : [];
}

function countOf(text: string): Pick<BoxShown, 'count' | 'isOver'> {
  const length = text.trim().length;
  const over = length - MOST_BULLETIN_WORDS;
  if (over > 0) return { count: `Over by ${over} ${over === 1 ? 'character' : 'characters'}`, isOver: true };
  return { count: length >= MOST_BULLETIN_WORDS * 0.9 ? `${length} of ${MOST_BULLETIN_WORDS}` : '', isOver: false };
}

/** Everything the box says of what it holds, on the web and on the Mac. */
export function boxShown(classId: ClassId, box: Box): BoxShown {
  const { words, files, editing, making, isBusy } = box;
  const was = editing && readEditable(classId, editing);
  const keptOnes = keptFiles(classId, box);
  const pages = [...files, ...keptOnes].map(file => file.pages);
  const problem = editing && !was ? 'That bulletin is no longer there.' : problemWith(classId, words, pages);
  const count = countOf(words.text);
  // A blank new one is not wrong, and too many words are said by the count.
  const isSaid = !count.isOver && (editing !== null || !isBlank(box));
  return {
    ...count,
    className: readClass(classId)?.name ?? 'your class',
    problem: isSaid ? problem : '',
    canPost: !problem && !making && !isBusy,
    files: [
      ...keptOnes.map(({ id, name, pages: many }) => ({ key: id, id, name, pages: pagesWords(many) })),
      ...files.map(({ key, name, pages: many }) => ({ key, id: null, name, pages: pagesWords(many) })),
    ],
    hasNewPhoto: files.some(({ kind }) => kind === 'photo'),
    hasLastDay: words.kind === 'reminder' && !(was && was.isUnpinned),
    firstLastDay: readFirstLastDay(classId),
    work: workFor(classId),
  };
}

const workFor = kept((classId: ClassId): BoxShown['work'] => [
  { id: 'none', name: 'None' },
  ...readLinkableWork(classId).map(({ id, title }) => ({ id, name: title })),
]);
