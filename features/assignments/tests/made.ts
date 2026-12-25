// An assessment and a module made for a test.
import { vi } from 'vitest';
import type { Assignment } from '../../../data-api/classAssignments.ts';
import { dayOf } from '../../../data-api/dayNumbers.ts';
import type { CalendarPiece } from '../model/calendarLayout.ts';
import type { Module } from '../../../data-api/competencies.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toModuleId } from '../../../data-api/ids.ts';
import { openFullVision } from '../../../data-api/open.ts';

const ESSAYS = { name: 'Essays', fill: '', words: '', weight: 30, isGone: false };

export const madeWork = (title: string, more: Partial<Assignment> = {}): Assignment => ({
  id: toAssessmentId(title),
  title,
  description: '',
  isDraft: false,
  moduleId: null,
  assigned: '2026-10-10',
  due: '',
  category: ESSAYS,
  scoring: 'levels',
  points: '100',
  rubric: null,
  factor: '',
  factorTimes: '1',
  coreCompetencies: [],
  together: null,
  counts: { missing: 0, toGrade: 0, toReturn: 0, returned: 0 },
  categoryId: null,
  seek: title.toLowerCase(),
  isUngraded: false,
  ...more,
});

export const madeModule = (name: string): Module => ({ id: toModuleId(name), name, colour: '' });

const PUPILS = ['Avery', 'Blake', 'Casey', 'Devon'].map((firstName, at) => ({
  id: `s${at + 1}`,
  firstName,
  lastName: `Pupil ${at + 1}`,
}));
const piece = (id: string, title: string, more: Readonly<Record<string, unknown>> = {}) => ({
  id,
  title,
  date: '2026-10-10',
  type: 'summative',
  tagIds: [],
  created: '2026-10-01',
  ...more,
});
const criterion = (id: string, checks: readonly unknown[] = []) => ({
  id,
  name: `Criterion ${id}`,
  tagIds: [],
  levels: { 1: 'one', 2: 'two', 3: 'three', 4: 'four' },
  checks,
});

/** Another class, with a rubric of the same name and the work given. */
export interface MadeBeside {
  readonly assessments: readonly ReturnType<typeof piece>[];
  readonly categories: readonly { readonly id: string; readonly name: string; readonly weight: number }[];
}
export { piece as madePieceOfWork };

/** More work and settings for the class itself. */
export interface MadeMore {
  readonly work?: readonly ReturnType<typeof piece>[];
  readonly config?: Readonly<Record<string, unknown>>;
  /** Competencies of the class, by their short names, which are their ids too. */
  readonly competencies?: readonly string[];
  /** Anything else this device holds, by its key. */
  readonly stored?: Readonly<Record<string, unknown>>;
  /** Students can send their work, while the class has its student page. */
  readonly takesWork?: boolean;
}

/** Two terms, the first ending Nov 30. */
export const TERMS = [
  { ordinal: 1, label: 'Term 1', starts_on: '2026-09-01', ends_on: '2026-11-30' },
  { ordinal: 2, label: 'Term 2', starts_on: '2026-12-01', ends_on: '2027-03-12' },
];

export const mapOf = (names: readonly string[]) => ({
  _customized: true,
  _flatVersion: 2,
  subjects: [],
  sections: [{ id: 'inquiry', name: 'Inquiry', tags: names.map(name => ({ id: name, label: name, text: name })) }],
});

const workMade = () => [
  piece('points', 'Quiz', { scoreMode: 'points', maxPoints: 10 }),
  piece('done', 'Check', { scoreMode: 'complete', maxPoints: 1, excludedStudents: ['s4'] }),
  piece('lab', 'Lab', { rubricId: 'r1' }),
  piece('talk', 'Talk', { rubricId: 'r1', collaboration: 'pair', pairs: [['s1', 's2']] }),
  piece('together', 'Together', {
    collaboration: 'pair',
    pairs: [
      ['s1', 's2'],
      ['s3', 's4'],
    ],
  }),
  piece('plan', 'Plan', { isDraft: true, date: '2020-01-06' }),
  piece('read', 'Reading', { scoreMode: 'dibels' }),
];

/** A class of four in Demo Mode, with work of each kind: once in a file, as the door opens once. */
export async function openMade(beside?: MadeBeside, more: MadeMore = {}): Promise<ClassId> {
  const keep = (part: string, value: string) =>
    // oxlint-disable-next-line no-restricted-globals -- the fixture puts a saved class there, which the door then opens
    localStorage.setItem(`gb-${part}`, value);
  const made = { id: 'made', name: 'Made 8', gradingSystem: 'both' };
  const other = { id: 'beside', name: 'Beside 8', gradingSystem: 'both' };
  keep('courses', JSON.stringify(beside ? { made, beside: other } : { made }));
  if (beside) {
    keep('students-beside', JSON.stringify(PUPILS));
    keep('assessments-beside', JSON.stringify(beside.assessments));
    keep('categories-beside', JSON.stringify(beside.categories));
  }
  keep('config', JSON.stringify({ activeCourse: 'made' }));
  keep('students-made', JSON.stringify(PUPILS));
  keep('courseconfig-made', JSON.stringify({ student_page_enabled: true, return_grades: 'on_return', ...more.config }));
  keep(
    'rubrics-made',
    JSON.stringify([
      {
        id: 'r1',
        name: 'Lab',
        style: 'advanced',
        criteria: [criterion('c1', [{ id: 'k1', level: 3, label: 'Fair', displayOrder: 0 }]), criterion('c2')],
      },
    ]),
  );
  keep('assessments-made', JSON.stringify([...workMade(), ...(more.work ?? [])]));
  if (more.competencies) keep('learningmap-made', JSON.stringify(mapOf(more.competencies)));
  if (more.takesWork) {
    vi.stubGlobal('isDemoMode', () => true); // what students send is kept on this device
    keep('student-work-made', JSON.stringify({ course: { send_work: true } }));
  }
  for (const [part, value] of Object.entries(more.stored ?? {})) keep(part, JSON.stringify(value));
  keep('demo-mode', '1');
  const opened = await openFullVision();
  if (!opened) throw new Error('The made-up class did not open.');
  return opened;
}

/** A bar on the calendar, from one day to another, or with '' to none. */
export const madePiece = (from: string, to: string, more: Partial<CalendarPiece> = {}): CalendarPiece => ({
  id: toAssessmentId(more.title ?? 'Lab'),
  title: 'Lab',
  isDraft: false,
  moduleId: '',
  colour: '',
  a: dayOf(from) ?? 0,
  hasNoAssigned: false,
  d: dayOf(to),
  close: null,
  late: 'stop',
  until: null,
  takesWork: true,
  ...more,
});
