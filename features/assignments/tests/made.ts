// An assessment and a module made for a test.
import type { Assignment } from '../../../data-api/classAssignments.ts';
import { dayOf } from '../../../data-api/dayNumbers.ts';
import type { CalendarPiece } from '../model/calendarLayout.ts';
import type { Module } from '../../../data-api/competencies.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toModuleId } from '../../../data-api/ids.ts';
import type { MadeClass } from '../../../tests/helpers/made-class.ts';
import { openMadeClasses } from '../../../tests/helpers/made-class.ts';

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

const PUPILS = ['Avery', 'Blake', 'Casey', 'Devon'];
type Piece = NonNullable<MadeClass['work']>[number];
const piece = (id: string, title: string, more: Readonly<Record<string, unknown>> = {}): Piece => ({
  id,
  title,
  assigned: '2026-10-10',
  kind: 'summative',
  scoring: 'levels',
  ...more,
});
export { piece as madePieceOfWork };

/** More work and settings for the class itself. */
export interface MadeMore {
  readonly work?: readonly Piece[];
  readonly fields?: MadeClass['fields'];
  /** Competencies of the class, by their short names, which are their ids too. */
  readonly competencies?: readonly string[];
  /** Another class, with the work given and nothing else unless it says. */
  readonly beside?: Partial<MadeClass>;
  readonly more?: MadeClass['more'];
}

const WORDS = { 1: 'one', 2: 'two', 3: 'three', 4: 'four' };
const pair = (...groups: readonly (readonly string[])[]) => ({ way: 'pair', groups });
const WORK = [
  piece('points', 'Quiz', { scoring: 'points', outOf: 10 }),
  piece('done', 'Check', { scoring: 'complete', leftOut: ['s4'] }),
  piece('lab', 'Lab', { rubric: 'r1' }),
  piece('talk', 'Talk', { rubric: 'r1', ...pair(['s1', 's2']) }),
  piece('together', 'Together', pair(['s1', 's2'], ['s3', 's4'])),
  piece('plan', 'Plan', { isDraft: true, assigned: '2020-01-06' }),
  piece('read', 'Reading', { scoring: 'reading' }),
];
const LAB = {
  id: 'r1',
  name: 'Lab',
  style: 'advanced',
  rows: [
    { id: 'c1', name: 'Criterion c1', words: WORDS, boxes: [{ id: 'k1', level: 3, label: 'Fair' }] },
    { id: 'c2', name: 'Criterion c2', words: WORDS },
  ],
};

/** A class of four that holds its grades back, with work of each kind. */
export async function openMade({ work = [], fields, competencies, beside, more }: MadeMore = {}): Promise<ClassId> {
  const both = { gradingStyle: 'both', studentPage: true, sendWork: true, returns: 'on_return' };
  const own = { id: 'made', fields: { name: 'Made 8', ...both, ...fields }, students: PUPILS, rubrics: [LAB] };
  const its = { id: 'beside', fields: { name: 'Beside 8', gradingStyle: 'both' }, students: PUPILS, ...beside };
  return openMadeClasses(
    { ...own, work: [...WORK, ...work], competencies: competencies ?? [], more: more ?? [] },
    ...(beside ? [its] : []),
  );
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
