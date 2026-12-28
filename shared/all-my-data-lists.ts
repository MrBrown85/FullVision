// @ts-check
/* all-my-data-lists.ts: the sheets of rows in Download All My Data's workbook (shared/all-my-data-sheets.ts): what each is
   called, what it holds, and its columns. */

export type ListKey =
  | 'rubric'
  | 'feedback'
  | 'observations'
  | 'reports'
  | 'questionnaires'
  | 'goals'
  | 'overrides'
  | 'resources'
  | 'bulletins'
  | 'bulletinMarks'
  | 'quizRows'
  | 'quizAnswerRows';

const TEXT_WIDTH = 60;
const COL = {
  classCol: { header: 'Class', width: 22 },
  student: { header: 'Student', width: 24 },
  date: { header: 'Date', width: 12, date: true },
  assessment: { header: 'Assessment', width: 32 },
  long: function (header: string): ExColumn {
    return { header: header, width: TEXT_WIDTH, wrap: true };
  },
  short: function (header: string, width: number): ExColumn {
    return { header: header, width: width || 14 };
  },
};

export const SUMMARY: Omit<ExListSheet, 'rows'> = {
  name: 'Summary',
  about:
    'Every student in every class, with the course grade as FullVision shows it and how many pieces are Missing or Late.',
  columns: [
    COL.classCol,
    COL.student,
    COL.short('Course Grade', 16),
    COL.short('Missing', 10),
    COL.short('Late', 10),
    COL.short('Withdrawn', 11),
  ],
};

/** In the file's order. One with no rows is left out. */
export const LISTS: readonly (Omit<ExListSheet, 'rows'> & { readonly key: ListKey })[] = [
  {
    name: 'Rubric Levels',
    about: 'Each criterion level on rubric work, with its Work On and Went Beyond notes.',
    columns: [
      COL.classCol,
      COL.assessment,
      COL.date,
      COL.student,
      COL.short('Criterion', 28),
      COL.short('Level', 16),
      COL.short('Figure', 8),
      COL.long('Work On'),
      COL.long('Went Beyond'),
    ],
    key: 'rubric',
  },
  {
    name: 'Feedback',
    about:
      'Overall comments and Notes for the Report on each piece of work; a row with a Competency is feedback on that competency.',
    columns: [
      COL.classCol,
      COL.assessment,
      COL.date,
      COL.student,
      COL.short('Competency', 28),
      COL.long('Comment'),
      COL.long('Note for the Report'),
    ],
    key: 'feedback',
  },
  {
    name: 'Observations',
    about: 'Every observation, oldest first, with its type, the work or competency it is linked to, and the text.',
    columns: [
      COL.date,
      COL.classCol,
      COL.student,
      COL.short('Type', 10),
      COL.short('Linked Work', 28),
      COL.short('Competency', 28),
      COL.long('Text'),
    ],
    key: 'observations',
  },
  {
    name: 'Reports',
    about:
      'Report comments by reporting term, with work habits, attendance to date and whether the comment was approved.',
    columns: [
      COL.classCol,
      COL.short('Term', 16),
      COL.student,
      COL.long('Report Comment'),
      COL.long('Work Habits'),
      COL.short('Absences', 10),
      COL.short('Lates', 8),
      COL.short('Approved', 10),
    ],
    key: 'reports',
  },
  {
    name: 'Reflections',
    about: 'Each answer a student gave on a reflection, one row per question.',
    columns: [
      COL.classCol,
      COL.student,
      COL.short('Questionnaire', 28),
      { header: 'Submitted', width: 12, date: true },
      COL.long('Question'),
      COL.long('Answer'),
    ],
    key: 'questionnaires',
  },
  {
    name: 'Goals & Reflections',
    about: 'Student goals and reflections by competency area, with the confidence a reflection gave.',
    columns: [
      COL.classCol,
      COL.student,
      COL.date,
      COL.short('Kind', 11),
      COL.short('Competency Area', 28),
      COL.long('Text'),
      COL.short('Confidence', 11),
    ],
    key: 'goals',
  },
  {
    name: 'Grade Overrides',
    about: 'Where a teacher set a competency area level by hand, the level set, the level calculated, and why.',
    columns: [
      COL.classCol,
      COL.student,
      COL.short('Competency Area', 28),
      COL.short('Level', 12),
      COL.short('Calculated', 12),
      COL.long('Reason'),
      COL.date,
    ],
    key: 'overrides',
  },
  {
    name: 'Handouts and Links',
    about:
      'The handouts and links on each assessment. A handout’s pages and a handout file (a web page, a text file or an EPUB) are not in this file.',
    columns: [
      COL.classCol,
      COL.assessment,
      COL.short('Kind', 10),
      COL.short('Name', 32),
      COL.long('Address, Pages or Size'),
    ],
    key: 'resources',
  },
  {
    name: 'Bulletins',
    about:
      'Each bulletin posted, oldest first, with its link, the names of its files and how many students have seen it. A bulletin’s files are not in this file.',
    columns: [
      COL.classCol,
      { header: 'Posted', width: 12, date: true },
      COL.short('Kind', 14),
      COL.long('Words'),
      COL.long('Link'),
      COL.short('Files', 28),
      COL.short('Pinned', 8),
      COL.short('Seen By', 10),
    ],
    key: 'bulletins',
  },
  {
    name: 'Bulletins Seen',
    about: 'Each student who has seen a bulletin, and their reaction where reactions are on.',
    columns: [
      COL.classCol,
      { header: 'Posted', width: 12, date: true },
      COL.long('Bulletin'),
      COL.student,
      COL.short('Seen', 8),
      COL.short('Reaction', 18),
    ],
    key: 'bulletinMarks',
  },
  {
    name: 'Quizzes',
    about:
      'Each question of each quiz, with its competency, its right answer and the reason given for it. This file is yours alone: the right answers never reach a student before their quiz is returned.',
    columns: [
      COL.classCol,
      COL.assessment,
      COL.short('Question', 10),
      COL.short('Kind', 14),
      COL.long('Question Words'),
      COL.long('Choices'),
      COL.short('Points', 8),
      COL.short('Competency', 30),
      COL.long('Right Answer'),
      COL.short('Tolerance', 10),
      COL.long('Why'),
    ],
    key: 'quizRows',
  },
  {
    name: 'Quiz Answers',
    about:
      'Each answer a student sent, by try, with the points and result you confirmed and the note on a written answer. A try you have not confirmed has no result.',
    columns: [
      COL.classCol,
      COL.assessment,
      COL.student,
      COL.short('Try', 6),
      { header: 'Started', width: 12, date: true },
      { header: 'Sent', width: 12, date: true },
      COL.short('Question', 10),
      COL.long('Question Words'),
      COL.long('Answer'),
      COL.short('Points', 8),
      COL.short('Result', 16),
      COL.long('Note'),
      COL.short('Confirmed Total', 16),
    ],
    key: 'quizAnswerRows',
  },
];
