// Re-link Curriculum and Import From CSV as the Mac app shows them: the review worked out again from what was picked, so
// it is always of the class as it is now.
import type { ClassCompetency } from '../../../data-api/classMap.ts';
import { readScoredOn } from '../../../data-api/classMap.ts';
import { readClassState } from '../../../data-api/classes.ts';
import type { BcCourse, CurriculumState } from '../../../data-api/curriculum.ts';
import { readCourse, readCourses, readCurriculumState, readDropped } from '../../../data-api/curriculum.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { NewCompetency } from '../../../data-api/mapChanges.ts';
import { saveMap } from '../../../data-api/mapChanges.ts';
import { competenciesIn } from './competencyFile.ts';
import { courseCounts, findCourses, picksSaid } from './courses.ts';
import { LABELS } from './labels.ts';
import type { SettingsQuestion } from './moves.ts';
import type { Addition, Review } from './relink.ts';
import { changesOf, reviewCourses, reviewFile } from './relink.ts';
import {
  askApply,
  canApply,
  droppedSaid,
  iCanSaid,
  mineSaid,
  replacedSaid,
  reviewSaid,
  scoresSaidOn,
} from './relinkWords.ts';

export interface CourseLine {
  readonly key: string;
  readonly name: string;
  /** "13 Competencies · 5 Folders" */
  readonly counts: string;
}
export interface CourseLines {
  /** '' when the list is short. */
  readonly subject: string;
  readonly courses: readonly CourseLine[];
}
export interface CoursesNow {
  readonly state: CurriculumState;
  /** Long enough for a box to find one. */
  readonly isLong: boolean;
  readonly groups: readonly CourseLines[];
  /** "2 courses selected · 41 competencies" */
  readonly picked: string;
}

/** A grade's BC courses to tick. */
export function readCoursesNow(grade: string, find: string, picked: readonly string[]): CoursesNow {
  const { isLong, groups } = findCourses(readCourses(grade), find);
  const lineOf = (course: BcCourse) => ({ key: course.key, name: course.name, counts: courseCounts(course) });
  return {
    state: readCurriculumState(),
    isLong,
    groups: groups.map(({ subject, courses }) => ({ subject, courses: courses.map(lineOf) })),
    picked: picksSaid(picked),
  };
}

export interface RelinkStart {
  /** The class's own courses, and those that replace one the Ministry dropped when that is settled. */
  readonly picked: readonly string[];
  readonly grade: string;
  readonly dropped: readonly string[];
}
export function startRelink(courses: readonly string[], grade: string): RelinkStart {
  const picked = courses.flatMap(key => {
    const dropped = readDropped(key);
    if (dropped) return dropped.isSettled ? dropped.successors : [];
    return readCourse(key) ? [key] : [];
  });
  return {
    picked: [...new Set(picked)],
    grade: String(readCourse(picked[0] ?? '')?.grade ?? (Number(grade) || 8)),
    dropped: courses.flatMap(key => {
      const dropped = readDropped(key);
      const names = dropped?.successors.map(each => readCourse(each)?.name ?? each) ?? [];
      return dropped ? [droppedSaid(dropped.name, names, dropped.isSettled)] : [];
    }),
  };
}

export interface ReviewPick {
  readonly key: string;
  /** Added, the incoming version taken, or removed. */
  readonly isOn: boolean;
}
export interface ReviewAsked {
  readonly classId: ClassId;
  /** The BC courses picked, or null for a file. */
  readonly courses: readonly string[] | null;
  readonly fileName: string;
  /** What is in the file. */
  readonly text: string;
  readonly picks: readonly ReviewPick[];
}

export interface ReviewLine {
  readonly key: string;
  readonly code: string;
  readonly name: string;
  /** Under its name. */
  readonly says: string;
  /** "Has scores in 3 assessments. Scores stay either way." '' for one that is new. */
  readonly scores: string;
  readonly isOn: boolean;
  /** What each answer is called: for one to add, only the second. */
  readonly no: string;
  readonly yes: string;
  /** What each answer would leave. */
  readonly mine: string;
  readonly theirs: readonly string[];
}
export type ReviewKind = 'tick' | 'choice' | 'keep';
export interface ReviewGroup {
  readonly title: string;
  readonly kind: ReviewKind;
  readonly lines: readonly ReviewLine[];
}
export interface ReviewNow {
  readonly title: string;
  /** The courses or the file it is from. */
  readonly from: string;
  readonly groups: readonly ReviewGroup[];
  readonly sameTitle: string;
  readonly same: readonly string[];
  readonly says: string;
  readonly canApply: boolean;
}

const incomingSaid = ({ code, name, words }: NewCompetency): string =>
  `${code} ${name || words}${name && words ? `: ${words}` : ''}`.trim();
const addKey = (removed: ClassCompetency | null, { code, name, words }: NewCompetency): string =>
  `add|${removed?.id ?? `${code}|${name}|${words}`}`;

