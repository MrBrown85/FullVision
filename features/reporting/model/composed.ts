// Sentences with a name or a count in them, which the page and the Mac app say alike.
import type { BankAsk, BankPart } from './bank.ts';
import { partName } from './bank.ts';
import type { Change } from './checks.ts';
import type { Desk } from './desk.ts';
import { countRated } from './habits.ts';
import { LABELS } from './labels.ts';
import type { LineChoice } from './classLines.ts';
import type { Twin } from './notes.ts';
import { isSamePronouns } from './who.ts';

const plural = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

// The comment.

export const noMarksFor = (name: string): string =>
  `No marked work for ${name} yet, so there is nothing to draft from. You can write the comment yourself.`;

export const ratedSoFar = (desk: Desk): string => `${countRated(desk)} ${LABELS.habitsRated}`;

export const lengthOf = ({ length }: string): string =>
  `${length.toLocaleString('en-CA')} ${length === 1 ? 'character' : 'characters'}`;

export const gradeNow = (grade: string, holds: boolean): string =>
  `The grade is now ${grade}.${holds ? ' The grade sentence still holds.' : ''}`;

export const nowTrueOf = ({ kind, after }: Change): string =>
  kind === 'grade' ? `The gradebook shows ${after}.` : after;

/** Why a sentence in its box asks to be settled. */
export const whyChanged = ({ kind }: Change): string =>
  kind === 'name' ? LABELS.nameChanged : kind === 'grade' ? LABELS.anotherGrade : LABELS.noLongerMatches;

/** The pronouns changed after an approval, which has since come off. */
export function isAfterPronouns({ isApproved, saved, facts }: Desk): boolean {
  const { approved_at, pronouns } = saved.record ?? {};
  return !isApproved && Boolean(approved_at) && pronouns !== undefined && !isSamePronouns(pronouns, facts.pronouns);
}

export const rateItAs = (word: string): string => `Rate It ${word}`;

export const alikeWords = ({ countWord, name }: Twin): string =>
  `${countWord} of these sentences are also in ${name}’s comment. Press ${LABELS.generateAgain} for another version, or change a sentence.`;

export const alikeTip = ({ name, count }: Twin): string =>
  `Shows this comment beside ${name}’s, with the ${count} shared sentences marked.`;

export const areMarked = ({ countWord }: Twin): string => `${countWord} shared sentences are marked.`;

// The boxes.

export const allPieces = (count: number): string => `All ${count} ${LABELS.allAssignments}`;
export const allSkills = (count: number): string => `View All ${count} Skills ›`;
export const allSentences = (count: number, box: string): string => `All ${count} ${box} Sentences…`;
export const areInComment = (count: number): string => `${count} ${LABELS.areIn}`;
export const writeForTip = (fact: string): string => `Write your own sentence for ${fact}.`;
export const seeThem = (count: number): string => `See the ${count}`;
export const usedInClass = (uses: number): string =>
  `Used for ${uses} other ${uses === 1 ? 'student' : 'students'} in this class`;
export const partSentence = (part: string): string => `+ ${part} Sentence`;
export const pickBy = (last: string): string => `Pick a date on or before ${last}.`;

// The class's lines.

export const lineForClass = (line: string): string => `+ ${line} for the Class`;
export const lineIn = (line: string, course: string): string => `${line} for ${course}`;
export const linesHead = (kind: 'support' | 'language', course: string): string =>
  `${kind === 'support' ? 'Lines you will do in' : 'Lines you use in'} ${course}`;
export const onlyFor = (name: string): string => `For ${name} only`;
export const aboutLine = ({ isUsed, fits }: LineChoice): string =>
  isUsed ? `In use${fits && ` · fits ${fits}`}` : fits && `Fits ${fits}`;

// The panels.

export const skillsOf = (name: string): string => `${name}’s Skills`;
export const observationsOf = (name: string): string => `${name}’s Observations`;
export const searchNotesOf = (name: string): string => `Search ${name}’s observations`;
export const notesSoFar = (count: number): string => `${count} so far this year · newest first`;
export const showingOf = (shown: number, all: number): string => `Showing ${shown} of ${all}`;
export const noNotesFor = (name: string, { facts }: Desk): string =>
  `No observations for ${name} yet. Observations you record for ${facts.pronouns.obj} this year show here.`;
/** "Dec 9" */
export const noteDay = (day: string): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });

// The sheets.

export const onReport = (course: string, report: string): string => `On ${course}’s ${report}`;
export const leftOffReport = (parts: string): string => `${parts}. ${LABELS.addInPrint}`;
export const bankFor = (name: string): string => `${LABELS.commentBank} for ${name}`;
export const fitsName = (name: string, count: number): string => `Fits ${name} · ${count}`;
export const allName = (count: number): string => `${LABELS.all} · ${count}`;
export const addToPart = (part: BankPart): string => `Add to ${partName(part)}`;
export const putTip = (name: string, fits: boolean): string =>
  fits
    ? `Puts this sentence in ${name}’s comment.`
    : `Puts this sentence in ${name}’s comment as written, as your own sentence. It may not match ${name}’s marks, so check it.`;
export const takeOutTip = (name: string): string => `Takes this sentence out of ${name}’s comment.`;

/** Why the Comment Bank's list is empty. */
export function nothingIn({ part, isAll, search }: BankAsk, name: string, course: string): string {
  const sought = search.trim();
  if (sought) return `No ${partName(part)} sentences ${isAll ? 'match' : 'that fit match'} “${sought}”.`;
  if (part === 'support')
    return `No support lines are ticked for ${course}. Tick some under Support Line in For the Class.`;
  if (part === 'closing') return `No closing sentence for ${course}. Add one in For the Class.`;
  return isAll ? LABELS.noneInPart : `No sentences here fit ${name}. Choose every sentence to see them all.`;
}
export const nowhereIn = (search: string): string => `No sentence in the bank matches “${search.trim()}”.`;

export const allApproved = (course: string, count: number): string => `${course} · all ${count} comments approved`;
export const fromComment = (name: string): string => `From ${name}’s comment`;
export const blanksOf = (blanks: readonly { readonly from: string; readonly to: string }[]): string =>
  blanks.map(({ from, to }) => `${from} → ${to}`).join(' · ');
export function tallyOf(shown: number, waiting: number, own: number): string {
  const bank = `your bank has ${plural(own, 'sentence')}`;
  return waiting ? `${shown} of ${waiting} shown · ${bank}` : bank;
}
export const leftOutHead = (count: number): string => `Left out (${count})`;
export const leftOutWhy = (text: string, reason: string): string => `“${text}” · ${reason}`;
