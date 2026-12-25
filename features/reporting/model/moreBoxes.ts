// What the other boxes hold: Work Habits, Attendance, the student's Voice, Observations, Missing Work, Next Step and For
// the Class.
import { readClassObservations } from '../../../data-api/classObservations.ts';
import { commentBank } from '../../../data-api/commentEngine.ts';
import { readOwedWork } from '../../../data-api/commentFacts.ts';
import { readAttendance } from '../../../data-api/commentSaved.ts';
import type { Answer } from '../../../data-api/commentVoice.ts';
import type { BoxParts, FactChip, Fact } from './facts.ts';
import { linesFor, PLAIN_FACT, skillFact, skillHead, skillSaid } from './facts.ts';
import type { ClassLineKind } from './classLines.ts';
import { lineFor, lineOfClass, LINE_STEPS } from './classLines.ts';
import type { Desk } from './desk.ts';
import { countRated, habitNames, habitsIn, habitSwitch, ratingOf, ratingWord, STOPS } from './habits.ts';
import type { Line, Sheet } from './lines.ts';
import { inList } from './lines.ts';
import type { BoxKey } from './parts.ts';
import { quotable } from './quotes.ts';

function habitsBox({ desk }: Sheet, mine: readonly Line[]): BoxParts {
  const rated = countRated(desk);
  const names = habitNames();
  const firstIn = ({ at }: Line) => {
    const row = desk.rows[at];
    return row ? habitsIn(row)[0] : undefined;
  };
  return {
    head: rated === names.length ? 'Six Ratings' : `${rated} of ${names.length} Rated`,
    facts: names.map(({ key, name, tip }): Fact => {
      const rating = ratingOf(desk, key);
      return {
        ...PLAIN_FACT,
        id: `habit:${key}`,
        name,
        tip,
        value: rating ? ratingWord(rating) : 'Not Rated',
        lines: inList(mine.filter(line => firstIn(line) === key)),
        habit: { key, rating, isIn: habitSwitch(desk, key) },
      };
    }),
  };
}

function attendanceBox({ desk }: Sheet, mine: readonly Line[]): BoxParts {
  const { absences, lates } = readAttendance(desk.place);
  const isEntered = absences !== null || lates !== null;
  const say = !mine.length && isEntered ? ({ box: 'attendance', fact: '' } as const) : null;
  return {
    head: isEntered ? `${absences ?? 0} Absent · ${lates ?? 0} Late` : 'Not Entered',
    facts: [{ ...PLAIN_FACT, id: 'attendance', name: 'Attendance So Far This Year', say, lines: inList(mine) }],
  };
}

const ANSWER_NAMES: Readonly<Record<Answer['key'], string>> = {
  goal: 'Goal',
  good: 'Good at',
  hard: 'Hard right now',
  better: 'Wants to get better at',
  learns: 'Learns best',
  private: 'To you only',
};

const inQuotes = (text: string): string => `“${text.replace(/[“”"]/g, '')}”`;

