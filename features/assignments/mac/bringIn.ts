// Add From Another Class for the Mac.
import type { QuizCopied } from '../../../data-api/classCopies.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { readClass } from '../../../data-api/classes.ts';
import { readLastFrom, readOtherClasses } from '../../../data-api/otherClasses.ts';
import { checkPlans } from '../../../data-api/planCheck.ts';
import { quizCopiedWords } from '../../../data-api/quizCopied.ts';
import { startTalk } from '../../../data-api/talk.ts';
import type { BringAsked } from '../model/bringIn.ts';
import { askedOf, bringIn, readBringIn, tickAllBrought, tickBrought } from '../model/bringIn.ts';
import { LABELS } from '../model/labels.ts';

interface BringOffer {
  readonly id: string;
  readonly name: string;
}

interface BringClass {
  readonly id: ClassId;
  readonly name: string;
}

export interface BringLine {
  readonly id: AssessmentId;
  readonly title: string;
  readonly isDraft: boolean;
  readonly isTicked: boolean;
  readonly canTick: boolean;
  /** Already Here, or why it can't come. */
  readonly stands: string;
  readonly isSameTitle: boolean;
  readonly category: string;
  readonly scoring: string;
  readonly day: string;
}

export interface BringShown {
  /** "Into Science 8 Block B." and what a copy brings. */
  readonly about: string;
  readonly classes: readonly BringClass[];
  readonly rows: readonly BringLine[];
  /** In place of the rows. */
  readonly none: string;
  /** The search or the lists hide them all. */
  readonly canShowAll: boolean;
  readonly categories: readonly BringOffer[];
  readonly modules: readonly BringOffer[];
  readonly mayTickAll: boolean;
  readonly isAllTicked: boolean;
  readonly status: string;
  /** "Add 3" */
  readonly add: string;
}

/** The class last copied from, or the first. Null for a teacher with no other. */
export function bringStarted(classId: ClassId): BringAsked | null {
  const from = readLastFrom(classId) ?? readOtherClasses(classId)[0]?.id;
  return from ? askedOf(from) : null;
}

export const bringFrom = (from: ClassId): BringAsked => askedOf(from);

/** `isHere`: the other class has loaded. */
export function readBringShown(classId: ClassId, asked: BringAsked, isHere: boolean): BringShown {
  const classes = readOtherClasses(classId).map(({ id, name }) => ({ id, name }));
  const brought = isHere ? readBringIn(classId, asked) : null;
  const from = classes.find(({ id }) => id === asked.from)?.name ?? '';
  const none = brought?.isEmpty ? `${from} has no assessments yet.` : LABELS.noneMatch;
  const chips = { ok: '', here: LABELS.alreadyHere, refused: LABELS.dibelsRefused };
  return {
    about: `Into ${readClass(classId)?.name ?? ''}. ${LABELS.aboutCopies}`,
    classes,
    rows: (brought?.rows ?? []).map(row => ({
      id: row.id,
      title: row.title,
      isDraft: row.isDraft,
      isTicked: asked.ticked.includes(row.id),
      canTick: row.stands === 'ok',
      stands: chips[row.stands],
      isSameTitle: row.isSameTitle,
      category: row.category,
      scoring: row.scoring,
      day: row.day,
    })),
    none: brought ? (brought.rows.length ? '' : none) : LABELS.loading,
    canShowAll: brought !== null && !brought.isEmpty && !brought.rows.length,
    categories: (brought?.categories ?? []).map(({ id, name }) => ({ id, name })),
    modules: (brought?.modules ?? []).map(({ id, name }) => ({ id, name })),
    mayTickAll: brought !== null && brought.all !== null,
    isAllTicked: brought?.all === 'all',
    status: brought?.status ?? '',
    add: asked.ticked.length ? `${LABELS.add} ${asked.ticked.length}` : LABELS.add,
  };
}

/** A row's box, with Shift every row from the last one ticked. Select All when `id` is null. */
export function bringTicked(
  classId: ClassId,
  asked: BringAsked,
  id: AssessmentId | null,
  isOn: boolean,
  isRun: boolean,
): BringAsked {
  const { rows } = readBringIn(classId, asked);
  return id ? tickBrought(asked, rows, id, isOn, isRun) : tickAllBrought(asked, rows, isOn);
}

/** Adds them, once each has the category it needs, and says how many. Then what of their quizzes did not come across, if
 * anything: that is known only once each has been tried. */
export const workBrought = (classId: ClassId, asked: BringAsked): string =>
  startTalk(async talk => {
    let hear: (quizzes: readonly QuizCopied[]) => void = () => {};
    const tried = new Promise<readonly QuizCopied[]>(done => {
      hear = done;
    });
    const words = await bringIn(classId, asked, plans => checkPlans(talk, plans), hear);
    if (!words) return '';
    talk.tell(words, null);
    const lost = quizCopiedWords(await tried);
    if (lost) talk.tell(`${words} ${lost}`, null);
    return '';
  });
