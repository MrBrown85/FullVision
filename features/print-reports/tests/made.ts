// A student's report made for a test: a Both class with two categories, a folder of two, and one competency on its own.
import { toAssessmentId, toCategoryId, toCompetencyId, toFolderId } from '../../../data-api/ids.ts';
import type { AssessmentId } from '../../../data-api/ids.ts';
import type { ReportCard, ReportCompetency, ReportWork } from '../../../data-api/reportCard.ts';
import type { FeedbackPiece } from '../../../data-api/reportFeedback.ts';
import type { ReportSaid } from '../../../data-api/reportSaid.ts';
import { openSetup } from '../model/oldSetup.ts';
import { startFrom } from '../model/setup.ts';

/** The setup by this name, with nothing changed in it. */
export const madeSetup = (id: string) => startFrom(openSetup({ saved: null, old: { quick: null, form: null } }), id);

/** A student of whom nothing is said. */
export const madeSaid = (more: Partial<ReportSaid> = {}): ReportSaid => ({
  comment: [],
  attendance: null,
  habits: [],
  focus: null,
  student: { core: [], goal: '', howItIsGoing: '', next: '', coreFrom: 'Reflection', goalFrom: 'Goal Check-In' },
  hasSignInFacts: true,
  cardsUntil: '',
  ...more,
});

export const madePiece = (id: AssessmentId, more: Partial<FeedbackPiece> = {}): FeedbackPiece => ({
  id,
  title: id,
  category: 'Labs',
  day: '2026-10-15',
  kind: 'points',
  grade: 'Proficient',
  status: '',
  comment: ['Well argued.'],
  rubric: null,
  score: '8',
  outOf: '10',
  percent: '80%',
  isComplete: null,
  recording: null,
  ...more,
});

export const LABS = toCategoryId('labs');
export const TESTS = toCategoryId('tests');

export const madeCompetency = (id: string, level: number | null): ReportCompetency => ({
  id: toCompetencyId(id),
  name: id,
  now: level ? `Word ${level} · ${level * 25}%` : '',
  word: level ? `Word ${level}` : '',
  sortsBy: level,
  ranksBy: level,
  before: '',
  beforeWord: '',
  change: '—',
  marks: [],
  bestFirst: [],
  area: { title: 'Start of Term', before: '—', change: '—', isSinceReport: false },
  iCan: '',
});

export const madeWork = (id: string, more: Partial<ReportWork> = {}): ReportWork => ({
  id: toAssessmentId(id),
  title: id,
  day: '2026-10-15',
  categoryId: LABS,
  isThisTerm: true,
  isAssessed: true,
  status: null,
  isLate: false,
  score: 'Proficient',
  outOf: '',
  percent: '75%',
  word: '',
  ...more,
});

export const madeCard = (more: Partial<ReportCard> = {}): ReportCard => ({
  gradingStyle: 'both',
  header: {
    school: 'Hill Secondary',
    className: 'Science 8',
    block: 'Block A',
    teacher: 'M. Teacher',
    preferredName: 'Ana One',
    firstName: 'Anastasia One',
    calledPreferred: 'Ana',
    calledFirst: 'Anastasia',
    studentNumber: '100200',
    term: { number: 1, name: 'Term 1', starts: '2026-09-08', ends: '2026-11-27' },
    hasStudentPage: false,
  },
  courseGrade: 'Proficient · B 75%',
  overall: 'Proficient · B 75%',
  overallBefore: { before: '', beforeWord: '', change: '—' },
  beforeTitle: 'Start of Term',
  focus: { id: toCompetencyId('Planning'), isBiggestChange: false },
  bestFirst: [],
  lowestFirst: [],
  categories: [
    { id: LABS, name: 'Labs', weight: 40, grade: 'Proficient · B 75%' },
    { id: TESTS, name: 'Tests', weight: 60, grade: '' },
  ],
  folders: [
    {
      ...madeCompetency('Inquiry', 2),
      id: toFolderId('inquiry'),
      countsAsOne: true,
      competencies: [madeCompetency('Questioning', 3), madeCompetency('Planning', 1)],
    },
  ],
  loose: [madeCompetency('Communicating', null)],
  work: [],
  benchmarks: [],
  today: '2026-12-22',
  ...more,
});
