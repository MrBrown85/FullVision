// The Rubric Bank for the Mac: its list, the rubric chosen, and saving one, a question at a time (web/useSaving.tsx).
import { readClass } from '../../../data-api/classes.ts';
import { heldRubric, holdRubric } from '../../../data-api/heldRubric.ts';
import type { AssessmentId, ClassId, RowId, RubricId } from '../../../data-api/ids.ts';
import { copyRubricTo, readRubricChanges } from '../../../data-api/linkedRubrics.ts';
import { readOtherClasses } from '../../../data-api/otherClasses.ts';
import { readGuides } from '../../../data-api/rubricStarts.ts';
import type { Talk, TalkButton } from '../../../data-api/talk.ts';
import { startTalk, talkPart, yesOrCancel } from '../../../data-api/talk.ts';
import type { RubricUse, WholeRubric } from '../../../data-api/wholeRubric.ts';
import { readWholeRubric } from '../../../data-api/wholeRubric.ts';
import type { Bank, BankAsked } from '../model/bank.ts';
import { readBank } from '../model/bank.ts';
import type { CopyChoice } from '../model/copying.ts';
import { copiedWords, copyChoices } from '../model/copying.ts';
import { LABELS, listed } from '../model/labels.ts';
import {
  askGrades,
  askLevels,
  linkedNotes,
  removalWords,
  renamed,
  rubricSaved,
  savedAsCopy,
  updatedElsewhere,
} from '../model/saving.ts';
import type { ShownRow, Spread } from '../model/shown.ts';
import { readShown } from '../model/shown.ts';
import type { RubricStart } from '../model/starts.ts';
import { starts } from '../model/starts.ts';

export interface BankShown {
  readonly bank: Bank;
  readonly hasOthers: boolean;
  /** This class has none of its own. */
  readonly isEmpty: boolean;
}

/** `hasLoaded`: the teacher's other classes have. */
export const readBankShown = (classId: ClassId, asked: BankAsked, hasLoaded: boolean): BankShown => ({
  bank: readBank(classId, asked, hasLoaded),
  hasOthers: readOtherClasses(classId).length > 0,
  isEmpty: !readBank(classId, { isAll: false, search: '', open: [] }, false).rows.length,
});

export const readBankStarts = (classId: ClassId): readonly RubricStart[] => starts(readGuides(classId));

interface BankCount {
  readonly level: number;
  readonly name: string;
  readonly count: number;
}

/** How many of the scores are at each level. */
interface BankSpread {
  readonly counts: readonly BankCount[];
  readonly words: string;
}

interface BankTag {
  readonly id: string;
  readonly name: string;
  readonly isMissing: boolean;
}

interface BankCell {
  readonly key: number;
  readonly words: string;
  readonly boxes: readonly string[];
  readonly value: string;
}

interface BankLine {
  readonly id: RowId;
  readonly name: string;
  readonly weight: number;
  readonly tags: readonly BankTag[];
  readonly cells: readonly BankCell[];
  readonly spread: BankSpread | null;
}

interface BankHead {
  readonly key: number;
  readonly name: string;
  readonly tone: number;
  readonly value: string;
}

interface BankWork {
  readonly id: AssessmentId;
  readonly title: string;
}

export interface BankRubric {
  readonly name: string;
  readonly style: string;
  readonly about: string;
  readonly linked: string;
  /** Over an Advanced rubric: how ticks suggest a level. */
  readonly rule: string;
  readonly heads: readonly BankHead[];
  readonly rows: readonly BankLine[];
  readonly uses: readonly RubricUse[];
  /** "42 scores across 3 assessments". '' when nobody has been scored on it. */
  readonly soFar: string;
  readonly showsStats: boolean;
  /** To look at one, where there is more than one. */
  readonly works: readonly BankWork[];
  readonly overall: BankSpread | null;
  /** "One per student per assessment". '' for one assessment. */
  readonly overallNote: string;
  /** Of another class: "Copy to Block A". '' for the class's own. */
  readonly copyHere: string;
  /** How its competencies match, and what No Match means. */
  readonly note: string;
  readonly missing: string;
}

const spreadOf = (spread: Spread | null): BankSpread | null =>
  spread && {
    words: spread.words,
    counts: spread.counts.map(({ level, name, count }) => ({ level, name, count })),
  };

const lineOf = ({ id, name, weight, tags, cells, spread }: ShownRow): BankLine => ({
  id,
  name,
  weight,
  tags,
  cells,
  spread: spreadOf(spread),
});

