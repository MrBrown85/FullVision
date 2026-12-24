// Student cards: whose are to be made, what each says, what is asked first, and what became of a press.
import type { StudentCard, CardAsk, MadeCard, UntilDays } from '../../../data-api/cards.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { PAGE_LABELS } from './pageLabels.ts';

/** "Nov 12". '' for no day. */
export function shortDay(day: string): string {
  const at = new Date(/^\d{4}-\d{2}-\d{2}$/.test(day) ? `${day}T12:00:00` : day);
  return Number.isNaN(at.getTime()) ? '' : at.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
}

type Cards = readonly StudentCard[];
type Students = readonly PageStudent[];

export const cardFor = (cards: Cards, { id }: PageStudent): StudentCard | null =>
  cards.find(({ studentId }) => studentId === id) ?? null;

/** A student may be holding it. */
const isHandedOut = (card: StudentCard | null): boolean => Boolean(card?.printed || card?.opened);

export const askFor = (cards: Cards, students: Students): readonly CardAsk[] =>
  students.map(student => ({ studentId: student.id, replaces: cardFor(cards, student)?.id ?? null }));

/** Those with no card, or with one never printed and never opened. */
export const toMake = (cards: Cards, students: Students): Students =>
  students.filter(student => !isHandedOut(cardFor(cards, student)));
export const makeSaid = (count: number): string => `Make and Print ${count} ${count === 1 ? 'Card' : 'Cards'}`;
export const hasHandedOut = (cards: Cards, students: Students): boolean =>
  toMake(cards, students).length < students.length;

/** "Card 2 · Reissued Nov 12" */
export function cardSaid(card: StudentCard | null): string {
  if (!card) return 'No Card Yet';
  const { number, made } = card;
  const isAgain = number !== null && number > 1;
  return [number && `Card ${number}`, made && `${isAgain ? 'Reissued' : 'Made'} ${shortDay(made)}`]
    .filter(Boolean)
    .join(' · ');
}

export interface CardStatus {
  readonly words: string;
  readonly look: 'locked' | 'unprinted' | 'plain';
}
export function statusSaid(card: StudentCard | null, today: string): CardStatus {
  const plain = (words: string): CardStatus => ({ words, look: 'plain' });
  if (!card) return plain('');
  if (card.needsNew) return plain('Needs a New Card');
  if (card.until && card.until < today) return plain('Past Its Last Day');
  if (card.locked) {
    return { words: card.wrongTries ? `Locked: ${card.wrongTries} wrong tries` : 'Locked', look: 'locked' };
  }
  if (card.opened) return plain(`Last Opened ${shortDay(card.opened)}`);
  if (card.printed) return plain(`Printed ${shortDay(card.printed)}`);
  return { words: 'Not Printed', look: 'unprinted' };
}

export type FilterId = 'all' | 'questions' | 'exceptions' | 'not printed' | 'locked' | 'never opened';
interface Filter {
  readonly id: FilterId;
  readonly name: string;
  readonly none: string;
  readonly look?: 'amber' | 'red';
  readonly has: (student: PageStudent, card: StudentCard | null) => boolean;
}
const FILTERS: readonly Filter[] = [
  { id: 'all', name: 'All', none: '', has: () => true },
  {
    id: 'questions',
    name: PAGE_LABELS.questions,
    none: 'No questions are waiting for you.',
    has: ({ questions }) => questions.length > 0,
  },
  {
    id: 'exceptions',
    name: 'Grade Exceptions',
    none: 'Every student follows the class.',
    has: ({ grade, isPaused }) => grade !== 'class' || isPaused,
  },
  {
    id: 'not printed',
    name: 'Not Printed',
    none: 'Every student has a printed card.',
    look: 'amber',
    has: (_, card) => !isHandedOut(card),
  },
  {
    id: 'locked',
    name: 'Locked',
    none: 'No cards are locked.',
    look: 'red',
    has: (_, card) => Boolean(card?.locked),
  },
  {
    id: 'never opened',
    name: 'Never Opened',
    none: 'Every student with a printed card has opened it.',
    has: (_, card) => Boolean(card?.printed) && !card?.opened,
  },
];

