// The Observe tab's list on the iPhone: the newest first, by day. A private note's words wait for Show.
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import { coverOf, readClassObservations, readToday } from '../../../data-api/classObservations.ts';
import { readTerms } from '../../../data-api/classes.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { NewStarter, ObservationType } from '../../../data-api/observations.ts';
import { readMap } from '../../../data-api/observations.ts';
import { readStudents } from '../../../data-api/students.ts';
import { changeable, noticeOf } from './edit.ts';
import type { NoteCard } from './feed.ts';
import { cardMaker, dayName } from './feed.ts';

interface PhoneFeedAsked {
  /** Only theirs, and only of this type. Null for all. */
  readonly studentId: StudentId | null;
  readonly type: ObservationType | null;
  /** Each word is looked for on its own, in any order. */
  readonly search: string;
  /** The private notes showing, by key. */
  readonly uncovered: readonly string[];
  readonly limit: number;
}

interface PhoneFeedNote {
  readonly card: NoteCard;
  /** What can be changed of it, its words with it. While `card.isCovered` no screen says them. */
  readonly words: NewStarter;
  readonly isFromReflection: boolean;
  /** "Quoted in Report 1. Changes here show in that report." '' for none. */
  readonly notice: string;
}

interface PhoneFeedDay {
  readonly day: string;
  readonly name: string;
  readonly notes: readonly PhoneFeedNote[];
}

interface PhoneFeed {
  readonly days: readonly PhoneFeedDay[];
  readonly hasMore: boolean;
}

/** Without capitals or accents. */
const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const saidOn = ({ name, text, context, work, typeName, tags }: NoteCard): string =>
  plain([name, text, context, work, typeName, ...tags.map(tag => tag.name)].join(' '));

export function readPhoneFeed(classId: ClassId, asked: PhoneFeedAsked): PhoneFeed {
  const [students, today] = [readStudents(classId, 'lastName'), readToday(classId)];
  const inClass = new Set(students.map(({ id }) => id));
  const all = readClassObservations(classId).filter(({ studentId }) => inClass.has(studentId));
  const about = { notes: all, students, terms: readTerms(classId), map: readMap(classId), today };
  const toCard = cardMaker(about, asked.uncovered);
  const inFull = cardMaker(
    about,
    all.map(note => coverOf(note, new Set()).key),
  );
  const sought = plain(asked.search).split(/\s+/).filter(Boolean);
  const isAsked = (note: ClassObservation): boolean =>
    (!asked.studentId || note.studentId === asked.studentId) && (!asked.type || note.type === asked.type);
  const isFound = (note: ClassObservation): boolean => {
    if (!sought.length) return true;
    // A search may find hidden words. They stay hidden.
    const said = saidOn(inFull(note));
    return sought.every(word => said.includes(word));
  };
  const found = all.filter(note => isAsked(note) && isFound(note));
  const shown = found.slice(0, asked.limit);
  return {
    days: [...new Set(shown.map(({ day }) => day))].map(day => ({
      day,
      name: dayName(day, today),
      notes: shown
        .filter(note => note.day === day)
        .map(note => {
          const card = toCard(note);
          const notice = noticeOf(card.quoted)?.join(' ') ?? '';
          return { card, words: changeable(note), isFromReflection: note.isFromReflection, notice };
        }),
    })),
    hasMore: found.length > shown.length,
  };
}
