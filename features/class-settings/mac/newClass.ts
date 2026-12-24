// New Class for the Mac: everything both steps show, worked out from the draft, and each press on them.
import type { GradingStyle } from '../../../data-api/classes.ts';
import { readCourse } from '../../../data-api/curriculum.ts';
import type { Method } from '../../../data-api/gradingSetup.ts';
import type { NewClassAnswer } from '../../../data-api/makeClass.ts';
import { createClass, keepHalfMade, readHalfMade } from '../../../data-api/newClass.ts';
import type { YearPart } from '../../../data-api/termDates.ts';
import { todayFor } from '../../../data-api/termDates.ts';
import { newClassSays } from '../model/actions.ts';
import { methodName, methodRule, METHODS, STYLES } from '../model/grading.ts';
import type { StyleCard } from '../model/grading.ts';
import { LABELS } from '../model/labels.ts';
import type { SettingsQuestion } from '../model/moves.ts';
import type { NewClassCourse, NewClassDraft } from '../model/newClass.ts';
import {
  aboutSaid,
  canCreate,
  competenciesSaid,
  courseLines,
  flipPairing,
  gradeOf,
  groupsOf,
  halfMade,
  hasBands,
  hasPairing,
  isBegun,
  nameOf,
  pairingsFor,
  pickPart,
  sharesSaid,
  styleOf,
  typeName,
  wantedOf,
} from '../model/newClass.ts';
import type { TermsDraft, TermsFrom } from '../model/termsDraft.ts';
import { useDates as takeDates } from '../model/termsDraft.ts';
import type { TermsTab } from '../model/termsTab.ts';
import { newTermsTab, PARTS, termsSummary } from '../model/termsTab.ts';

interface PairedCourses {
  readonly name: string;
  /** "English Language Arts 8 and Social Studies 8, taught together" */
  readonly says: string;
  readonly isOn: boolean;
}
interface UntickLine {
  readonly key: string;
  readonly code: string;
  readonly name: string;
  readonly words: string;
  readonly isOn: boolean;
}
interface UntickGroup {
  readonly key: string;
  /** The course's name, over its first group, when there are several. */
  readonly course: string;
  readonly folder: string;
  readonly count: string;
  readonly lines: readonly UntickLine[];
}
interface NewClassMethod {
  readonly id: Method;
  readonly name: string;
}
interface NewClassPart {
  readonly id: YearPart;
  readonly name: string;
}
interface NewClassNow {
  readonly name: string;
  readonly about: string;
  readonly shares: string;
  readonly courses: readonly NewClassCourse[];
  readonly pairings: readonly PairedCourses[];
  readonly canCreate: boolean;
  readonly isBegun: boolean;
  /** One of the teacher's own, with no BC courses. */
  readonly isOwn: boolean;
  readonly grade: string;
  readonly parts: readonly NewClassPart[];
  readonly styles: readonly StyleCard[];
  readonly style: GradingStyle;
  readonly competencies: string;
  readonly groups: readonly UntickGroup[];
  readonly calculation: string;
  readonly methods: readonly NewClassMethod[];
  readonly rule: string;
  readonly terms: string;
  readonly termsTab: TermsTab;
  readonly termsFrom: TermsFrom;
  readonly hasBands: boolean;
}

function groupsShown({ courses, skipped }: NewClassDraft): readonly UntickGroup[] {
  return courses.flatMap(course =>
    groupsOf(course).map(({ folder, competencies }, at) => {
      const lines = competencies.map(({ key, code, name, words }) => ({
        key,
        code,
        name,
        words,
        isOn: !skipped.includes(key),
      }));
      return {
        key: `${course}|${at}`,
        course: courses.length > 1 && at === 0 ? (readCourse(course)?.name ?? '') : '',
        folder,
        count: `${lines.filter(({ isOn }) => isOn).length} of ${lines.length}`,
        lines,
      };
    }),
  );
}

export function readNewClass(draft: NewClassDraft): NewClassNow {
  const { method, newer, terms } = draft;
  const today = todayFor(null);
  return {
    name: nameOf(draft),
    about: aboutSaid(draft),
    shares: sharesSaid(draft),
    courses: courseLines(draft),
    pairings: pairingsFor(draft.grade).map(pairing => ({
      name: pairing.name,
      says: `${pairing.courses.map(key => readCourse(key)?.name).join(' and ')}, ${LABELS.taughtTogether}`,
      isOn: hasPairing(draft, pairing),
    })),
    canCreate: canCreate(draft),
    isBegun: isBegun(draft),
    isOwn: !draft.courses.length,
    grade: draft.typedGrade || gradeOf(draft),
    parts: PARTS,
    styles: STYLES,
    style: styleOf(draft),
    competencies: competenciesSaid(draft),
    groups: groupsShown(draft),
    calculation: `${methodName(method)}${method === 'decayingAvg' ? ` · ${newer}%` : ''}`,
    methods: METHODS.map(({ id, name }) => ({ id, name })),
    rule: methodRule(method, newer),
    terms: termsSummary(terms),
    termsTab: newTermsTab(terms, today),
    termsFrom: { saved: [], today },
    hasBands: hasBands(draft),
  };
}

/** The one half made here. */
export const openNewClass = (): NewClassDraft => halfMade(readHalfMade());
/** It is kept on this device until the class is made or Cancel is answered. */
export const keepNewClass = (draft: NewClassDraft): void => keepHalfMade(isBegun(draft) ? JSON.stringify(draft) : '');
export const forgetNewClass = (): void => keepHalfMade('');

export function pressPairing(draft: NewClassDraft, name: string): NewClassDraft {
  const pairing = pairingsFor(draft.grade).find(each => each.name === name);
  return pairing ? flipPairing(draft, pairing) : draft;
}
export const nameNewClass = (draft: NewClassDraft, name: string): NewClassDraft => typeName(draft, name);
export const runNewClass = (draft: NewClassDraft, part: YearPart): NewClassDraft =>
  pickPart(draft, part, todayFor(null));
/** A school or class picked before there are any terms fills them at once. */
export const setNewTerms = (draft: NewClassDraft, to: TermsDraft): NewClassDraft => ({
  ...draft,
  terms: to.picked && !to.terms.length ? takeDates(to, todayFor(null)) : to,
});

export const createNewClass = (draft: NewClassDraft): Promise<NewClassAnswer> => createClass(wantedOf(draft));
/** '' when all is well. */
export const newClassSaid = (answer: NewClassAnswer): string => newClassSays(answer);

export const askDiscardClass = (): SettingsQuestion => ({
  title: LABELS.discardClass,
  words: [LABELS.discardClassWords],
  yes: LABELS.discard,
});
