// What a student is reported on: a letter grade, IE, or goals in place of one. The teacher always decides. IE is only
// offered when little of the work is marked, and goals to a student with that support.
import { commentBank, engine } from '../../../data-api/commentEngine.ts';
import { readLetterInstead } from '../../../data-api/commentFacts.ts';
import type { Basis } from '../../../data-api/commentSaved.ts';
import { BASES, saveCommentChange } from '../../../data-api/commentSaved.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { dayNamed, deadlineDays, deadlineOf, isDeadlinePast } from './deadline.ts';
import type { Desk } from './desk.ts';
import { commit, readDesk } from './desk.ts';
import { generated, hasNoMarks, meetingRow, previewOf } from './generate.ts';
import type { BoxKey } from './parts.ts';

const NAMES: Readonly<Record<Basis, string>> = {
  grade: 'Letter Grade',
  ie: 'IE',
  language_goals: 'Language Goals',
  iep_goals: 'IEP Goals',
};
const TIPS: Readonly<Record<Exclude<Basis, 'grade'>, string>> = {
  ie: 'Report IE. The comment then must give the problem, a plan, a deadline and a chance to meet.',
  language_goals: 'No letter grade. The comment must say the student is assessed against language goals.',
  iep_goals: 'No letter grade. The comment must say the student is assessed against the goals in the IEP.',
};
const PICK_FIRST = 'IE is chosen. Pick the deadline before you approve';

interface BasisChoice {
  readonly id: Basis;
  readonly name: string;
  readonly tip: string;
}

export interface BasisSwitch {
  readonly label: string;
  readonly choices: readonly BasisChoice[];
  readonly chosen: Basis;
  /** Why the choice is there, a sentence for each. */
  readonly why: readonly string[];
  /** IE waits for its day. */
  readonly isWaiting: boolean;
}

function whyOffered({ facts }: Desk, offered: readonly Basis[]): readonly string[] {
  const { name, grade, pronouns } = facts;
  const { subj, obj, poss } = pronouns;
  const { mine, all } = grade.marked;
  const why: Readonly<Partial<Record<Basis, string>>> = {
    ...(commentBank().ieOffered(facts) && {
      ie: `Only ${mine} of ${all} assignments are marked. You can report IE (Insufficient Evidence) instead of a letter grade.`,
    }),
    ...(grade.ell && {
      language_goals: `${name} has an ELL designation. If ${poss} English level keeps ${obj} from showing the learning, assess ${obj} against ${poss} language goals instead of a letter grade.`,
    }),
    ...(grade.iep && {
      iep_goals: `${name} has an IEP. If ${subj} ${subj === 'they' ? 'are' : 'is'} working on the goals in ${poss} IEP instead of the course, assess ${obj} against those goals instead of a letter grade.`,
    }),
  };
  return offered.flatMap(basis => why[basis] ?? []);
}

/** Null when there is no choice to make, and in a class with no letters. */
export function basisSwitch(desk: Desk): BasisSwitch | null {
  const { facts, place, path } = desk;
  if (facts.grade.mode === 'proficiency') return null;
  const chosen = BASES.find(basis => basis === facts.grade.basis) ?? 'grade';
  // Under 50% the gradebook says IE by itself.
  const mayIe = commentBank().ieOffered(facts) && facts.grade.letter !== 'IE';
  const goals: readonly string[] = commentBank().goalsOffered(facts);
  const offered = BASES.filter(
    basis => basis === 'grade' || basis === chosen || (basis === 'ie' ? mayIe : goals.includes(basis)),
  );
  if (offered.length < 2) return null;
  const isWaiting = path === 'ie' && chosen === 'ie' && !deadlineOf(desk);
  const hasIe = offered.includes('ie');
  const letter = hasIe ? readLetterInstead(place) : '';
  const letterTip = letter
    ? `Report ${letter} from the ${facts.grade.marked.mine} marked assignments.`
    : 'Report a letter grade, as for every other student.';
  const tipOf = (basis: Basis) =>
    basis === 'grade' ? letterTip : basis === 'ie' && isWaiting ? `${PICK_FIRST}.` : TIPS[basis];
  return {
    label: hasIe ? 'Report this term as' : 'Assess this student against',
    choices: offered.map(id => ({ id, name: NAMES[id], tip: tipOf(id) })),
    chosen,
    why: [...whyOffered(desk, offered), ...(isWaiting ? [`${PICK_FIRST} this comment.`] : [])],
    isWaiting,
  };
}

/** Saves the choice at once. A comment Generate wrote on this visit is written again for it, with the teacher's sentences
    kept; any other is left as it is. True when an IE now waits for its day, so its calendar opens. */
