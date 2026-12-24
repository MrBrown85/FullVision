// What is asked before a change that moves grades, or before scored work is scored another way, and what is said after.
// The words are today's (teacher/grade-change.ts, teacher/assign-copy-class-view.ts).
import type { NewScoring } from '../../../data-api/assessmentFields.ts';
import type { Move } from '../../../data-api/gradeMoves.ts';
import type { AssessmentForm } from './form.ts';
import { countOf } from './labels.ts';

/** A question to answer before a save. */
export interface SaveQuestion {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
}

export const MOVES_GRADES = 'This changes students’ grades. You can undo it.';

const TITLES: Readonly<Record<Move['what'], string>> = {
  factor: 'Change the Factor?',
  category: 'Change the Category?',
  date: 'Change the Date Assigned?',
  scoring: 'Change How This Counts?',
};

const quoted = (title: string): string => `“${title || 'Untitled'}”`;

function sentenceOf(name: string, move: Move): string {
  if (move.what === 'factor') {
    const share = move.was && ` Its share of its category goes from ${move.was} to ${move.now}.`;
    return `${name} will count ${move.times} as much as work at Factor 1×.${share}`;
  }
  if (move.what === 'category') {
    const to = move.to || 'No Category';
    const moved = `${name} moves from ${move.from || 'No Category'} to ${to}.`;
    if (move.isNothing) return `${moved} ${to} counts 0%, so it will count toward no grade.`;
    return move.isStart ? `${moved} It will start counting toward grades.` : moved;
  }
  if (move.what === 'date')
    return `${name} moves ${move.isOut ? 'out of' : 'into'} ${move.term || 'the term'}’s grades.`;
  return '';
}

/** Null when no grade moves. */
export function gradeQuestion(title: string, moves: readonly Move[]): SaveQuestion | null {
  const [first] = moves;
  if (!first) return null;
  const sentences = moves.map(move => sentenceOf(quoted(title), move)).filter(Boolean);
  return {
    title: moves.length === 1 ? TITLES[first.what] : TITLES.scoring,
    message: [...sentences, MOVES_GRADES].join(' '),
    yes: 'Save Changes',
  };
}

/** Beside Undo, once it is saved. */
export function gradeChanged(title: string, moves: readonly Move[]): string {
  const names = { factor: 'Factor', category: 'Category', date: 'Date Assigned', scoring: '' };
  const [first] = moves;
  if (!first) return '';
  const name = moves.length === 1 ? names[first.what] : '';
  return name ? `Changed the ${name} of ${quoted(title)}.` : `Changed how ${quoted(title)} counts.`;
}

/** Under Edit Assessment. '' while nobody is scored. */
export const scoredNote = ({ editing }: AssessmentForm): string =>
  editing?.scored ? `${countOf(editing.scored, 'student')} scored. Changing the scoring or the rubric asks first.` : '';

const titleOf = ({ draft }: AssessmentForm): string => draft.title.trim() || 'This assessment';
const isByLevel = (scoring: NewScoring): boolean => scoring === 'rubric' || scoring === 'competencies';

/** Null when no score would count differently. */
export function scoringQuestion(form: AssessmentForm, next: NewScoring): SaveQuestion | null {
  const { scoring, rubricId } = form.draft;
  const keepsScores =
    next === scoring || (isByLevel(next) && isByLevel(scoring) && !(scoring === 'rubric' && rubricId));
  return keepsScores ? null : toRubricQuestion(form);
}

/** Before work scored by competency is given a rubric of its own rows. */
export function toRubricQuestion(form: AssessmentForm): SaveQuestion | null {
  if (!form.editing?.scored) return null;
  return {
    title: 'Change the Scoring?',
    message: `${titleOf(form)} has scores for ${countOf(form.editing.scored, 'student')}. They were given in the current scoring and count differently once you save a new one.`,
    yes: 'Change the Scoring',
  };
}

export function rubricQuestion(form: AssessmentForm): SaveQuestion | null {
  if (!form.editing?.scored) return null;
  return {
    title: 'Change the Rubric?',
    message: `${titleOf(form)} has scores for ${countOf(form.editing.scored, 'student')} on its current rubric’s criteria. A different rubric starts unscored.`,
    yes: 'Change the Rubric',
  };
}