export interface FilterChoice extends Omit<Filter, 'has'> {
  readonly students: Students;
}
/** Each filter with whom it shows. Questions needs Reflect on Feedback; Grade Exceptions, settings the server keeps. */
export const filterChoices = (
  cards: Cards,
  students: Students,
  has: { readonly questions: boolean; readonly exceptions: boolean },
): readonly FilterChoice[] =>
  FILTERS.filter(({ id }) => (id !== 'questions' || has.questions) && (id !== 'exceptions' || has.exceptions)).map(
    ({ has: isIn, ...filter }) => ({
      ...filter,
      students: students.filter(student => isIn(student, cardFor(cards, student))),
    }),
  );

/** "20 of 27 printed · 2 locked" */
export function cardsSaid(cards: Cards, students: Students): string {
  if (!students.length) return 'No students yet.';
  const locked = students.filter(student => cardFor(cards, student)?.locked).length;
  const printed = students.length - toMake(cards, students).length;
  return `${printed} of ${students.length} printed${locked ? ` · ${locked} locked` : ''}`;
}

/* Cards Work Until. */

export type UntilChoice = 'course' | 'term' | 'day';
export function untilChoice({ chosen, courseEnds, termEnds }: UntilDays): UntilChoice {
  if (!chosen || chosen === courseEnds) return 'course';
  return chosen === termEnds ? 'term' : 'day';
}
export function untilChoices(days: UntilDays): readonly { readonly id: UntilChoice; readonly name: string }[] {
  const { hasReporting, courseEnds, termEnds } = days;
  return [
    {
      id: 'course',
      name: `${hasReporting ? 'End of the Course' : 'End of the School Year'}, ${shortDay(courseEnds)}`,
    },
    ...(termEnds ? [{ id: 'term' as const, name: `End of Term, ${shortDay(termEnds)}` }] : []),
    { id: 'day', name: PAGE_LABELS.pickDay },
  ];
}
export function untilSaid(days: UntilDays): string {
  const day = shortDay(days.day);
  if (days.day < days.today) return `Cards stopped working after ${day}.`;
  const kind = untilChoice(days);
  const why =
    kind === 'term' ? ', the end of the term' : kind === 'course' && days.hasReporting ? ', the end of the course' : '';
  return `Cards work until ${day}${why}.`;
}

/* What is asked before a card stops working. */

const stopSaid = (stop: number) => (stop === 1 ? '1 card stops working now.' : `${stop} cards stop working now.`);
const firstSaid = (first: number) =>
  first === 1 ? '1 student gets their first card.' : `${first} students get their first card.`;
const said = (...lines: readonly (string | false)[]) => lines.filter(Boolean).join(' ');

/** For one student. Null when they can't be holding a card. */
export function askReplace(cards: Cards, student: PageStudent, isShown: boolean) {
  if (!isHandedOut(cardFor(cards, student))) return null;
  const { firstName } = student;
  return {
    title: `Replace ${firstName}’s Card?`,
    message: `${firstName}’s card stops working as soon as the new one is made. Everything ${firstName} has sent stays.`,
    yes: isShown ? PAGE_LABELS.replaceAndShow : PAGE_LABELS.replaceAndPrint,
    isDanger: true,
  };
}

const counts = (cards: Cards, students: Students) => {
  const stop = students.filter(student => cardFor(cards, student)).length;
  return { stop, first: students.length - stop, all: students.length };
};