export function chooseBasis(desk: Desk, basis: Basis): boolean {
  const { place, saved } = desk;
  const isPast = basis === 'ie' && !isDayGood(place.classId, saved.deadline);
  if (basis !== saved.basis) {
    // The server takes no approved IE without a day that can stand.
    const isUnready = isPast && desk.isApproved;
    saveCommentChange(place, { basis, deadline: saved.deadline, ...(isUnready && { approvedAt: '' }) });
    const now = readDesk(place);
    const next = now && now.seed !== null && !hasNoMarks(now.facts) ? generated(now) : null;
    if (now && next) commit(now, next.rows, { seed: next.seed });
  }
  return isPast;
}

const isDayGood = (classId: ClassId, day: string): boolean => {
  const { first, last } = deadlineDays(classId);
  return day !== '' && day >= readToday(classId) && day >= first && day <= last;
};

/** A part an IE or goals comment must have. */
export interface RequiredPart {
  readonly step: string;
  /** "Problem" */
  readonly name: string;
  /** The comment's sentence for it, or the one Generate would write. '' for none. */
  readonly text: string;
  /** Its place in the comment, -1 when it isn't there. */
  readonly at: number;
  /** Where it comes from, under the pointer. */
  readonly source: string;
  /** Said beside it: what to pick. */
  readonly asks: string;
  readonly isDeadline: boolean;
  /** The comment has none, and the teacher may write it. */
  readonly canWrite: boolean;
}

const IN_BOX: Readonly<Partial<Record<BoxKey, readonly string[]>>> = {
  grade: ['grade', 'ieProblem'],
  next: ['iePlan', 'ieDeadline', 'ieMeeting'],
};

function sourceOf(desk: Desk, step: string): string {
  const { facts, path, place } = desk;
  const { grade, notHandedIn, record } = facts;
  const { mine, all } = grade.marked;
  if (path !== 'ie') {
    const goals = grade.basis === 'iep_goals' ? 'IEP Goals' : 'Language Goals';
    return `Required when ${goals} is chosen. Fixed wording; it cannot be reworded.`;
  }
  const problem = commentBank().ieProblemOf(facts);
  const isUnmarked = problem === 'marks' || problem === 'noMarks';
  if (step === 'grade') {
    if (commentBank().ieSource(facts) === 'calc') return 'Your gradebook: under 50%, so IE until the course ends';
    const letter = readLetterInstead(place);
    return `You chose IE above${letter && ` · ${letter} from the ${mine} marked assignments`}`;
  }
  if (step === 'ieProblem' && problem === 'missing') return `${notHandedIn.count} of ${all || record.total} missing`;
  if (step === 'ieProblem') return isUnmarked ? `${mine} of ${all} assignments marked` : 'Your gradebook';
  if (step === 'iePlan' && problem === 'missing') return 'From the work not handed in';
  if (step === 'iePlan') return isUnmarked ? 'From the work with no mark yet' : 'Your gradebook';
  if (step === 'ieDeadline') return 'The date you picked';
  return 'Gives the student and family a chance to talk with you';
}

function deadlineAsks(desk: Desk): string {
  if (deadlineOf(desk)) return '';
  if (!isDeadlinePast(desk)) return 'Pick the deadline before you approve this comment.';
  return `Pick a deadline from today to ${dayNamed(deadlineDays(desk.place.classId).last)}.`;
}

/** The parts the comment must have that stand in this box, none for a letter grade's. */
export function requiredIn(desk: Desk, box: BoxKey): readonly RequiredPart[] {
  const steps = IN_BOX[box];
  const { path, rows, context } = desk;
  if (!path || !steps) return [];
  const preview = previewOf(desk);
  const meeting = meetingRow(rows, path);
  return engine()
    .requiredParts(context)
    .filter(({ key }) => steps.includes(key))
    .map(({ key, label, text }): RequiredPart => {
      const isMet = key === 'ieMeeting' && meeting !== null;
      const at = isMet ? rows.indexOf(meeting) : rows.findIndex(({ step }) => step === key);
      const isDeadline = key === 'ieDeadline';
      const said = rows[at]?.text ?? (path === 'ie' ? '' : text && (preview[key] ?? text));
      const isOwn = key === 'ieMeeting' && at >= 0 && !rows[at]?.sentence;
      return {
        step: key,
        name: label,
        text: said,
        at,
        source: isOwn ? 'Written by you' : sourceOf(desk, key),
        asks: isDeadline ? deadlineAsks(desk) : '',
        isDeadline,
        canWrite: path === 'ie' && !isDeadline && at < 0,
      };
    });
}
/** The rows shown as a Required part, not as sentences of a box. */
export const requiredRows = ({ path, rows }: Desk): readonly number[] => {
  if (!path) return [];
  const meeting = meetingRow(rows, path);
  const steps = path === 'ie' ? ['grade', 'ieProblem', 'iePlan', 'ieDeadline', 'ieMeeting'] : ['grade'];
  return rows.flatMap((row, i) => (row === meeting || (row.step && steps.includes(row.step)) ? i : []));
};
