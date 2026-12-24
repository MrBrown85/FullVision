// The cards that open a student's page. A code is made once, printed or shown, and never kept: no screen can read it again.
import { may } from './access.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import {
  _demoCardsWorkUntil,
  getCardsWorkUntil,
  listStudentCards,
  makeStudentCards,
  markStudentCardsPrinted,
  setCardsWorkUntil,
  unlockAllStudentCards,
  unlockStudentCard,
} from '../shared/data-student-cards.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { courseToday } from '../shared/data.ts';
import { getReportingTerms } from '../shared/data-courses-terms.ts';

export interface StudentCard {
  readonly id: string;
  readonly studentId: StudentId;
  /** 1 for a student's first, or null. */
  readonly number: number | null;
  /** The moments of each, '' for never. */
  readonly made: string;
  readonly printed: string;
  readonly opened: string;
  readonly locked: string;
  /** The wrong tries that locked it. */
  readonly wrongTries: number;
  /** Its last day, or ''. */
  readonly until: string;
  readonly needsNew: boolean;
}

const LOCKS_AFTER = 5;

function cardOf(row: unknown): StudentCard {
  const card = fieldsOf(row);
  const tries = numberOf(card['wrong_tries']) ?? 0;
  return {
    id: textOf(card['id']),
    studentId: toStudentId(card['enrollment_id']),
    number: numberOf(card['seq']) || null,
    made: textOf(card['created_at']),
    printed: textOf(card['printed_at']),
    opened: textOf(card['last_opened_at']),
    locked: textOf(card['locked_at']),
    wrongTries: tries >= LOCKS_AFTER ? tries : (numberOf(card['wrong_tries_7d']) ?? 0),
    until: textOf(card['works_until']).slice(0, 10),
    needsNew: card['needs_new'] === true,
  };
}

/** The class's cards, from the server. Null when they couldn't be read. */
export async function readCards(classId: ClassId): Promise<readonly StudentCard[] | null> {
  const { data } = fieldsOf(await listStudentCards(classId));
  return Array.isArray(data) ? data.map(cardOf) : null;
}

/** A card to make, in place of the one the list shows for the student. */
export interface CardAsk {
  readonly studentId: StudentId;
  readonly replaces: string | null;
}

export interface MadeCard {
  readonly studentId: StudentId;
  readonly id: string;
  readonly number: number | null;
  /** "K7M4-QX2P". '' when it was made and its code was lost on the way: it has to be made again. */
  readonly code: string;
  /** Only for a student with no birthday or number on file. */
  readonly password: string;
}

/** The most students one request takes. */
const BATCH = 250;

/** Makes the cards, a batch at a time, and stops as soon as one gets no answer or the screen has gone. Only those made
 * are given back: whatever is missing was refused, or isn't known. */
export async function makeCards(
  classId: ClassId,
  asks: readonly CardAsk[],
  isStillHere: () => boolean,
): Promise<readonly MadeCard[]> {
  if (!may(classId, 'manage')) return [];
  const made: MadeCard[] = [];
  for (let at = 0; at < asks.length && isStillHere(); at += BATCH) {
    const batch = asks.slice(at, at + BATCH).map(ask => ({ enrollment_id: ask.studentId, replaces: ask.replaces }));
    const { data } = fieldsOf(await makeStudentCards(classId, batch));
    const results = fieldsOf(data)['results'];
    if (!Array.isArray(results)) break;
    for (const each of listOf(results).map(fieldsOf)) {
      if (each['result'] !== 'made' || !each['card_id']) continue;
      made.push({
        studentId: toStudentId(each['enrollment_id']),
        id: textOf(each['card_id']),
        number: numberOf(each['seq']) || null,
        code: textOf(each['code']),
        password: textOf(each['password']),
      });
    }
  }
  return made;
}

/** The address a card's QR opens. The code sits after # so it never reaches a server's log. */
export const cardAddress = (site: string, card: MadeCard): string =>
  inDemoMode() ? `${site}/s/#demo-card${card.password && '-password'}` : `${site}/s/#${encodeURIComponent(card.code)}`;

/** A card shown on the screen has been handed out too. */
export function markPrinted(classId: ClassId, cards: readonly MadeCard[]): void {
  const ids = cards.map(({ id }) => id);
  markStudentCardsPrinted(classId, ids).catch(reportError);
}

/** `onRefused`: the server said no, so the list should be read again. */
export const unlockCard = (classId: ClassId, id: string, onRefused: () => void): void => {
  if (may(classId, 'manage')) unlockStudentCard(classId, id, onRefused).catch(reportError);
};
export const unlockCards = (classId: ClassId, onRefused: () => void): void => {
  if (may(classId, 'manage')) unlockAllStudentCards(classId, onRefused).catch(reportError);
};

/** Cards Work Until, and the days offered for it. */
export interface UntilDays {
  /** The day cards stop, as 2027-01-26. */
  readonly day: string;
  /** Null while it is the end of the course. */
  readonly chosen: string | null;
  readonly courseEnds: string;
  /** False when the class has no reporting date ahead: the course then ends on June 30. */
  readonly hasReporting: boolean;
  /** The end of the term under way, or '' when that is the course's. */
  readonly termEnds: string;
  readonly today: string;
}

export function readUntil(classId: ClassId): UntilDays {
  const { chosen, date, reporting } = getCardsWorkUntil(classId);
  const [today, courseEnds] = [courseToday(classId), _demoCardsWorkUntil(classId)];
  const [termEnds = ''] = listOf(getReportingTerms(classId))
    .map(term => textOf(fieldsOf(term)['ends_on']))
    .filter(day => day >= today)
    .sort();
  return {
    day: date,
    chosen,
    courseEnds,
    hasReporting: reporting,
    termEnds: termEnds === courseEnds ? '' : termEnds,
    today,
  };
}

/** Null goes back to the end of the course. */
export const setUntil = (classId: ClassId, day: string | null, onRefused: () => void): void => {
  if (may(classId, 'manage')) setCardsWorkUntil(classId, day, onRefused).catch(reportError);
};
