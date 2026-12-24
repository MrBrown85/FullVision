// Everyone's level on each competency, in one table for the Mac.
import type { StudentId } from '../../../data-api/ids.ts';
import type { QuizStep } from '../../../data-api/quizConfirm.ts';
import { stepRead } from '../../../data-api/quizConfirm.ts';
import type { QuizLevel } from '../../../data-api/quizTries.ts';
import type { Quiz, QuizStudent } from '../../../data-api/quizzes.ts';
import { whyNone } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';

interface LevelCell {
  /** "Proficient +", Assess Question 4, or Too Few Questions. '' for nothing. */
  readonly words: string;
  readonly level: number;
  /** solid once saved, dashed while suggested, a way to the answer that waits, or words alone. */
  readonly look: 'saved' | 'suggested' | 'assess' | 'words';
  /** The points behind it. */
  readonly evidence: string;
  /** What the press opens it at. '' for the top. */
  readonly question: string;
}

interface LevelsRow {
  readonly key: string;
  readonly student: StudentId;
  readonly name: string;
  /** One of several tries, under its student. */
  readonly isTry: boolean;
  /** Counts, on the try that does. */
  readonly tag: string;
  /** Why there are no levels, across the whole row. */
  readonly why: string;
  readonly cells: readonly LevelCell[];
  readonly total: string;
}

export interface LevelsTable {
  readonly columns: readonly string[];
  readonly rows: readonly LevelsRow[];
}

function cellOf({ state, saved, suggested, waitsOn, evidence }: QuizLevel, step: QuizStep | undefined): LevelCell {
  const question = waitsOn?.id ?? '';
  const say = (words: string, look: LevelCell['look']) => ({ words, look, level: 0, evidence: '', question });
  if (state === 'tooFew' && !saved) return say(LABELS.tooFew, 'words');
  if (state === 'waiting') return say(waitsOn ? `Assess Question ${waitsOn.number}` : LABELS.toAssess, 'assess');
  const shown = saved ?? (step ? stepRead(step.at) : suggested);
  if (!shown) return say('', 'words');
  return { words: shown.words, look: saved ? 'saved' : 'suggested', level: shown.level, evidence, question };
}

function rowsOf(student: QuizStudent, steps: readonly QuizStep[]): readonly LevelsRow[] {
  const { id, name, levels, tries, countedTry, total } = student;
  const why = whyNone(student);
  const stepFor = (level: QuizLevel) => steps.find(each => each.studentId === id && each.competencyId === level.id);
  const row = { key: id, student: id, name, isTry: false, tag: '', why };
  if (why) return [{ ...row, cells: [], total: '' }];
  const own = { ...row, cells: levels.map(level => cellOf(level, stepFor(level))), total };
  if (tries.length < 2) return [own];
  return [
    own,
    ...tries.map(each => ({
      ...row,
      key: `${id}|${each.number}`,
      name: `Try ${each.number}`,
      isTry: true,
      tag: each.number === countedTry ? LABELS.counts : '',
      cells: each.levels.map(level => cellOf(level, undefined)),
      total: each.points,
    })),
  ];
}

/** `listed`: those the table has a row for. */
export const levelsTable = (quiz: Quiz, listed: readonly QuizStudent[], steps: readonly QuizStep[]): LevelsTable => ({
  columns: quiz.students[0]?.levels.map(({ name }) => name) ?? [],
  rows: listed.flatMap(student => rowsOf(student, steps)),
});
