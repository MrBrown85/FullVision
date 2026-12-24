// What the review of incoming competencies says: the notes on each, the foot that adds it all up, and what Apply asks.
import type { ClassState } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { mapMoves, namesSaid } from './competencies.ts';
import { LABELS } from './labels.ts';
import type { SettingsQuestion } from './moves.ts';
import type { Difference, Replacement, Review } from './relink.ts';
import { changesOf, hasNewLink, homeOf, plain } from './relink.ts';

export const iCanSaid = (count: number): string => `${count} I Can ${count === 1 ? 'statement' : 'statements'}`;
export const scoresSaidOn = (count: number): string =>
  count ? `Has scores in ${count} ${count === 1 ? 'assessment' : 'assessments'}.` : 'No scores yet.';

/** "5 I Can statements (you added 2) · wording edited" */
export function mineSaid({ mine, incoming }: Difference): string {
  const missing = (from: readonly string[], to: readonly string[]) =>
    from.filter(each => !to.some(other => plain(other) === plain(each))).length;
  const [added, dropped] = [missing(mine.iCan, incoming.iCan), missing(incoming.iCan, mine.iCan)];
  const what = [added && `you added ${added}`, dropped && `you removed ${dropped}`].filter(Boolean).join(', ');
  const words = plain(mine.words) === plain(incoming.words) ? '' : mine.words ? 'wording edited' : 'no wording';
  return [`${iCanSaid(mine.iCan.length)}${what && ` (${what})`}`, words].filter(Boolean).join(' · ');
}

/** Where one merged competency's parts go, and where it goes itself. */
export function replacedSaid(review: Review, replacement: Replacement): string {
  const { mine, incoming } = replacement;
  if (incoming.length === 1) return 'Your scores stay with it.';
  const folders = [...new Set(incoming.map(({ folder }) => folder).filter(Boolean))];
  const where = folders.map(folder =>
    review.over.folders.some(({ name }) => plain(name) === plain(folder))
      ? `your ${folder} folder`
      : `a new folder, ${folder}`,
  );
  const home = homeOf(replacement);
  const goes = where.length === 1 ? ' moves into the same folder and' : ` moves into the ${home} folder and`;
  const into = where.length ? ` in ${where.join(' and ')}` : '';
  return `Adds these ${incoming.length}${into}. Your ${mine.code || mine.name}${home ? goes : ''} keeps its scores. Nothing is renamed.`;
}

/** What Apply does, a verb with the names under it. */
function saidOf(review: Review): readonly (readonly [verb: string, names: readonly string[]])[] {
  const { add, changed, replaced, filled, onlyMine, courses } = review;
  const ticked = add.filter(({ isOn }) => isOn);
  const taken = replaced.filter(({ takesTheirs }) => takesTheirs);
  const [one, many] = [taken.filter(row => row.incoming.length === 1), taken.filter(row => row.incoming.length > 1)];
  return [
    ['add back ', ticked.flatMap(({ removed }) => removed?.name ?? [])],
    ['add ', ticked.flatMap(({ removed, incoming }) => (removed ? [] : incoming.name || incoming.words))],
    [
      courses ? 'use the curriculum version of ' : 'use the file’s version of ',
      changed.filter(({ takesTheirs }) => takesTheirs).map(({ mine }) => mine.name),
    ],
    ['use the curriculum version of ', one.map(({ mine }) => mine.name)],
    ['add the curriculum version of ', many.map(row => `${row.mine.name} (${row.incoming.length} competencies)`)],
    ['add I Can statements to ', filled.map(({ mine }) => mine.name)],
    ['remove ', onlyMine.filter(({ isRemoved }) => isRemoved).map(({ mine }) => mine.name)],
  ];
}

/** "3 changes: add back Questioning; remove Lab Safety. Scores are kept." */
export function reviewSaid(review: Review): string {
  const said = saidOf(review);
  const count = said.reduce((sum, [, names]) => sum + names.length, 0);
  if (!count) return hasNewLink(review) ? LABELS.onlyNewLink : LABELS.noChanges;
  const phrases = said.filter(([, names]) => names.length).map(([verb, names]) => verb + namesSaid(names));
  return `${count} ${count === 1 ? 'change' : 'changes'}: ${phrases.join('; ')}. Scores are kept.`;
}

export const canApply = (review: Review): boolean => changesOf(review).length > 0;

/** Counted together: everything put back, added and removed. */
export function askApply(classId: ClassId, state: ClassState, review: Review): SettingsQuestion | null {
  const words = mapMoves(
    classId,
    state,
    changesOf(review).filter(({ kind }) => kind !== 'courses'),
  );
  return words.length
    ? { title: 'Change Grades?', words: [...words, LABELS.sentStays], yes: LABELS.applyChanges }
    : null;
}

export function droppedSaid(name: string, successors: readonly string[], isSettled: boolean): string {
  const gone = `${name} is no longer a BC curriculum course.`;
  if (isSettled) return `${gone} Its courses are ticked below: ${successors.join(' and ')}.`;
  return successors.length
    ? `${gone} The courses that replace it: ${successors.join(', ')}. Tick the ones this class teaches.`
    : gone;
}
