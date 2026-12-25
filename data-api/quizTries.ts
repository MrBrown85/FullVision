// A student's tries at a quiz, and the level each competency comes to on them: in all, and on each try alone. The levels
// are calc.ts's. quizzes.ts puts them beside the rest of what a card shows.
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { CompetencyId, QuestionId } from './ids.ts';
import { toCompetencyId } from './ids.ts';
import './layer.ts';
import { quizCompetencyEvidence, quizSuggestions } from '../shared/calc.ts';
import { scoreLevelText } from '../shared/constants.ts';
import { getGradingScale } from '../shared/data-courses-terms.ts';
import type { QuizAnswer } from './quizMarks.ts';
import { answersOf, outOf, questionsOf } from './quizMarks.ts';

type QuizLevelState = 'notSent' | 'waiting' | 'tooFew' | 'level';
export interface QuizTry {
  readonly number: number;
  /** "7 / 10". */
  readonly points: string;
  readonly answers: readonly QuizAnswer[];
  /** What this try alone comes to, one for each of the student's `levels`. None where they sent only one, or the quiz
      isn't scored by levels. */
  readonly levels: readonly QuizLevel[];
}

/** Where a question is in the quiz as the teacher wrote it: "Question 3". */
export interface QuizPlace {
  readonly id: QuestionId;
  readonly number: number;
}

interface LevelRead {
  /** 1 to 4. */
  readonly level: number;
  /** "Proficient +". */
  readonly words: string;
}

/** One competency. What is saved is the student's grade. What is suggested is not, and must never look like one. */
export interface QuizLevel {
  readonly id: CompetencyId;
  readonly name: string;
  /** What the answers come to now. notSent: there are none. waiting: a written answer isn't assessed yet, so today's card
      shows the way to it in place of any level, a saved one too. tooFew: not enough questions to suggest a level. */
  readonly state: QuizLevelState;
  readonly saved: LevelRead | null;
  /** Null unless `state` is level. */
  readonly suggested: LevelRead | null;
  /** What the suggestion comes from: "3 / 4", "3 / 4 · Developing". */
  readonly evidence: string;
  /** While `state` is waiting, the first answer to assess: one of this competency's, if any is. */
  readonly waitsOn: QuizPlace | null;
}

function evidenceOf(cell: Fields): string {
  const { points, levels } = fieldsOf(quizCompetencyEvidence(cell));
  const { earned, possible } = fieldsOf(points);
  const words = listOf(levels).map(level => scoreLevelText(level));
  return [...(points ? [outOf(earned, possible)] : []), ...words].join(' · ');
}

const levelFrom = (given: unknown): LevelRead | null => {
  const { level, mod } = fieldsOf(given);
  return given ? { level: numberOf(level) ?? 0, words: scoreLevelText(level, mod) } : null;
};

const LEVEL_STATES = { not_sent: 'notSent', waiting: 'waiting', too_few: 'tooFew', level: 'level' } as const;

type WaitsOn = (competencyId: unknown) => QuizPlace | null;

function levelOf(tags: readonly Fields[], cell: Fields, waitsOn: WaitsOn): QuizLevel {
  const { tagId, state, held, suggested } = cell;
  return {
    id: toCompetencyId(tagId),
    name: textOf(tags.find(({ id }) => id === tagId)?.['name']),
    state: LEVEL_STATES[oneOf(state, ['not_sent', 'waiting', 'too_few', 'level']) ?? 'level'],
    saved: levelFrom(held),
    suggested: levelFrom(suggested),
    evidence: state === 'level' || (held && state !== 'too_few') ? evidenceOf(cell) : '',
    waitsOn: state === 'waiting' ? waitsOn(tagId) : null,
  };
}

export const isWaiting = ({ mark }: QuizAnswer): boolean => mark.result === 'waiting';

/** What one try comes to by itself, as if it were the only one sent. */
function levelsAlone(model: Fields, sent: Fields, waitsOn: WaitsOn): readonly QuizLevel[] {
  const tags = listOf(model['tags']).map(fieldsOf);
  const settings = {
    tries: 1,
    scoring: 'competencies',
    tagIds: tags.map(({ id }) => id),
    back: fieldsOf(model['quiz'])['corrections'] ?? null,
  };
  const scale: unknown = getGradingScale(textOf(model['cid']));
  const alone = fieldsOf(quizSuggestions([...listOf(model['questions'])].map(fieldsOf), null, [sent], settings, scale));
  return listOf(alone['competencies'])
    .map(fieldsOf)
    .map(one => levelOf(tags, { ...one, held: null, suggested: one['state'] === 'level' ? one : null }, waitsOn));
}

/** The first answer to assess on a try: one of this competency's, if any is, else the try's. */
function waitsOnIn(questions: readonly Fields[], answers: readonly QuizAnswer[]): WaitsOn {
  const waiting = answers.filter(isWaiting);
  return competencyId => {
    const own = questions.filter(({ tag_id: tag }) => tag === competencyId).map(({ id }) => id);
    const first = waiting.find(({ id }) => own.includes(id)) ?? waiting[0];
    return first ? { id: first.id, number: first.number } : null;
  };
}

/** The tries sent, and which to read first: the one that counts; while the best waits on an answer, the latest that has
    one waiting; else the last. `levels`: of the student in all. */
export function triesOf(model: Fields, isByLevels: boolean, { sug: suggestion, row, cells }: Fields) {
  const questions = questionsOf(model);
  const { tries: marked, counted } = fieldsOf(suggestion);
  const sent = listOf(fieldsOf(row)['tries']).map(fieldsOf);
  const all = listOf(marked).map(fieldsOf);
  const hasMany = isByLevels && all.length > 1;
  const tries = all.map((marks): QuizTry => {
    const own = fieldsOf(sent.find(each => each['attempt_id'] === marks['attempt_id']));
    const answers = answersOf(questions, own, marks);
    return {
      number: Number(marks['try']),
      points: outOf(marks['earned'], marks['possible']),
      answers,
      levels: hasMany ? levelsAlone(model, own, waitsOnIn(questions, answers)) : [],
    };
  });
  const countedTry = numberOf(fieldsOf(counted)['try']);
  const waiting = all.filter(each => Number(each['waiting']) > 0).at(-1);
  const firstTry = countedTry ?? numberOf((waiting ?? all.at(-1))?.['try']) ?? 0;
  const answers = tries.find(({ number }) => number === firstTry)?.answers ?? [];
  const tags = listOf(model['tags']).map(fieldsOf);
  const waitsOn = waitsOnIn(questions, answers);
  const levels = isByLevels ? listOf(cells).map(cell => levelOf(tags, fieldsOf(cell), waitsOn)) : [];
  return { tries, countedTry, firstTry, levels, answers };
}
