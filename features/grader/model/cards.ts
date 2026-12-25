// The cards of work marked with levels: one for each of a rubric's criteria, or for each competency.
import type { CheckId, RowId } from '../../../data-api/ids.ts';
import type { Marked, Marking, MarkingLevel, MarkingRow, RowComment } from '../../../data-api/marking.ts';
import type { Mark } from '../../../data-api/marks.ts';
import type { Revision } from '../../../data-api/revisions.ts';
import { LABELS } from './labels.ts';
import type { RowOwn } from './members.ts';
import type { CardWas } from './revision.ts';
import { wasOn } from './revision.ts';

interface CardCheck {
  readonly id: CheckId;
  readonly words: string;
  readonly isTicked: boolean;
}

/** A button of a card's level bar, and the column under it. */
interface CardLevel {
  /** What picks it (levelPicked). */
  readonly key: number;
  readonly name: string;
  /** "PRF", for when the names don't fit. '' on a rubric's own levels. */
  readonly short: string;
  /** "5" beside the name of a rubric's own level. '' on the four. */
  readonly number: string;
  /** 1 to 4: its colour. */
  readonly level: number;
  readonly isChosen: boolean;
  readonly tip: string;
  readonly spoken: string;
  /** What the rubric says at it, shown under it when levelWords says so. */
  readonly words: string;
  readonly checks: readonly CardCheck[];
}

interface CardSign {
  readonly label: string;
  readonly isOn: boolean;
  readonly isOff: boolean;
}

/** The − and + on the chosen level. */
interface CardSigns {
  readonly label: string;
  readonly minus: CardSign;
  readonly plus: CardSign;
}

export interface CardChecklist {
  /** The number ticked, or Checklist with none. */
  readonly text: string;
  readonly spoken: string;
}

/** A box for a comment on the row. It saves when it is left (rowCommentLeft). */
export interface CardComment {
  readonly which: RowComment;
  readonly label: string;
  readonly spoken: string;
  readonly placeholder: string;
  readonly text: string;
}

/** A line for one student under their group's comment, to read. */
interface CardOwnLine {
  /** "Hannah Only:" */
  readonly label: string;
  readonly text: string;
}

export interface GraderCard {
  readonly rowId: RowId;
  readonly name: string;
  readonly codes: readonly string[];
  /** A competency's own words, or a single-point rubric's standard. */
  readonly words: string;
  /** What a screen reader calls the level bar. */
  readonly barLabel: string;
  /** In the class's order. */
  readonly levels: readonly CardLevel[];
  readonly signs: CardSigns | null;
  readonly isNotScored: boolean;
  readonly checklist: CardChecklist | null;
  /** None where the work takes only the Overall Comment. */
  readonly comments: readonly CardComment[];
  /** Its one comment is behind a Comment button, marked when it has words. Closed, the words show under the levels, and a
      press on them opens it too. When false each box is always there: over and under a single-point rubric's standard,
      or under a competency's levels. */
  readonly isCommentClosed: boolean;
  readonly ownLine: CardOwnLine | null;
  /** What it was on the first try, while a second is in. */
  readonly was: CardWas | null;
  /** Comments a row takes none of now, that one student of a group still holds there. */
  readonly heldComments: readonly CardComment[];
  /** Whose the row is, on group work graded two ways. Null everywhere else. */
  readonly own: RowOwn | null;
}

const SIGN_WORDS = { '-1': ' −', 0: '', 1: ' +' } as const;

function levelOn(at: MarkingLevel, row: MarkingRow, marking: Marking, chosen: boolean, mark: Mark, marked: Marked) {
  const own = row.levels.find(({ key }) => key === at.key);
  const words = own?.words ?? '';
  const name = marking.hasOwnLevels ? `${at.key} ${at.name} (counts as ${at.countsAs})` : at.name;
  const sign = chosen && !marking.hasOwnLevels ? (mark.levels[row.id]?.plusMinus ?? 0) : 0;
  return {
    key: at.key,
    name: at.name,
    short: at.short,
    number: marking.hasOwnLevels ? String(at.key) : '',
    level: at.level,
    isChosen: chosen,
    tip: words && marking.kind !== 'singlePoint' ? `${name}: ${words}` : name,
    spoken: name + SIGN_WORDS[sign],
    words,
    checks: (own?.checks ?? []).map(check => ({ ...check, isTicked: marked.ticked.includes(check.id) })),
  };
}