function reviewOf({ classId, courses, fileName, text, picks }: ReviewAsked): Review {
  const start = courses ? reviewCourses(classId, courses) : reviewFile(classId, fileName, competenciesIn(text));
  const picked = new Map(picks.map(({ key, isOn }) => [key, isOn]));
  return {
    ...start,
    add: start.add.map(one => ({ ...one, isOn: picked.get(addKey(one.removed, one.incoming)) ?? one.isOn })),
    changed: start.changed.map(one => ({ ...one, takesTheirs: picked.get(`changed|${one.mine.id}`) ?? false })),
    replaced: start.replaced.map(one => ({ ...one, takesTheirs: picked.get(`replaced|${one.mine.id}`) ?? false })),
    onlyMine: start.onlyMine.map(one => ({ ...one, isRemoved: picked.get(`only|${one.mine.id}`) ?? false })),
  };
}

function lineOf(classId: ClassId, kind: string, mine: ClassCompetency) {
  const count = readScoredOn(classId, mine.id);
  return {
    key: `${kind}|${mine.id}`,
    code: mine.code,
    name: mine.name,
    says: '',
    scores: `${scoresSaidOn(count)}${count ? ` ${LABELS.scoresStay}` : ''}`,
    no: LABELS.keepMine,
    mine: '',
    theirs: [],
  };
}

function addLine({ incoming, removed, isOn }: Addition): ReviewLine {
  const { code, name, words, iCan } = removed ?? incoming;
  const count = iCanSaid(iCan.length);
  return {
    key: addKey(removed, incoming),
    code,
    name: name || words,
    says: removed ? `${LABELS.removedEarlier} ${count}.` : words || count,
    scores: '',
    isOn,
    no: '',
    yes: removed ? LABELS.addBack : LABELS.add,
    mine: '',
    theirs: [],
  };
}

function groupsOf(review: Review): readonly ReviewGroup[] {
  const { classId, courses, add, changed, replaced, onlyMine } = review;
  const whyOnly = (mine: ClassCompetency) => {
    if (!courses) return LABELS.notInFile;
    return mine.source ? LABELS.notInCurriculum : LABELS.yourOwn;
  };
  const groups: readonly ReviewGroup[] = [
    {
      title: LABELS.replacedInCurriculum,
      kind: 'choice',
      lines: replaced.map(one => ({
        ...lineOf(classId, 'replaced', one.mine),
        isOn: one.takesTheirs,
        yes: one.incoming.length > 1 ? LABELS.addCurriculum : LABELS.useCurriculum,
        mine: one.mine.words,
        theirs: [replacedSaid(review, one), ...one.incoming.map(incomingSaid)],
      })),
    },
    {
      title: courses ? LABELS.notInClass : LABELS.inFileOnly,
      kind: 'tick',
      lines: add.map(addLine),
    },
    {
      title: LABELS.youChanged,
      kind: 'choice',
      lines: changed.map(one => ({
        ...lineOf(classId, 'changed', one.mine),
        isOn: one.takesTheirs,
        yes: courses ? LABELS.useCurriculum : LABELS.useFile,
        mine: mineSaid(one),
        theirs: [incomingSaid(one.incoming), iCanSaid(one.incoming.iCan.length)],
      })),
    },
    {
      title: LABELS.onlyInClass,
      kind: 'keep',
      lines: onlyMine.map(({ mine, isRemoved }) => ({
        ...lineOf(classId, 'only', mine),
        says: whyOnly(mine),
        isOn: isRemoved,
        no: LABELS.keep,
        yes: LABELS.remove,
      })),
    },
  ];
  return groups.filter(({ lines }) => lines.length);
}

/** Null when a file has no competencies in it. */
export function readReview(asked: ReviewAsked): ReviewNow | null {
  if (!asked.courses && !competenciesIn(asked.text).length) return null;
  const review = reviewOf(asked);
  const { courses, over, same, fileName } = review;
  const what = over.courses.length ? LABELS.relink : LABELS.linkFirst;
  return {
    title: `${courses ? what : LABELS.importTitle}: ${LABELS.reviewChanges}`,
    from: courses ? courses.map(key => readCourse(key)?.name ?? key).join(', ') : fileName,
    groups: groupsOf(review),
    sameTitle: `${courses ? LABELS.matchCurriculum : LABELS.matchFile} (${same.length})`,
    same: same.map(({ code, name }) => `${code} ${name}`.trim()),
    says: reviewSaid(review),
    canApply: canApply(review),
  };
}

export const askReview = (asked: ReviewAsked): SettingsQuestion | null =>
  askApply(asked.classId, readClassState(asked.classId), reviewOf(asked));

/** Apply Changes. */
export const saveReview = (asked: ReviewAsked): boolean => saveMap(asked.classId, changesOf(reviewOf(asked)));

/** "No competencies were found in list.csv. …" */
export const nothingIn = (fileName: string): SettingsQuestion => ({
  title: LABELS.nothingToImport,
  words: [`No competencies were found in ${fileName}. ${LABELS.importNeeds}`],
  yes: LABELS.ok,
});
