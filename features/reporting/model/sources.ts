// Where This Information Comes From: each part of the screen and of the class's report, and who it came from.
import { engine } from '../../../data-api/commentEngine.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readReflections, readReportParts } from '../../../data-api/reportParts.ts';
import type { Desk } from './desk.ts';
import { countRated } from './habits.ts';

type CommentWho = 'FullVision' | 'You' | 'Student' | 'Family';

export interface Source {
  readonly part: string;
  readonly from: string;
  readonly who: CommentWho;
}

const GRADE = 'Your gradebook: the year to date to this report’s end, with your category weights.';
const ATTENDANCE = 'Classes absent and times late, typed in by you. Optional; left out of the comment until entered.';
const COMMENT = 'Written by Generate from everything above and your class settings. You edit and approve it.';

function habitsFrom(desk: Desk): string {
  const rated = countRated(desk);
  if (rated === 6) return 'Your six ratings, Rarely to Consistently.';
  const soFar = rated ? `${engine().numberWords(rated)} of six so far` : 'none yet';
  return `Rated by you, Rarely to Consistently: ${soFar}. Only the habits you rate are used.`;
}

export const screenSources = (desk: Desk): readonly Source[] => [
  { part: 'Grade', from: GRADE, who: 'FullVision' },
  { part: 'Work Habits', from: habitsFrom(desk), who: 'You' },
  {
    part: 'Best Piece',
    from: 'The highest-marked assignment so far this year, and your note for the report on it.',
    who: 'FullVision',
  },
  { part: 'Missing Work', from: 'Assignments labelled Missing.', who: 'FullVision' },
  { part: 'Skills', from: 'Competency scores so far this year.', who: 'FullVision' },
  {
    part: 'Goal and Voice',
    from: 'Answers to About Me and the goal check-in, sent from the student’s phone.',
    who: 'Student',
  },
  { part: 'Attendance', from: ATTENDANCE, who: 'You' },
  { part: 'Teacher Comment', from: COMMENT, who: 'You' },
];

const FOCUS = 'The Focus Area: the competency that changed most since the last report.';
const STUDENT_WRITES = 'Nothing to fill in. The student writes on the printed page.';

const PRINTED: Readonly<Record<string, readonly [string, CommentWho]>> = {
  header: ['Nothing to fill in. Comes from Class Settings.', 'FullVision'],
  proficiency: ['Nothing to fill in. Comes from scores.', 'FullVision'],
  legend: ['Nothing to fill in. Same for everyone.', 'FullVision'],
  'competency-table': ['Nothing to fill in. Comes from scores.', 'FullVision'],
  assessments: ['Nothing to fill in. Each assessment and its score, from your gradebook.', 'FullVision'],
  'category-summary': ['Nothing to fill in. Comes from scores and your category weights.', 'FullVision'],
  'course-grade': [GRADE, 'FullVision'],
  'teacher-narrative': [COMMENT, 'You'],
  'term-attendance': [ATTENDANCE, 'You'],
  'next-steps': [FOCUS, 'FullVision'],
  progress: [FOCUS, 'FullVision'],
  'student-reflection-learning': [STUDENT_WRITES, 'Student'],
  'student-reflection-habits': [STUDENT_WRITES, 'Student'],
  'parent-response': ['Nothing to fill in. The family writes it.', 'Family'],
  'text-block': ['Nothing to fill in. Your text on the form, in Print Reports.', 'You'],
  'fb-rubrics': ['Nothing to fill in. Your rubrics on each assessment, on pages after the report.', 'You'],
  'fb-comments': ['Nothing to fill in. Your comments on each assessment, on pages after the report.', 'You'],
  'fb-observations': ['Nothing to fill in. Your observations this term, on pages after the report.', 'You'],
};

function printedFrom(desk: Desk, classId: ClassId, key: string): readonly [string, CommentWho] {
  if (key === 'learner-dimensions') return [habitsFrom(desk), 'You'];
  if (key === 'self-assessment') {
    const asked = readReflections(classId);
    const names = asked.length ? engine().listOfWords([...asked]) : 'The reflection and Goal Check-In';
    return [`${names}, on phones.`, 'Student'];
  }
  return PRINTED[key] ?? ['Nothing to fill in. Comes from FullVision.', 'FullVision'];
}

export interface PrintedSources {
  readonly parts: readonly Source[];
  /** "Legend · Response", '' when the report has every part. */
  readonly leftOff: string;
}

export function printedSources(desk: Desk): PrintedSources {
  const { classId } = desk.place;
  const { on, off } = readReportParts(classId);
  return {
    parts: on.map(({ key, name }) => {
      const [from, who] = printedFrom(desk, classId, key);
      return { part: name, from, who };
    }),
    leftOff: off.map(({ name }) => name).join(' · '),
  };
}