function signsOf(at: MarkingLevel, sign: number, isLocked: boolean): CardSigns {
  return {
    label: `Fine-tune ${at.name}`,
    minus: { label: `Low ${at.name}`, isOn: sign === -1, isOff: isLocked || !at.takesMinus },
    plus: { label: `High ${at.name}`, isOn: sign === 1, isOff: isLocked || !at.takesPlus },
  };
}

function checklistOf(name: string, levels: readonly CardLevel[]): CardChecklist | null {
  const checks = levels.flatMap(level => level.checks);
  const ticked = checks.filter(check => check.isTicked).length;
  if (!checks.length) return null;
  return { text: ticked ? String(ticked) : LABELS.checklist, spoken: `Checklist for ${name}, ${ticked} ticked` };
}

function commentsOf(row: MarkingRow, marking: Marking, marked: Marked): readonly CardComment[] {
  if (!marking.takesComments) return [];
  const { comment, wentBeyond } = marked.comments[row.id] ?? { comment: '', wentBeyond: '' };
  const box = (which: RowComment, label: string, spoken: string, text: string, placeholder = '') => ({
    which,
    label,
    spoken,
    text,
    placeholder,
  });
  const spoken = `Comment on ${row.name}`;
  if (marking.kind === 'singlePoint')
    return [
      box('comment', LABELS.workOn, `${LABELS.workOn}: ${row.name}`, comment),
      box('wentBeyond', LABELS.wentBeyond, `${LABELS.wentBeyond}: ${row.name}`, wentBeyond),
    ];
  if (marking.kind === 'competencies') return [box('comment', LABELS.commentOptional, spoken, comment)];
  return [box('comment', LABELS.comment, spoken, comment, `Add a comment on ${row.name}`)];
}

/** What a rubric's row holds, in words, whether or not its own cards have a box for it. */
function heldOn(row: MarkingRow, marking: Marking, marked: Marked): readonly CardComment[] {
  const says = marked.comments[row.id];
  if (!says || marking.kind === 'singlePoint' || marking.kind === 'competencies') return [];
  const held = (which: 'comment' | 'wentBeyond', label: string) =>
    says[which] ? [{ which, label, spoken: label, placeholder: '', text: says[which] }] : [];
  return [...held('comment', LABELS.comment), ...held('wentBeyond', LABELS.wentBeyond)];
}

/** `firstName`: whose mark is on the page. */
export function cardOf(row: MarkingRow, marking: Marking, mark: Mark, marked: Marked, firstName: string): GraderCard {
  const chosen = marking.levels.find(({ key }) => key === marked.keys[row.id]);
  const levels = marking.levels.map(at => levelOn(at, row, marking, at === chosen, mark, marked));
  const isSingle = marking.kind === 'singlePoint';
  const hasSide = isSingle || marking.kind === 'competencies';
  const own = hasSide ? '' : (marked.comments[row.id]?.own ?? '');
  return {
    rowId: row.id,
    name: row.name,
    codes: hasSide ? row.codes : [],
    words: isSingle ? (levels.find(({ level }) => level === 3)?.words ?? '') : row.words,
    barLabel: marking.hasOwnLevels ? LABELS.score : LABELS.level,
    levels,
    signs: chosen && !marking.hasOwnLevels ? signsOf(chosen, mark.levels[row.id]?.plusMinus ?? 0, mark.locked) : null,
    isNotScored: hasSide && !chosen,
    checklist: marking.kind === 'advanced' ? checklistOf(row.name, levels) : null,
    comments: commentsOf(row, marking, marked),
    isCommentClosed: !hasSide,
    ownLine: own ? { label: `${firstName} Only:`, text: own } : null,
    was: null,
    heldComments: heldOn(row, marking, marked),
    own: null,
  };
}

export const cardsOf = (
  marking: Marking,
  mark: Mark,
  marked: Marked,
  firstName: string,
  revision: Revision | null = null,
  isOutlined = false,
): readonly GraderCard[] =>
  marking.rows.map(row => ({
    ...cardOf(row, marking, mark, marked, firstName),
    was: wasOn(revision, row.id, isOutlined),
  }));

/** Only a Standard rubric on the four levels shows its words under them: an Advanced one has boxes there. */
export const hasLevelWords = ({ kind, hasOwnLevels, rows }: Marking): boolean =>
  kind === 'standard' && !hasOwnLevels && rows.some(({ levels }) => levels.some(({ words }) => words));
