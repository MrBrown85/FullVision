// The two notes over a comment that stop nothing: it says the student hands work in on time while work is missing, or it
// is too like a classmate's.
import { commentBank, engine, sentencesOf } from '../../../data-api/commentEngine.ts';
import { readClassComments, readFacts, readHeadGrade } from '../../../data-api/commentFacts.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { Desk } from './desk.ts';
import { ratingOf, ratingWord } from './habits.ts';
import { restsOn } from './parts.ts';

export interface HabitNote {
  readonly words: string;
  /** One step lower. */
  readonly lower: number;
  readonly lowerWord: string;
}

const OFTEN =
  /\b(always|usually|consistently|regularly|generally|typically|often|mostly|normally|reliably)\s+hands?\s+in\b/i;
const HABIT_STEPS = ['habits', 'habitsMore', 'habitsBuild', 'strongHabits'];

/** Whether the teacher chose Keep It, and no more work has gone missing since. */
export const isNoteSettled = ({ saved, facts }: Pick<Desk, 'saved' | 'facts'>): boolean =>
  facts.notHandedIn.count <= (saved.record?.habit_note ?? 0);

export function habitNote(desk: Desk): HabitNote | null {
  const { facts, rows } = desk;
  const rating = ratingOf(desk, 'completes');
  if (rating < 3 || !facts.notHandedIn.count || isNoteSettled(desk)) return null;
  const said = rows.find(row => HABIT_STEPS.includes(row.step ?? '') && restsOn(row, 'habit:completes'));
  if (!said) return null;
  const { subj, poss } = facts.pronouns;
  const often = OFTEN.exec(said.text)?.[1]?.toLowerCase();
  const hands = subj === 'they' ? 'hand' : 'hands';
  const claim = ['This says', subj, often, hands, 'in', poss, 'work on time.'].filter(Boolean).join(' ');
  return {
    words: `${claim} ${engine().missingSentence(facts.notHandedIn)}`,
    lower: rating - 1,
    lowerWord: ratingWord(rating - 1),
  };
}

/** Five sentences alike are too many, in the comment and in the list. */
export const TOO_ALIKE = 5;

export interface Twin {
  readonly studentId: StudentId;
  readonly name: string;
  readonly count: number;
  /** "Five" */
  readonly countWord: string;
  /** Each shared sentence's place in this comment, and in theirs. */
  readonly mine: readonly number[];
  readonly theirs: readonly number[];
}

/** The classmate whose comment shares the most with this one, five sentences or more. */
export function twinOf({ place, words }: Desk): Twin | null {
  const { classId, studentId, report } = place;
  if (!words) return null;
  const alike = commentBank()
    .nearIdentical([...readClassComments(classId, String(report))], { cid: classId, min: TOO_ALIKE })
    .find(({ a, b }) => a === studentId || b === studentId);
  const isFirst = alike?.a === studentId;
  const other = readStudents(classId, 'lastName').find(({ id }) => id === (isFirst ? alike?.b : alike?.a));
  if (!alike || !other) return null;
  const word = engine().numberWords(alike.shared);
  const [first, second] = [alike.pairs.map(([at]) => at), alike.pairs.map(([, at]) => at)];
  return {
    studentId: other.id,
    name: other.name,
    count: alike.shared,
    countWord: word.charAt(0).toUpperCase() + word.slice(1),
    mine: isFirst ? first : second,
    theirs: isFirst ? second : first,
  };
}

interface SentenceBeside {
  readonly text: string;
  readonly isShared: boolean;
}

export interface SideBySide {
  readonly name: string;
  readonly grade: string;
  readonly sentences: readonly SentenceBeside[];
}

/** The two comments, each with its grade and the sentences they share. */
export function bothComments(desk: Desk, twin: Twin): readonly [SideBySide, SideBySide] {
  const { classId, studentId, report } = desk.place;
  const sideOf = (id: StudentId, shared: readonly number[]): SideBySide => {
    const place = { classId, studentId: id, report };
    const facts = readFacts(place);
    const text = readClassComments(classId, String(report)).find(({ sid }) => sid === id)?.text ?? '';
    return {
      name: readStudents(classId, 'lastName').find(student => student.id === id)?.name ?? '',
      grade: facts ? readHeadGrade(place, facts).grade : '',
      sentences: sentencesOf(text).map((each, i) => ({ text: each, isShared: shared.includes(i) })),
    };
  };
  return [sideOf(studentId, twin.mine), sideOf(twin.studentId, twin.theirs)];
}
