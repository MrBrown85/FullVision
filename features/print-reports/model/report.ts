// One student's whole report: its parts as they print, in the setup's order, and the cards after it. The web page and the
// Mac app both draw what this gives, and nothing else is on the paper.
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { ReportCard, ReportCardState } from '../../../data-api/reportCard.ts';
import { readReportCard } from '../../../data-api/reportCard.ts';
import type { FeedbackObservation, FeedbackPiece } from '../../../data-api/reportFeedback.ts';
import { readReportFeedback } from '../../../data-api/reportFeedback.ts';
import type { ReportSaid } from '../../../data-api/reportSaid.ts';
import { readReportSaid } from '../../../data-api/reportSaid.ts';
import type { SavedSetup } from '../../../data-api/reportSetup.ts';
import type { Paragraph } from '../../../data-api/savedHtml.ts';
import type { AssessmentList } from './assessments.ts';
import type { ReportChoices } from './choices.ts';
import { choicesOf } from './choices.ts';
import type { StandingTable } from './competencies.ts';
import { fullDay } from './dates.ts';
import type { Fact } from './facts.ts';
import type { CategoryTable } from './grades.ts';
import { LABELS } from './labels.ts';
import type { LegendLevel } from './legend.ts';
import type { Letterhead } from './letterhead.ts';
import type { ClassKind, PartKey, WordedKey } from './partList.ts';
import type { ReportParts } from './parts.ts';
import { partsOf } from './parts.ts';
import type { AttendanceLine, HabitTable, Line, OwnWords, Progress } from './said.ts';
import { attendance, dueDay, filledIn, habitTable, nextSteps, ownWords, progress, responseIntro } from './said.ts';
import type { RowRef } from './setup.ts';
import { chosen, isAtFoot, isChosen, linesOf, partsOn, rowsOff } from './setup.ts';
import type { Words } from './wording.ts';
import { wordsOf } from './wording.ts';

/** A form the student or the family fills in, with its instruction as it prints. */
interface Form {
  readonly words: Words;
  readonly intro: string;
  readonly lines: number;
}

type Body =
  | { readonly kind: 'letterhead'; readonly letterhead: Letterhead }
  | {
      readonly kind: 'standings';
      readonly table: StandingTable;
      readonly facts: readonly Fact[];
      readonly className: string;
    }
  | { readonly kind: 'legend'; readonly levels: readonly LegendLevel[] }
  | { readonly kind: 'assessments'; readonly list: AssessmentList; readonly isTwoColumns: boolean }
  | { readonly kind: 'categories'; readonly table: CategoryTable }
  | { readonly kind: 'grade'; readonly grade: string }
  | { readonly kind: 'attendance'; readonly attendance: AttendanceLine }
  | { readonly kind: 'progress'; readonly progress: Progress }
  | { readonly kind: 'steps'; readonly steps: readonly Line[] }
  /** With no comment, this many lines to write on. */
  | { readonly kind: 'comment'; readonly paragraphs: readonly Paragraph[]; readonly lines: number }
  | { readonly kind: 'own words'; readonly words: OwnWords }
  | { readonly kind: 'blank words'; readonly called: string; readonly hasGoal: boolean }
  | { readonly kind: 'habits'; readonly table: HabitTable; readonly called: string }
  | { readonly kind: 'reflection'; readonly form: Form }
  | { readonly kind: 'text'; readonly lines: readonly string[] }
  | { readonly kind: 'student page'; readonly hasSignInFacts: boolean; readonly until: string }
  | {
      readonly kind: 'response';
      readonly form: Form;
      readonly who: string;
      readonly hasCutLine: boolean;
      readonly isAtFoot: boolean;
    };

export type PrintedPart = { readonly key: PartKey; readonly title: string } & Body;
export type PartOf<Kind extends Body['kind']> = Extract<PrintedPart, { readonly kind: Kind }>;

export interface PrintedFeedback {
  readonly pieces: readonly (FeedbackPiece & { readonly number: number | null })[];
  readonly observations: readonly FeedbackObservation[];
  /** "Science 8 · Block A · Term 1", beside the name on each of these pages. */
  readonly about: string;
  /** "Science 8 Block A", for the file's name. */
  readonly className: string;
}

