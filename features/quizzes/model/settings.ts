// Evidence by Competency, and Quiz Settings: what each row says, and what one switch does to another.
import type { CompetencyId } from '../../../data-api/ids.ts';
import type { AfterDue, MadeQuestion, MadeQuiz, QuizSettings } from '../../../data-api/quizMade.ts';
import { isMadeByLevel, madePoints } from '../../../data-api/quizMadeSave.ts';
import type { QuizCompetency } from '../../../data-api/quizMaking.ts';
import type { MadeOn } from './problems.ts';

/** How many questions a level is suggested from (layer/grades/quiz.ts). */
const ENOUGH = 3;

export interface EvidenceRow {
  readonly id: CompetencyId | 'none';
  readonly name: string;
  readonly questions: number;
  readonly points: number;
  /** How many more a level needs. 0 for enough. */
  readonly needs: number;
}

const pointsIn = (questions: readonly MadeQuestion[]): number =>
  questions.reduce((sum, question) => sum + (madePoints(question) ?? 0), 0);

/** Each competency's questions that are evidence: worth points, or assessed by level. Then those that count toward none. */
export function evidenceRows(
  { questions }: MadeQuiz,
  on: MadeOn,
  competencies: readonly QuizCompetency[],
): readonly EvidenceRow[] {
  const rows = competencies.map(({ id, name }) => {
    const own = questions.filter(
      each => each.competencyId === id && (isMadeByLevel(each) || (madePoints(each) ?? 0) > 0),
    );
    const isShort = on.scoring === 'competencies' && !own.some(isMadeByLevel);
    return {
      id,
      name,
      questions: own.length,
      points: pointsIn(own),
      needs: isShort ? Math.max(0, ENOUGH - own.length) : 0,
    };
  });
  const loose = questions.filter(each => !each.competencyId || !on.competencyIds.includes(each.competencyId));
  if (!loose.length) return rows;
  return [...rows, { id: 'none', name: 'No Competency', questions: loose.length, points: pointsIn(loose), needs: 0 }];
}

/** Whether a question shows while the list is held to one competency. The open one always does. */
export const isListed = (question: MadeQuestion, only: CompetencyId | 'none' | null, on: MadeOn): boolean => {
  if (only === null) return true;
  const { competencyId } = question;
  return only === 'none' ? !competencyId || !on.competencyIds.includes(competencyId) : competencyId === only;
};

export const triesText = ({ tries, counts }: QuizSettings): string => {
  if (tries === 1) return 'One';
  return `${tries === 2 ? 'Two' : 'Unlimited'}, ${counts === 'latest' ? 'Latest' : 'Best'} Counts`;
};

export function orderText({ shufflesQuestions, shufflesChoices }: QuizSettings): string {
  if (shufflesQuestions) return shufflesChoices ? 'Shuffled' : 'Questions Shuffled';
  return shufflesChoices ? 'Choices Shuffled' : 'Not Shuffled';
}

const SHOWS = { grade: 'Grade', right: 'Grade, Right and Wrong', answers: 'Grade, Right and Wrong, Answers' } as const;
export const showsText = ({ shows, showsTotal }: QuizSettings): string => SHOWS[shows] + (showsTotal ? ', Total' : '');

const BACK = { nothing: 'On, No Points Back', half: 'On, Half Points Back', all: 'On, All Points Back' } as const;
export const correctionsText = ({ corrections }: QuizSettings, shownOn: string): string =>
  (corrections ? BACK[corrections] : 'Off') + (shownOn ? ', Answers Shown' : '');

/** `day`: the last day in words, "Dec 9". */
export function afterDueText({ afterDue }: QuizSettings, due: string, day: string): string {
  if (!due) return 'Open, No Due Date';
  return {
    stop: 'Closed',
    keep: 'Open',
    term: 'Open Until the Term Ends',
    until: day ? `Open Until ${day}` : 'Open Until',
  }[afterDue];
}

/** Open Until the Term Ends is there only for a quiz that has it. */
export function afterDueChoices({ afterDue }: QuizSettings, day: string) {
  const all: readonly { readonly id: AfterDue; readonly name: string }[] = [
    { id: 'stop', name: 'Closed' },
    { id: 'until', name: day ? `Open Until ${day}` : 'Open Until a Day You Choose' },
    { id: 'term', name: 'Open Until the Term Ends' },
    { id: 'keep', name: 'Open' },
  ];
  return all.filter(({ id }) => id !== 'term' || afterDue === 'term');
}

/** Right and Wrong off takes Right Answers, and Corrections, with it: a student fixes what was Not Right. */
export const withRightAndWrong = (settings: QuizSettings, isOn: boolean): QuizSettings =>
  isOn
    ? { ...settings, shows: settings.shows === 'grade' ? 'right' : settings.shows }
    : { ...settings, shows: 'grade', corrections: null };

/** Right Answers on brings Right and Wrong with it. */
export const withRightAnswers = (settings: QuizSettings, isOn: boolean): QuizSettings => ({
  ...settings,
  shows: isOn ? 'answers' : 'right',
});

/** Corrections start on half the points back, and show right and wrong. */
export const withCorrections = (settings: QuizSettings, isOn: boolean): QuizSettings =>
  isOn ? { ...withRightAndWrong(settings, true), corrections: 'half' } : { ...settings, corrections: null };
