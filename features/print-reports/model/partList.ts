// Every part a report can have, and the choices each offers. A part's key and a choice's are the ones the class's saved
// setup has (data-api/reportSetup.ts).
import type { GradingStyle } from '../../../data-api/classes.ts';
import type { OptionValue } from '../../../data-api/reportSetup.ts';

export type PartKey =
  | 'header'
  | 'proficiency'
  | 'legend'
  | 'assessments'
  | 'category-summary'
  | 'course-grade'
  | 'term-attendance'
  | 'progress'
  | 'next-steps'
  | 'teacher-narrative'
  | 'self-assessment'
  | 'learner-dimensions'
  | 'student-reflection-learning'
  | 'student-reflection-habits'
  | 'parent-response'
  | 'text-block'
  | 'student-page';

/** The parts whose words a teacher can change. */
export type WordedKey = 'student-reflection-learning' | 'student-reflection-habits' | 'parent-response';
export type FeedbackKey = 'rubrics' | 'comments' | 'observations';

/** What a class is asked before a part or a choice is offered. */
export interface ClassKind {
  readonly gradingStyle: GradingStyle;
  readonly hasStudentPage: boolean;
}

interface Choice {
  readonly value: OptionValue;
  readonly name: string;
}

/** One thing to choose about a part. With `choices` it is one of a few, with `kind` words or a day, else on or off. */
export interface Option {
  readonly key: string;
  readonly name: string;
  readonly first: OptionValue;
  readonly choices?: readonly Choice[];
  readonly kind?: 'words' | 'long words' | 'day';
  /** Shown only while another choice of the part is, or isn't, this. */
  readonly when?:
    { readonly key: string; readonly is: OptionValue } | { readonly key: string; readonly not: OptionValue };
  readonly isOffered?: (kind: ClassKind) => boolean;
}

interface Part {
  readonly name: string;
  readonly nameIn?: (kind: ClassKind) => string;
  readonly group: PartGroup;
  readonly options?: readonly Option[];
  /** Its writing lines: how many at first, the fewest and the most. */
  readonly lines?: { readonly name: string; readonly first: number; readonly least: number; readonly most: number };
  readonly isOffered?: (kind: ClassKind) => boolean;
  /** Rows of it can be left off. */
  readonly hasRows?: boolean;
}

const GROUPS = ['Top of the Page', 'Grades', 'Comments and Student Voice', 'For Home'] as const;
export type PartGroup = (typeof GROUPS)[number];
export const PART_GROUPS: readonly PartGroup[] = GROUPS;

const isLetter = ({ gradingStyle }: ClassKind) => gradingStyle === 'letter';
const isBoth = ({ gradingStyle }: ClassKind) => gradingStyle === 'both';
const hasPercent = ({ gradingStyle }: ClassKind) => gradingStyle !== 'proficiency';
const hasPage = ({ hasStudentPage }: ClassKind) => hasStudentPage;

const onOff = (key: string, name: string, first: boolean, more: Partial<Option> = {}): Option => ({
  key,
  name,
  first,
  ...more,
});
const oneOf = (key: string, name: string, choices: readonly (readonly [OptionValue, string])[], more = {}): Option => ({
  key,
  name,
  first: choices[0]?.[0] ?? '',
  choices: choices.map(([value, choice]) => ({ value, name: choice })),
  ...more,
});

const LETTERHEAD: readonly Option[] = [
  onOff('school', 'School', true),
  onOff('teacher', 'Teacher', true),
  onOff('dates', 'Term Dates', true),
  onOff('studentNumber', 'Student Number', true),
  oneOf('name', 'Name', [
    ['preferred', 'Preferred Name'],
    ['first', 'First Name'],
  ]),
  onOff('studentPage', 'Student Page Code', false, { isOffered: hasPage }),
];

// A Letter class's Proficiency Word waits here and in ASSESSMENTS: today's page works the word out outside calc.ts.
const PROFICIENCY: readonly Option[] = [
  oneOf('rows', 'Rows', [
    ['auto', 'As Graded'],
    ['group', 'Each Folder'],
    ['each', 'Each Competency'],
  ]),
  onOff('score', 'Percent', true, { isOffered: isBoth }),
  onOff('change', 'Change', true),
  onOff('assessed', 'Assessed Count', true),
  onOff('overall', 'Overall', true),
  onOff('facts', 'Highest and Lowest Lines', true),
  oneOf('order', 'Order', [
    ['curriculum', 'Curriculum'],
    ['lowest', 'Lowest First'],
  ]),
];