/** Null when it is gone. `only`: one assessment to count, or null for all. */
export function readBankRubric(
  classId: ClassId,
  from: ClassId,
  rubricId: RubricId,
  only: AssessmentId | null,
): BankRubric | null {
  const shown = readShown(classId, { from, rubricId, only: only ?? '' });
  if (!shown) return null;
  const { soFar, elsewhere } = shown;
  const here = readClass(classId)?.name ?? '';
  return {
    name: shown.name,
    style: shown.style,
    about: shown.about,
    linked: shown.linked,
    rule: shown.isAdvanced ? LABELS.boxesRule : '',
    heads: shown.heads,
    rows: shown.rows.map(lineOf),
    uses: shown.uses,
    soFar: soFar?.words ?? '',
    showsStats: soFar?.isOn ?? false,
    works: (soFar?.works ?? []).map(({ id, title }) => ({ id, title })),
    overall: spreadOf(soFar?.overall ?? null),
    overallNote: soFar?.isSeveral ? LABELS.onePerStudent : '',
    copyHere: elsewhere ? `Copy to ${here}` : '',
    note: elsewhere?.note ?? '',
    missing: elsewhere?.hasMissing ? `Not in ${here}` : '',
  };
}

/** The other classes have loaded. */
export function readBankCopies(classId: ClassId, rubricId: RubricId): readonly CopyChoice[] {
  const rubric = readWholeRubric(classId, rubricId);
  return rubric ? copyChoices(classId, rubric) : [];
}

/** To the teacher's other classes. Answers with what to say. */
export async function bankCopied(classId: ClassId, rubricId: RubricId, to: readonly ClassId[]): Promise<string> {
  const name = readWholeRubric(classId, rubricId)?.name ?? '';
  await copyRubricTo(classId, rubricId, to);
  return copiedWords(name, to);
}

const ANSWERS: readonly TalkButton[] = [
  { id: 'cancel', name: LABELS.onlyThis, look: 'cancel' },
  { id: 'yes', name: LABELS.update, look: 'main' },
];

/** Offers a change already made here to the classes with a copy. */
async function offered(talk: Talk, classId: ClassId, was: WholeRubric, now: WholeRubric): Promise<void> {
  const changes = await readRubricChanges(classId, was, now);
  if (!changes.length) return;
  const names = listed(changes.map(({ copy }) => copy.className));
  const { button, on } = await talk.ask({
    title: LABELS.updateTitle,
    message: `This rubric is also in ${names}. Make the same change there?`,
    parts: changes.map(change =>
      talkPart(change.copy.classId, change.copy.className, {
        isOn: true,
        lines: change.says,
        // One students are scored on there goes only when its own box is ticked.
        ticks: change.removals.map(({ rowId, name, students }) => ({
          id: rowId,
          name: removalWords(name, students),
          isOn: false,
        })),
        notes: linkedNotes(change),
      }),
    ),
    buttons: ANSWERS,
  });
  if (button !== 'yes') return;
  const chosen = changes
    .filter(({ copy }) => on.includes(copy.classId))
    .map(change => ({
      change,
      removed: change.removals.map(({ rowId }) => rowId).filter(rowId => on.includes(rowId)),
    }));
  const told = updatedElsewhere(classId, chosen);
  if (told) talk.tell(told.words, told.change);
}

/** Before the levels of a scored rubric change: go on, save a copy for new work, or stop. */
async function levelsAnswer(talk: Talk, classId: ClassId, was: WholeRubric, now: WholeRubric): Promise<string> {
  const question = askLevels(classId, was, now);
  if (!question) return 'change';
  const { button } = await talk.ask({
    title: question.title,
    message: question.message,
    parts: [],
    buttons: [
      { id: 'cancel', name: LABELS.cancel, look: 'cancel' },
      { id: 'copy', name: LABELS.saveCopy, look: 'plain' },
      { id: 'change', name: LABELS.changeLevels, look: 'main' },
    ],
  });
  return button;
}

/** Saves what is in the editor's window. Ends with "saved", or '' when the teacher stopped it. */
export const bankSaved = (): string =>
  startTalk(async talk => {
    const held = heldRubric();
    if (!held) return '';
    const { classId, now, isNew } = held;
    const was = isNew ? null : held.was;
    const levels = was ? await levelsAnswer(talk, classId, was, now) : 'change';
    if (levels === 'cancel') return '';
    if (levels === 'copy') savedAsCopy(classId, now);
    else {
      const grades = was && askGrades(classId, was, now);
      if (grades) {
        const { button } = await talk.ask(yesOrCancel(grades.title, grades.message, grades.yes));
        if (button !== 'yes') return '';
      }
      const told = rubricSaved(classId, now);
      if (told) talk.tell(told.words, told.change);
      if (was) await offered(talk, classId, was, now);
    }
    holdRubric(null);
    return 'saved';
  });

/** The rename just made, to offer to the classes with a copy. */
let renaming: { readonly classId: ClassId; readonly was: WholeRubric; readonly now: WholeRubric } | null = null;

/** False for an empty name, or one another rubric has. */
export function bankRenamed(classId: ClassId, rubricId: RubricId, name: string): boolean {
  const was = readWholeRubric(classId, rubricId);
  if (!was || !renamed(classId, was, name)) return false;
  const next = name.trim();
  renaming = next === was.name ? null : { classId, was, now: { ...was, name: next } };
  return true;
}

export const bankOffered = (): string =>
  startTalk(async talk => {
    const made = renaming;
    renaming = null;
    if (made) await offered(talk, made.classId, made.was, made.now);
    return '';
  });
