// What follows a save, once the form has closed: the same change offered to the classes that have the work, then the
// copies for the classes ticked.
import type { QuizCopied, Target } from '../../../data-api/classCopies.ts';
import { addCopy, linkCopies, rememberTargets } from '../../../data-api/classCopies.ts';
import { quizCopiedWords } from '../../../data-api/quizCopied.ts';
import type { CopyPlan } from '../../../data-api/classCopies.ts';
import { storedPiece } from '../../../data-api/assessmentFields.ts';
import { undoTogether } from '../../../data-api/gradeMoves.ts';
import type { AssessmentId, ChangeId, ClassId } from '../../../data-api/ids.ts';
import { assessmentIdNow } from '../../../data-api/ids.ts';
import type { LinkedChange } from '../../../data-api/linkedCopies.ts';
import { makeLinkedChanges, readLinkedChanges } from '../../../data-api/linkedCopies.ts';
import { readToday } from '../../../data-api/newAssessment.ts';
import { lookInClass } from '../../../data-api/rubricElsewhere.ts';
import { addedWords, needsCheck, notAddedWords, plansFor, targetsOf, updatedWords } from './classes.ts';
import type { AssessmentDraft } from './draft.ts';
import type { Saved } from './saving.ts';

/** What the page says of it. */
interface Said {
  readonly words: string;
  readonly undo: ChangeId | null;
}

/** The windows it may open. A No leaves the work in this class alone. */
export interface Asks {
  /** The classes to make the change in. */
  readonly update: (changes: readonly LinkedChange[]) => Promise<readonly LinkedChange[]>;
  /** The plans with a category picked in each. Null for Don’t Add. */
  readonly check: (plans: readonly CopyPlan[]) => Promise<readonly CopyPlan[] | null>;
  readonly say: (said: Said) => void;
  readonly fail: (error: unknown) => void;
}

/** What the save left to do elsewhere. */
export interface SavedWork {
  readonly classId: ClassId;
  readonly saved: Saved;
  readonly targets: readonly Target[];
}

/** Read as the form closes, and the classes of a new one are remembered for the next. */
export function savedWork(classId: ClassId, draft: AssessmentDraft, saved: Saved): SavedWork {
  const { ticked } = draft.classes;
  if (!saved.pieces || ticked.length) rememberTargets(classId, ticked);
  return { classId, saved, targets: targetsOf(draft, readToday(classId)) };
}

async function updateOthers({ classId, saved }: SavedWork, asks: Asks): Promise<void> {
  const { pieces, words, undo } = saved;
  if (!pieces) return;
  const changes = await readLinkedChanges(classId, pieces.before, pieces.after);
  const chosen = changes.length ? await asks.update(changes) : [];
  if (!chosen.length) return;
  const copies = chosen.map(({ copy }) => copy);
  const elsewhere = makeLinkedChanges(classId, pieces.before, pieces.after, copies);
  const both = elsewhere ? undoTogether(classId, undo, elsewhere) : undo;
  asks.say({ words: [words, updatedWords(chosen)].filter(Boolean).join(' '), undo: both });
}

async function addToOthers({ classId, saved, targets }: SavedWork, id: AssessmentId, asks: Asks): Promise<void> {
  if (!targets.length) return;
  await Promise.all(targets.map(target => lookInClass(target.classId)));
  const failed = () => asks.say({ words: notAddedWords(classId, targets), undo: null });
  // The server may have named it while the other classes loaded.
  const piece = storedPiece(classId, assessmentIdNow(id));
  if (!piece) return failed();
  const { plans, refused } = plansFor(classId, piece, targets);
  const checked = plans.some(needsCheck) ? await asks.check(plans) : plans;
  if (!checked) return;
  const linked = checked.length ? linkCopies(classId, assessmentIdNow(id)) : null;
  if (checked.length && !linked) return failed();
  const quizzes: Promise<QuizCopied>[] = linked ? checked.map(plan => addCopy(classId, linked, plan, saved.lost)) : [];
  asks.say({ words: addedWords(checked, refused), undo: null });
  const lost = quizCopiedWords(await Promise.all(quizzes));
  if (lost) asks.say({ words: lost, undo: null });
}

/** One window at a time: the change first, then any new copies. */
export async function afterSave(work: SavedWork, asks: Asks): Promise<void> {
  const { saved } = work;
  if (saved.words) asks.say({ words: saved.words, undo: saved.undo });
  saved.lost.then(words => words && asks.say({ words, undo: null })).catch(asks.fail);
  await updateOthers(work, asks);
  await addToOthers(work, saved.id, asks);
}