const ASSESSMENTS: readonly Option[] = [
  onOff('ungraded', 'Work Not Yet Assessed', true, { when: { key: 'missingOnly', is: false } }),
  onOff('missingOnly', 'Only Missing Work', false),
  onOff('numbers', 'Numbers', false, { when: { key: 'organize', not: 'competency' } }),
  onOff('date', 'Date', true),
  onOff('category', 'Category', true, { when: { key: 'columns', is: 'one' } }),
  onOff('score', 'Score', true, { isOffered: isLetter }),
  onOff('percent', 'Percent', true, { isOffered: hasPercent }),
  onOff('catGrade', 'Category Grades', true, { when: { key: 'organize', is: 'category' } }),
  oneOf('organize', 'Organize By', [
    ['list', 'One List'],
    ['category', 'Category'],
    ['month', 'Month'],
    ['competency', 'Competency'],
  ]),
  oneOf(
    'per',
    'Per Competency',
    [
      [3, '3'],
      [5, '5'],
      [8, '8'],
    ],
    { first: 5, when: { key: 'organize', is: 'competency' } },
  ),
  oneOf('order', 'Order', [
    ['oldest', 'Oldest First'],
    ['newest', 'Newest First'],
  ]),
  oneOf('columns', 'Columns', [
    ['one', 'One'],
    ['two', 'Two'],
  ]),
  oneOf(
    'range',
    'Range',
    [
      ['last10', 'Last 10'],
      ['term', 'This Term'],
      ['all', 'Year to Date'],
    ],
    { first: 'all' },
  ),
];

const LINES_TO_WRITE_ON = oneOf(
  'writeLines',
  'Lines to Write On',
  [
    [2, '2'],
    [3, '3'],
    [4, '4'],
    [6, '6'],
  ],
  { first: 3 },
);