function answerFact(answer: Answer, { desk }: Sheet, mine: readonly Line[]): Fact {
  const { key, text, standing, isPrivate } = answer;
  const lines = mine.filter(({ at }) => desk.rows[at]?.words === key);
  const plain = text.replace(/[“”"]/g, '').replace(/[.\s]+$/, '');
  const isSaid = !isPrivate && (lines.length > 0 || desk.rows.some(row => row.text.includes(plain)));
  const chip: FactChip = isPrivate ? { text: 'Private', look: 'plain' } : { text: 'In the Comment', look: 'said' };
  return {
    ...PLAIN_FACT,
    id: `voice:${key}`,
    name: ANSWER_NAMES[key],
    quote: inQuotes(text) + (standing && ` · ${standing}`),
    chips: isPrivate || isSaid ? [chip] : [],
    say: quotable(answer) && !lines.length ? { box: 'voice', fact: key } : null,
    sayName: 'Quote This',
    lines,
  };
}

function voiceBox(sheet: Sheet, mine: readonly Line[]): BoxParts {
  const { answers } = sheet.desk;
  const hasGoal = answers.some(({ key }) => key === 'goal');
  const none: Fact = { ...PLAIN_FACT, id: 'voice:goal', name: ANSWER_NAMES.goal, quote: 'Not set yet' };
  return {
    head: hasGoal ? 'Goal Check-In' : answers.length ? 'About Me' : 'No Answers Yet',
    facts: [...(hasGoal ? [] : [none]), ...answers.map(answer => answerFact(answer, sheet, mine))],
  };
}

function missingBox({ desk }: Sheet, mine: readonly Line[]): BoxParts {
  const { classId, studentId, report } = desk.place;
  const owed = readOwedWork(classId, studentId, String(report));
  const count = owed.filter(({ isMissing }) => isMissing).length;
  const { total } = desk.facts.record;
  const head = count ? `${count} Missing` : 'None Missing';
  if (!owed.length && !mine.length) return { head, facts: [] };
  const fact: Fact = {
    ...PLAIN_FACT,
    id: 'missing',
    name: 'Not Handed In',
    chips: [{ text: `${count} of ${total}`, look: 'plain' }],
    bar: total ? count / total : 0,
    say: !mine.length && count ? { box: 'missing', fact: '' } : null,
    lines: inList(mine),
  };
  return { head, facts: [fact] };
}

const MOST_STEPS = 6;

function nextBox(sheet: Sheet, mine: readonly Line[]): BoxParts {
  const { desk } = sheet;
  const low = habitNames()
    .map(habit => ({ ...habit, rating: ratingOf(desk, habit.key) }))
    .filter(({ rating }) => rating > 0 && rating < STOPS)
    .sort((a, b) => a.rating - b.rating);
  const skills = desk.facts.comps
    .filter(({ level }) => level > 0)
    .sort((a, b) => a.level - b.level)
    .slice(0, MOST_STEPS);
  const lines = linesFor(mine, sheet, [
    ...low.map(({ key }) => `habit:${key}`),
    ...skills.map(({ id }) => `comp:${id}`),
  ]);
  const chosen = commentBank().nextSkillOf(desk.facts)?.comp;
  return {
    head: skillHead(desk, mine.length ? skillSaid(desk, mine) : chosen),
    facts: [
      ...low.map(({ key, name, rating }, i): Fact => {
        const chips: readonly FactChip[] = [{ text: 'Work Habit', look: 'plain' }];
        return { ...PLAIN_FACT, id: `low:${key}`, name, chips, value: ratingWord(rating), lines: lines[i] ?? [] };
      }),
      ...skills.map((skill, i) => skillFact(sheet, skill, 'next', lines[low.length + i] ?? [])),
    ],
  };
}

const LINE_NAMES: Readonly<Record<ClassLineKind, string>> = {
  language: 'Language Goals',
  support: 'Support Line',
  late: 'Late Work Line',
  closing: 'Closing Sentence',
};

/** Whether Say This may put the line in: the late work line follows missing work. */
export const mayUseLine = (desk: Desk, kind: ClassLineKind): boolean =>
  lineFor(desk, kind) !== '' && (kind !== 'late' || desk.facts.notHandedIn.count > 0);

function classBox({ desk }: Sheet, mine: readonly Line[]): BoxParts {
  const kinds: readonly ClassLineKind[] = ['language', 'support', 'late', 'closing'];
  const facts = kinds
    .filter(kind => kind !== 'language' || desk.path === 'language_goals')
    .map((kind): Fact => {
      const lines = inList(mine.filter(({ at }) => desk.rows[at]?.step === LINE_STEPS[kind]));
      const quote = kind === 'late' || kind === 'closing' ? lineOfClass(desk, kind) : lineFor(desk, kind);
      return { ...PLAIN_FACT, id: `class:${kind}`, name: LINE_NAMES[kind], quote, lines, classLine: kind };
    });
  return { head: '', facts };
}

export function otherBox(sheet: Sheet, key: BoxKey, mine: readonly Line[]): BoxParts {
  if (key === 'habits') return habitsBox(sheet, mine);
  if (key === 'attendance') return attendanceBox(sheet, mine);
  if (key === 'voice') return voiceBox(sheet, mine);
  if (key === 'missing') return missingBox(sheet, mine);
  if (key === 'next') return nextBox(sheet, mine);
  if (key === 'class') return classBox(sheet, mine);
  if (key !== 'observations') return { head: '', facts: [] };
  const { classId, studentId } = sheet.desk.place;
  const count = readClassObservations(classId).filter(note => note.studentId === studentId).length;
  return { head: count ? `${count} So Far This Year` : 'None Yet', facts: [] };
}
