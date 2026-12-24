import { toStudentId } from '../../../data-api/ids.ts';
import type { QuizPlan } from '../../../data-api/quizConfirm.ts';
import type { Quiz, QuizStudent } from '../../../data-api/quizzes.ts';

export const oneTry = { number: 1, points: '7 / 10', answers: [], levels: [] };

export const made = (id: string, more: Partial<QuizStudent> = {}): QuizStudent => ({
  id: toStudentId(id),
  name: `${id} Lee`,
  first: id,
  status: null,
  isSetAside: false,
  writesLater: '',
  laterDay: '',
  isReopened: false,
  isAnswering: false,
  isReturned: false,
  hasSeenMarks: false,
  hasSentFixes: false,
  tries: [oneTry],
  countedTry: 1,
  firstTry: 1,
  state: 'marked',
  toAssess: null,
  total: '7 / 10',
  levels: [],
  score: null,
  complete: null,
  ...more,
});

export const notSent = { tries: [], countedTry: null, firstTry: 0, total: '', state: 'notSent' } as const;

export const madeQuiz = (more: Partial<Quiz> = {}): Quiz => ({
  scoring: 'levels',
  counts: 'best',
  pointsBack: null,
  canShowAnswers: false,
  takesLater: true,
  waitsFor: [],
  sent: 0,
  toAssess: 0,
  students: [],
  ...more,
});

export const madePlan = (more: Partial<QuizPlan> = {}): QuizPlan => ({
  confirm: null,
  moves: [],
  changed: [],
  returning: 0,
  holds: true,
  ...more,
});
