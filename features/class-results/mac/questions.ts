// How the class did on each question of a quiz, as the Mac's Class Results shows it.
import type { AssessmentId, ClassId, PictureId, QuestionId } from '../../../data-api/ids.ts';
import type { QuestionResult } from '../../../data-api/quizResults.ts';
import { readQuestionResults } from '../../../data-api/quizResults.ts';
import { LABELS } from '../model/labels.ts';
import {
  BY_QUESTION,
  mostWrongWords,
  NO_ANSWER,
  QUESTION_MARKS,
  questionsCount,
  questionSpoken,
  shareWords,
  toAssessWords,
} from '../model/questions.ts';

/** Its colour, on the bar, beside its count and in the legend. */
type ResultLook = 'right' | 'partly' | 'wrong' | 'level' | 'blank' | 'waiting';

interface ResultCount {
  /** "right", or "level 3". */
  readonly key: string;
  readonly look: ResultLook;
  /** 1 to 4 for a level, 0 otherwise. */
  readonly level: number;
  /** ✓, ½ or ✗. '' for a level. */
  readonly sign: string;
  readonly name: string;
  readonly count: number;
}

interface ResultLine {
  readonly id: QuestionId;
  readonly number: number;
  /** Over the first question under it. '' for none. */
  readonly passage: string;
  readonly prompt: string;
  readonly picture: PictureId | null;
  readonly competency: string;
  /** Full Points for Everyone, or ''. */
  readonly fullPoints: string;
  /** Dropped, in place of its counts. '' otherwise. */
  readonly dropped: string;
  /** What the bar is made of, none of them empty. */
  readonly bar: readonly ResultCount[];
  readonly counts: readonly ResultCount[];
  readonly isByLevel: boolean;
  readonly toAssess: string;
  /** "70%". '' by level, which has no share right. */
  readonly share: string;
  readonly mostWrong: string;
  /** The row to a screen reader, in one sentence. */
  readonly spoken: string;
}

export interface QuestionResultsShown {
  readonly title: string;
  readonly count: string;
  /** Every mark and colour used, named. */
  readonly legend: readonly ResultCount[];
  readonly lines: readonly ResultLine[];
}

const marksOf = (result: QuestionResult | null): readonly ResultCount[] =>
  QUESTION_MARKS.map(({ id, sign, name }) => ({
    key: id,
    look: id,
    level: 0,
    sign,
    name,
    count: result ? result[id] : 0,
  }));

const levelsOf = ({ levels, wrong }: QuestionResult): readonly ResultCount[] => [
  ...levels.map(({ level, name, count }) => ({
    key: `level ${level}`,
    look: 'level' as const,
    level,
    sign: '',
    name,
    count,
  })),
  { key: 'blank', look: 'blank', level: 0, sign: '', name: NO_ANSWER, count: wrong },
];

function lineOf(result: QuestionResult, before: QuestionResult | undefined): ResultLine {
  const { id, number, passage, prompt, picture, competency, isFullPoints, isDropped, levels, waiting } = result;
  const isByLevel = levels.length > 0;
  const all = isByLevel ? levelsOf(result) : marksOf(result);
  const words = toAssessWords(result);
  const waits: ResultCount = { key: 'waiting', look: 'waiting', level: 0, sign: '', name: words, count: waiting };
  return {
    id,
    number,
    passage: passage && before?.passage !== passage ? passage : '',
    prompt,
    picture,
    competency,
    fullPoints: isFullPoints ? LABELS.fullPoints : '',
    dropped: isDropped ? LABELS.dropped : '',
    bar: [...all, waits].filter(({ count }) => count > 0),
    counts: all.filter(({ look, count }) => look !== 'blank' || count > 0),
    isByLevel,
    toAssess: words,
    share: isByLevel ? '' : shareWords(result),
    mostWrong: mostWrongWords(result),
    spoken: questionSpoken(result),
  };
}

/** Null on work with no quiz, and until its answers are here. */
export function readQuestionsShown(classId: ClassId, assessmentId: AssessmentId): QuestionResultsShown | null {
  const results = readQuestionResults(classId, assessmentId);
  if (!results.length) return null;
  const byLevel = results.find(({ levels }) => levels.length);
  return {
    title: BY_QUESTION,
    count: questionsCount(results.length),
    legend: [...marksOf(null), ...(byLevel ? levelsOf(byLevel) : [])],
    lines: results.map((result, at) => lineOf(result, results[at - 1])),
  };
}
