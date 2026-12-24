// The Student Page tab in one answer, from the cards as the Mac holds them, and its cards and sticker sheets as they print.
import type { StudentCard, CardAsk, MadeCard, UntilDays } from '../../../data-api/cards.ts';
import { cardAddress, readUntil } from '../../../data-api/cards.ts';
import { readClassDetails } from '../../../data-api/classDetails.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { PageStudent, StudentChange } from '../../../data-api/pageStudents.ts';
import { mayChangeStudents, readPageStudents } from '../../../data-api/pageStudents.ts';
import type { PageSwitches } from '../../../data-api/pageSwitches.ts';
import { readPageSwitches } from '../../../data-api/pageSwitches.ts';
import type { CardFor, CardStatus, FilterId, UntilChoice } from '../model/cards.ts';
import {
  askFor,
  askMany,
  askNewCodes,
  askReplace,
  cardFor,
  cardSaid,
  cardsSaid,
  cardsToHandOut,
  filterChoices,
  hasHandedOut,
  makeSaid,
  notMadeSaid,
  outcomeSaid,
  shortDay,
  statusSaid,
  toMake,
  untilChoice,
  untilChoices,
  untilSaid,
  withMade,
} from '../model/cards.ts';
import type { SettingsQuestion } from '../model/moves.ts';
import { PAGE_LABELS } from '../model/pageLabels.ts';
import type { Fact } from '../model/studentPage.ts';
import {
  askReturn,
  backFrom,
  changedBy,
  changeSaid,
  doneFacts,
  exceptionsSaid,
  gradeSaid,
  lastOpenedSaid,
  pageSaid,
  seesSaid,
  sentSaid,
  wouldSee,
} from '../model/studentPage.ts';

interface PageLine {
  readonly student: PageStudent;
  readonly cardId: string;
  readonly card: string;
  readonly status: CardStatus;
  readonly isLocked: boolean;
  readonly sent: string;
  readonly grade: string;
}
interface PageFilter {
  readonly id: FilterId;
  readonly name: string;
  readonly look: string;
  readonly count: number;
}
interface UntilLine {
  readonly id: UntilChoice;
  readonly name: string;
}
interface PagePanel {
  readonly student: PageStudent;
  readonly lastOpened: string;
  readonly sees: string;
  readonly page: string;
  readonly done: readonly Fact[];
  readonly card: readonly Fact[];
}
interface StudentPageNow {
  readonly switches: PageSwitches;
  readonly classShows: boolean;
  readonly mayChange: boolean;
  /** Everyone, for Preview and for the cards. */
  readonly students: readonly PageStudent[];
  /** Null until the cards are read. */
  readonly cardsSay: string | null;
  readonly filters: readonly PageFilter[];
  readonly filter: FilterId;
  readonly lines: readonly PageLine[];
  /** Why there are no lines. */
  readonly none: string;
  /** Whom the class's Show Overall Grade doesn't reach: "Hidden for Rowan and Amara". */
  readonly exceptions: string;
  readonly wouldSee: string;
  readonly until: UntilDays;
  readonly untilSays: string;
  readonly untilOn: UntilChoice;
  readonly untils: readonly UntilLine[];
  readonly hasPassed: boolean;
  /** "Make and Print 3 Cards", '' for none. */
  readonly make: string;
  readonly hasHandedOut: boolean;
  readonly locked: number;
  readonly outcomes: readonly string[];
  readonly panel: PagePanel | null;
}

function panelOf(student: PageStudent, card: StudentCard | null, today: string): PagePanel {
  const status = statusSaid(card, today).words;
  return {
    student,
    lastOpened: lastOpenedSaid(card),
    sees: seesSaid(student),
    page: pageSaid(student),
    done: doneFacts(student).map(fact => ({ about: '', ...fact })),
    card: [
      { name: PAGE_LABELS.card, says: cardSaid(card), about: '' },
      ...(status ? [{ name: PAGE_LABELS.status, says: status, about: '' }] : []),
      ...(card?.until ? [{ name: PAGE_LABELS.worksUntilDay, says: shortDay(card.until), about: '' }] : []),
    ],
  };
}

const lineOf = (student: PageStudent, card: StudentCard | null, today: string, classShows: boolean): PageLine => ({
  student,
  cardId: card?.id ?? '',
  card: cardSaid(card),
  status: statusSaid(card, today),
  isLocked: Boolean(card?.locked),
  sent: sentSaid(student),
  grade: gradeSaid(student, classShows),
});