/** For the students ticked. */
export function askMany(cards: Cards, students: Students, isShown: boolean) {
  const { stop, first, all } = counts(cards, students);
  const who = all === 1 ? '1 Student' : `${all} Students`;
  const title = stop
    ? all === 1
      ? 'Replace 1 Student’s Card?'
      : `Replace Cards for ${who}?`
    : `Make ${all === 1 ? 'a Card' : 'Cards'} for ${who}?`;
  return {
    title,
    message: said(stop > 0 && stopSaid(stop), first > 0 && firstSaid(first), 'Everything they have sent stays.'),
    yes: `${stop ? 'Replace' : 'Make'} and ${isShown ? 'Show' : 'Print'}`,
    isDanger: true,
  };
}

/** For everyone: New Codes for This Class. */
export function askNewCodes(cards: Cards, students: Students) {
  const { stop, first, all } = counts(cards, students);
  return {
    title: all === 1 ? 'New Code for 1 Student?' : `New Codes for All ${all} Students?`,
    message: said(
      stopSaid(stop),
      first > 0 && firstSaid(first),
      'Print the new cards and hand them out. Students can’t open their page until they have their new card.',
      'Everything they have sent stays.',
    ),
    yes: all === 1 ? 'Make 1 New Card' : `Make ${all} New Cards`,
    isDanger: true,
  };
}

/* What became of a press. */

/** The cards just made, with whom each is for. A to Z by last name, as the students come. */
export interface CardFor {
  readonly student: PageStudent;
  readonly card: MadeCard;
}
export const cardsToHandOut = (students: Students, made: readonly MadeCard[]): readonly CardFor[] =>
  students.flatMap(student =>
    made.filter(({ studentId, code }) => studentId === student.id && code).map(card => ({ student, card })),
  );

/** The list as it is after a press, before it is read again. */
export function withMade(cards: Cards, made: readonly MadeCard[], until: string, now: string): Cards {
  const fresh = made.map(({ id, studentId, number }) => ({
    id,
    studentId,
    number,
    until,
    made: now,
    printed: '',
    opened: '',
    locked: '',
    wrongTries: 0,
    needsNew: false,
  }));
  return [...cards.filter(({ studentId }) => !fresh.some(card => card.studentId === studentId)), ...fresh];
}

export const heldSaid = (count: number, isShown: boolean): string =>
  `${count === 1 ? '1 card' : `${count} cards`} ${
    isShown ? `${count === 1 ? 'was' : 'were'} shown on screen` : 'went to the printer'
  }. Print Again works until you leave this screen. After that, printing makes new codes.`;

export const notMadeSaid = (count: number): string =>
  `Could not make the ${count === 1 ? 'card' : 'cards'}. Check the connection and try again.`;

/** After a press that part failed, from the list alone: who still has the card it named, and whose card stopped with no
 * new one printed. */
export function outcomeSaid(cards: Cards, students: Students, replaced: Cards): readonly string[] {
  const now = replaced.map(was => {
    const student = students.find(({ id }) => id === was.studentId);
    const card = student ? cardFor(cards, student) : null;
    return { name: student?.name ?? '', isOld: card?.id === was.id, isUnprinted: card !== null && !isHandedOut(card) };
  });
  const old = now.filter(({ isOld }) => isOld).map(({ name }) => name);
  const stopped = now.filter(({ isOld, isUnprinted }) => !isOld && isUnprinted).map(({ name }) => name);
  const press = `Press ${makeSaid(toMake(cards, students).length)} to print`;
  return [
    old.length === 1 &&
      `1 student still has their old card: ${old[0]}. Choose their name, then replace it, to try again.`,
    old.length > 1 &&
      `${old.length} students still have their old card: ${old.join(', ')}. Choose each name, then replace it, to try again.`,
    stopped.length === 1 &&
      `1 student’s old card has stopped and the new one didn’t print: ${stopped[0]}. ${press} it.`,
    stopped.length > 1 &&
      `${stopped.length} students’ old cards have stopped and the new ones didn’t print: ${stopped.join(', ')}. ${press} them.`,
  ].filter(line => line !== false);
}