export interface StudentReport {
  readonly studentId: StudentId;
  /** As the letterhead has it. */
  readonly name: string;
  /** At the top of every later side. */
  readonly continuedLine: string;
  readonly parts: readonly PrintedPart[];
  readonly feedback: PrintedFeedback;
  /** The parts on this student's report that have nothing to print. */
  readonly empty: readonly PartKey[];
  readonly hasNoComment: boolean;
  readonly hasNoAttendance: boolean;
}

export interface StudentReportRead {
  readonly state: ReportCardState;
  /** Null when there is nothing to print (data-api/reportCard.ts, ReportCardRead). */
  readonly report: StudentReport | null;
}

interface Given {
  readonly card: ReportCard;
  readonly said: ReportSaid;
  readonly parts: ReportParts;
  readonly choices: ReportChoices;
  readonly setup: SavedSetup;
  readonly studentId: StudentId;
}

/** What names a student in a line said to them: never the preferred name on a report set to the first. */
const calledOf = ({ card, choices }: Given): string =>
  choices.letterhead.name === 'first' ? card.header.calledFirst : card.header.calledPreferred;

function formOf(given: Given, key: WordedKey, lines: number): Form {
  const { setup, card } = given;
  const { teacher } = card.header;
  const words = wordsOf(key, setup.wording[key]);
  const due = key === 'parent-response' ? dueDay(String(chosen(setup, key, 'due'))) : '';
  const intro = key === 'parent-response' ? responseIntro(words, due, teacher) : words.intro;
  return { words, intro: filledIn(intro, calledOf(given), teacher, due), lines };
}

const habitRows = ({ habits }: ReportSaid): readonly RowRef[] => habits.map(({ key, name }) => ({ id: key, name }));

function habitsLeft({ said, setup, studentId }: Given): HabitTable | null {
  const table = habitTable(said, setup);
  const { byClass, byStudent } = rowsOff(setup, 'learner-dimensions', habitRows(said), studentId);
  const off = [...byClass, ...byStudent].map(({ id }) => id);
  const rows = table?.rows.filter(({ key }) => !off.includes(key)) ?? [];
  return table && rows.length ? { ...table, rows } : null;
}

type Made = (Body & { readonly title: string }) | null;

function reflection(given: Given, key: WordedKey): Made {
  const form = formOf(given, key, Number(chosen(given.setup, key, 'writeLines')) || 3);
  return { kind: 'reflection', title: form.words.title, form };
}

function response(given: Given): Made {
  const { setup, card, parts } = given;
  const key = 'parent-response';
  const form = formOf(given, key, linesOf(setup, key));
  const who = [parts.letterhead.name, card.header.className].filter(Boolean).join(' · ');
  return {
    kind: 'response',
    title: form.words.title,
    form,
    who: isChosen(setup, key, 'name') ? who : '',
    hasCutLine: isChosen(setup, key, 'cut'),
    isAtFoot: isAtFoot(setup),
  };
}

/** What each part prints. Null for one with nothing to say of this student. */
const MAKE: Readonly<Record<PartKey, (given: Given) => Made>> = {
  header: ({ parts }) => ({ kind: 'letterhead', title: '', letterhead: parts.letterhead }),
  proficiency: ({ parts: { competencies: table, facts }, card }) =>
    table && { kind: 'standings', title: LABELS.proficiency, table, facts, className: card.header.className },
  legend: ({ parts: { legend: levels } }) => (levels.length ? { kind: 'legend', title: LABELS.legend, levels } : null),
  assessments: ({ parts: { assessments: list }, choices }) =>
    list && { kind: 'assessments', title: list.title, list, isTwoColumns: choices.assessments.twoColumns },
  'category-summary': ({ parts: { categories: table } }) => table && { kind: 'categories', title: '', table },
  'course-grade': ({ parts: { courseGrade } }) => ({
    kind: 'grade',
    title: courseGrade.label,
    grade: courseGrade.grade,
  }),
  'term-attendance': ({ said, setup }) => {
    const line = attendance(said, setup);
    return line && { kind: 'attendance', title: LABELS.attendance, attendance: line };
  },
  progress: ({ card, said, setup }) => {
    const one = progress(card, said, setup);
    return one && { kind: 'progress', title: `Progress: ${one.name}`, progress: one };
  },
  'next-steps': ({ card, said, setup }) => {
    const steps = nextSteps(card, said, setup);
    return steps && { kind: 'steps', title: LABELS.nextSteps, steps };
  },
  'teacher-narrative': ({ said, setup }) => ({
    kind: 'comment',
    title: LABELS.teacherComment,
    paragraphs: said.comment,
    lines: linesOf(setup, 'teacher-narrative'),
  }),
  'self-assessment': given => {
    const [key, title, called] = ['self-assessment' as const, LABELS.selfAssessment, calledOf(given)];
    if (isChosen(given.setup, key, 'blank'))
      return { kind: 'blank words', title, called, hasGoal: isChosen(given.setup, key, 'goal') };
    const words = ownWords(given.said, called, given.setup);
    return words && { kind: 'own words', title, words };
  },
  'learner-dimensions': given => {
    const table = habitsLeft(given);
    return table && { kind: 'habits', title: LABELS.workHabits, table, called: calledOf(given) };
  },
  'student-reflection-learning': given => reflection(given, 'student-reflection-learning'),
  'student-reflection-habits': given => reflection(given, 'student-reflection-habits'),
  'text-block': ({ setup }) => {
    const [title, text] = ['title', 'text'].map(option => String(chosen(setup, 'text-block', option)).trim());
    return text ? { kind: 'text', title: title ?? '', lines: text.split('\n') } : null;
  },
  'student-page': ({ said: { hasSignInFacts, cardsUntil } }) => ({
    kind: 'student page',
    title: LABELS.studentPage,
    hasSignInFacts,
    until: cardsUntil && fullDay(cardsUntil),
  }),
  'parent-response': given => response(given),
};

