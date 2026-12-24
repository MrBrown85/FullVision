// A student's report made for a test: a Both class with two categories, a folder of two, and one competency on its own.
import { toAssessmentId, toCategoryId, toCompetencyId, toFolderId } from '../../../data-api/ids.ts';
import type { ReportCard, ReportCompetency, ReportWork } from '../../../data-api/reportCard.ts';

export const LABS = toCategoryId('labs');
export const TESTS = toCategoryId('tests');

export const madeCompetency = (id: string, level: number | null): ReportCompetency => ({
  id: toCompetencyId(id),
  name: id,
  now: level ? `Word ${level} · ${level * 25}%` : '',
  word: level ? `Word ${level}` : '',
  sortsBy: level,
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
    studentNumber: '100200',
    term: { number: 1, name: 'Term 1', starts: '2026-09-08', ends: '2026-11-27' },
    hasStudentPage: false,
  },
  courseGrade: 'Proficient · B 75%',
  overall: 'Proficient · B 75%',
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
  today: '2026-12-22',
  ...more,
});