/** `named` is the cards the last press named, for saying what became of each. */
export function readStudentPageTab(
  classId: ClassId,
  cards: readonly StudentCard[] | null,
  filter: FilterId,
  opened: StudentId | null,
  named: readonly StudentCard[],
): StudentPageNow {
  const [switches, students, until] = [readPageSwitches(classId), readPageStudents(classId), readUntil(classId)];
  const [list, mayChange, classShows] = [cards ?? [], mayChangeStudents(classId), switches.extras?.overall === true];
  const choices = filterChoices(list, students, {
    questions: switches.extras?.reflect === true,
    exceptions: mayChange,
  });
  const chosen = choices.find(({ id }) => id === filter) ?? choices[0];
  const showOne = students.find(({ id }) => id === opened);
  const count = cards ? toMake(cards, students).length : 0;
  return {
    switches,
    classShows,
    mayChange,
    students,
    cardsSay: cards && cardsSaid(cards, students),
    filters: choices.map(({ id, name, look = '', students: those }) => ({ id, name, look, count: those.length })),
    filter: chosen?.id ?? 'all',
    lines: (chosen?.students ?? []).map(student => lineOf(student, cardFor(list, student), until.today, classShows)),
    none: chosen?.none ?? '',
    exceptions: exceptionsSaid(students, classShows),
    wouldSee: wouldSee(switches.style),
    until,
    untilSays: untilSaid(until),
    untilOn: untilChoice(until),
    untils: untilChoices(until),
    hasPassed: until.day < until.today,
    make: count ? makeSaid(count) : '',
    hasHandedOut: cards !== null && hasHandedOut(cards, students),
    locked: list.filter(card => card.locked).length,
    outcomes: cards && named.length ? outcomeSaid(cards, students, named) : [],
    panel: showOne ? panelOf(showOne, cardFor(list, showOne), until.today) : null,
  };
}

const asked = (question: { title: string; message: string; yes: string } | null): SettingsQuestion | null =>
  question && { title: question.title, words: [question.message], yes: question.yes };

/** Asked before a class stops holding grades back. Null with none waiting. */
export const askDrafts = (drafts: number): SettingsQuestion | null => asked(askReturn(drafts));

/** new: those with no card, or with one no student can be holding. one and many: replacing. codes: everyone. */
export type CardsPress = 'new' | 'one' | 'many' | 'codes';
interface CardsPlan {
  readonly asks: SettingsQuestion | null;
  readonly cards: readonly CardAsk[];
}
export function planCards(
  classId: ClassId,
  cards: readonly StudentCard[],
  press: CardsPress,
  ids: readonly StudentId[],
  isShown: boolean,
): CardsPlan {
  const students = readPageStudents(classId);
  const picked = students.filter(({ id }) => ids.includes(id));
  const [first] = picked;
  if (press === 'new') return { asks: null, cards: askFor(cards, toMake(cards, students)) };
  if (press === 'codes') return { asks: asked(askNewCodes(cards, students)), cards: askFor(cards, students) };
  const question = press === 'one' && first ? askReplace(cards, first, isShown) : askMany(cards, picked, isShown);
  return { asks: asked(question), cards: askFor(cards, picked) };
}

interface CardsMade {
  /** The list as it is after the press, before it is read again. */
  readonly cards: readonly StudentCard[];
  readonly toHandOut: readonly CardFor[];
  /** Why none was made. */
  readonly problem: string;
}
export function afterMaking(
  classId: ClassId,
  before: readonly StudentCard[],
  made: readonly MadeCard[],
  asks: number,
): CardsMade {
  const now = new Date().toISOString();
  const toHandOut = cardsToHandOut(readPageStudents(classId), made);
  const out = new Set(toHandOut.map(({ card }) => card.id));
  const cards = withMade(before, made, readUntil(classId).day, now).map(card =>
    out.has(card.id) ? { ...card, printed: now } : card,
  );
  return { cards, toHandOut, problem: toHandOut.length ? '' : notMadeSaid(asks) };
}

interface CardFaceNow {
  readonly id: string;
  readonly name: string;
  /** "Science 8 · A" */
  readonly className: string;
  /** "Card 2" */
  readonly number: string;
  /** What its QR opens. */
  readonly address: string;
  readonly noCamera: string;
  readonly code: string;
  readonly password: string;
}
/** Each card as it prints. `site` is where the students' page is. */
export function cardFaces(classId: ClassId, cards: readonly CardFor[], site: string): readonly CardFaceNow[] {
  const of = readClassDetails(classId);
  const className = [of?.name, of?.block].filter(Boolean).join(' · ');
  return cards.map(({ student, card }) => ({
    id: card.id,
    name: student.name,
    className,
    number: card.number ? `Card ${card.number}` : '',
    address: cardAddress(site, card),
    noCamera: `No camera? Go to ${site.replace(/^https?:\/\//, '')}/s and type`,
    code: card.code,
    password: card.password,
  }));
}

interface SeenBack {
  readonly ids: readonly StudentId[];
  readonly change: StudentChange;
}
interface SeenPlan {
  readonly ids: readonly StudentId[];
  readonly says: string;
  /** What puts each student back as they were. */
  readonly backs: readonly SeenBack[];
}
/** A change of what students see. Those already so are left out, and null is for none left. */
export function planSeen(classId: ClassId, ids: readonly StudentId[], change: StudentChange): SeenPlan | null {
  const changed = changedBy(
    readPageStudents(classId).filter(({ id }) => ids.includes(id)),
    change,
  );
  if (!changed.length) return null;
  return { ids: changed.map(({ id }) => id), says: changeSaid(changed, change), backs: backFrom(changed, change) };
}