function made(given: Given, key: PartKey): PrintedPart | null {
  const part = MAKE[key](given);
  return part && { ...part, key, title: given.setup.titles[key] || part.title };
}

/** The cards, without those of work left off the list or switched off, and numbered where the list is. */
function feedbackOf(given: Given, reportName: string, report: number, classId: ClassId): PrintedFeedback {
  const { setup, parts, choices, studentId, card } = given;
  const { rubrics, comments, observations } = setup.feedback;
  const { className, block } = card.header;
  const names = {
    about: [className, block, reportName].filter(Boolean).join(' · '),
    className: [className, block].filter(Boolean).join(' '),
  };
  if (!rubrics && !comments && !observations) return { pieces: [], observations: [], ...names };
  const read = readReportFeedback(classId, studentId, report);
  const hasNumbers = parts.assessments?.columns.some(({ key }) => key === 'number') ?? false;
  const numbers = new Map(parts.assessments?.groups.flatMap(({ rows }) => rows.map(row => [row.id, row.number])));
  const pieces = read.pieces
    .filter(({ id }) => !choices.assessments.leftOff.includes(id))
    .map(piece => ({ ...piece, comment: comments ? piece.comment : [], rubric: rubrics ? piece.rubric : null }))
    .filter(({ comment, rubric }) => comment.length || rubric)
    .map(piece => ({ ...piece, number: hasNumbers ? (numbers.get(piece.id) ?? null) : null }));
  return {
    pieces: choices.assessments.order === 'newest' ? pieces.reverse() : pieces,
    observations: observations ? read.observations : [],
    ...names,
  };
}

/** `report`: its number. `reportName`: what the class calls it. */
export function readStudentReport(
  classId: ClassId,
  studentId: StudentId,
  report: number,
  reportName: string,
  setup: SavedSetup,
): StudentReportRead {
  const { state, card } = readReportCard(classId, studentId, report);
  if (!card) return { state, report: null };
  const choices = choicesOf(setup, card, studentId);
  const said = readReportSaid(classId, studentId, report);
  const given = { card, said, parts: partsOf(card, reportName, choices), choices, setup, studentId };
  const keys = partsOn(setup, kindOf(card), studentId);
  const parts = keys.flatMap(key => made(given, key) ?? []);
  return {
    state,
    report: {
      studentId,
      name: given.parts.letterhead.name,
      continuedLine: given.parts.continuedLine,
      parts,
      feedback: feedbackOf(given, reportName, report, classId),
      empty: keys.filter(key => !parts.some(part => part.key === key)),
      hasNoComment: keys.includes('teacher-narrative') && !said.comment.length,
      hasNoAttendance: keys.includes('term-attendance') && !said.attendance,
    },
  };
}

export const kindOf = ({ gradingStyle, header }: ReportCard): ClassKind => ({
  gradingStyle,
  hasStudentPage: header.hasStudentPage,
});