/** In the order a part switched on lands. */
export const PARTS: Readonly<Record<PartKey, Part>> = {
  header: { name: 'Letterhead', group: 'Top of the Page', options: LETTERHEAD },
  proficiency: { name: 'Proficiency', group: 'Grades', options: PROFICIENCY, hasRows: true },
  legend: { name: 'Proficiency Legend', group: 'Grades', isOffered: kind => !isLetter(kind) },
  assessments: { name: 'Assessments', group: 'Grades', options: ASSESSMENTS, hasRows: true },
  'category-summary': { name: 'Categories', group: 'Grades' },
  'course-grade': {
    name: 'Course Grade',
    nameIn: kind => (hasPercent(kind) ? 'Course Grade' : 'Overall Proficiency'),
    group: 'Grades',
  },
  'term-attendance': {
    name: 'Attendance',
    group: 'Grades',
    options: [
      oneOf('period', 'Period', [
        ['term', 'This Term'],
        ['year', 'Year to Date'],
      ]),
      onOff('late', 'Times Late', true),
    ],
  },
  progress: {
    name: 'Progress in One Area',
    group: 'Grades',
    options: [
      oneOf('area', 'Area', [
        ['focus', 'Focus Area'],
        ['lowest', 'Lowest Now'],
        ['highest', 'Highest Now'],
      ]),
      onOff('list', 'Every Score This Term', true),
      onOff('startNow', 'Start and Now', true),
      onOff('best', 'Best', true),
      onOff('latest', 'Latest', true),
      onOff('toward', 'Working Toward', true),
    ],
  },
  'next-steps': {
    name: 'Next Steps',
    group: 'Comments and Student Voice',
    options: [
      oneOf('areas', 'Competencies', [
        ['focus', 'Focus Area'],
        ['two', 'Focus Area and Next Lowest'],
      ]),
      onOff('latest', 'Latest Score', true),
    ],
  },
  'teacher-narrative': {
    name: 'Teacher Comment',
    group: 'Comments and Student Voice',
    lines: { name: 'Lines When Empty', first: 10, least: 3, most: 16 },
  },
  'self-assessment': {
    name: 'Core Competency Self-Assessment',
    group: 'Comments and Student Voice',
    options: [
      onOff('goal', 'Goal and Check-In', true),
      oneOf('blank', 'Print', [
        [false, 'Student’s Words'],
        [true, 'Blank to Fill In'],
      ]),
    ],
  },
  'learner-dimensions': {
    name: 'Work Habits',
    group: 'Comments and Student Voice',
    hasRows: true,
    options: [
      onOff('rated', 'Only Rated Habits', true),
      onOff('desc', 'What Each Habit Means', true),
      onOff('scale', 'What the Words Mean', true),
      onOff('student', 'Student Self-Assessment', false),
    ],
  },
  'student-reflection-learning': {
    name: 'Reflection: My Learning',
    group: 'Comments and Student Voice',
    options: [LINES_TO_WRITE_ON],
  },
  'student-reflection-habits': {
    name: 'Reflection: My Habits',
    group: 'Comments and Student Voice',
    options: [LINES_TO_WRITE_ON],
  },
  'text-block': {
    name: 'Your Own Text',
    group: 'For Home',
    options: [
      { key: 'title', name: 'Heading', first: '', kind: 'words' },
      { key: 'text', name: 'Text', first: '', kind: 'long words' },
    ],
  },
  'student-page': { name: 'Student Page', group: 'For Home', isOffered: hasPage },
  'parent-response': {
    name: 'Parent / Guardian Response',
    group: 'For Home',
    lines: { name: 'Comments Box Height', first: 3, least: 1, most: 8 },
    options: [
      oneOf('place', 'Place', [
        ['foot', 'Bottom'],
        ['follow', 'After Part Above'],
      ]),
      onOff('name', 'Student’s Name', false),
      onOff('cut', 'Cut Line', false),
      { key: 'due', name: 'Return By', first: '', kind: 'day' },
    ],
  },
};

const isPartKey = (key: string): key is PartKey => Object.hasOwn(PARTS, key);
export const partKey = (key: string): PartKey | null => (isPartKey(key) ? key : null);
export const PART_ORDER: readonly PartKey[] = Object.keys(PARTS).filter(isPartKey);

const WORDED: readonly WordedKey[] = ['student-reflection-learning', 'student-reflection-habits', 'parent-response'];
export const wordedKey = (key: PartKey): WordedKey | null => WORDED.find(each => each === key) ?? null;

/** The cards after the report. */
export const FEEDBACK: readonly { readonly key: FeedbackKey; readonly name: string }[] = [
  { key: 'rubrics', name: 'Rubrics' },
  { key: 'comments', name: 'Assessment Comments' },
  { key: 'observations', name: 'Observations' },
];

interface Setup {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly parts: readonly PartKey[];
  readonly hasFeedback: boolean;
}

/** What a class can start from. */
export const SETUPS: readonly Setup[] = [
  {
    id: 'grades',
    name: 'Grades',
    about: 'Assessments, categories and feedback pages',
    parts: ['header', 'assessments', 'category-summary', 'course-grade'],
    hasFeedback: true,
  },
  {
    id: 'report-card',
    name: 'Report Card',
    about: 'Proficiency, comment, self-assessment, response',
    parts: [
      'header',
      'proficiency',
      'legend',
      'teacher-narrative',
      'self-assessment',
      'term-attendance',
      'assessments',
      'parent-response',
    ],
    hasFeedback: true,
  },
  {
    id: 'interim-update',
    name: 'Interim Update',
    about: 'Proficiency, comment and attendance, one side',
    parts: ['header', 'proficiency', 'teacher-narrative', 'term-attendance', 'legend'],
    hasFeedback: false,
  },
  {
    id: 'conference-pack',
    name: 'Conference Pack',
    about: 'Adds next steps and work habits',
    parts: [
      'header',
      'proficiency',
      'legend',
      'teacher-narrative',
      'self-assessment',
      'next-steps',
      'learner-dimensions',
      'assessments',
      'parent-response',
    ],
    hasFeedback: true,
  },
];
